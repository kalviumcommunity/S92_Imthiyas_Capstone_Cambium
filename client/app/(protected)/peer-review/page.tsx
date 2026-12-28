"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";
import { useAuthStore } from "@/lib/store/useAuthStore";
import {
  ShieldAlert,
  Users2,
  EyeOff,
  ArrowRight,
  Scale,
  FileText,
  RefreshCw,
} from "lucide-react";

const CREDIT_ROLES = [
  "Conceptualization",
  "Data curation",
  "Formal analysis",
  "Funding acquisition",
  "Investigation",
  "Methodology",
  "Project administration",
  "Resources",
  "Software",
  "Supervision",
  "Validation",
  "Visualization",
  "Writing – original draft",
  "Writing – review & editing",
];

interface PeerReviewAssignment {
  id: string;
  manuscript_ref: string;
  title: string;
  abstract?: string;
  blind_alias?: string;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export default function PeerReviewAdminPage() {
  const currentUser = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<"reviewer-desk" | "credit-matrix" | "cope-workflow">("reviewer-desk");

  const [assignments, setAssignments] = useState<PeerReviewAssignment[]>([]);
  const [isLoadingAssignments, setIsLoadingAssignments] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [selectedRef, setSelectedRef] = useState<string>("");

  const [originalityScore, setOriginalityScore] = useState<number>(0);
  const [rigorScore, setRigorScore] = useState<number>(0);
  const [reproducibilityScore, setReproducibilityScore] = useState<number>(0);
  const [thoroughnessScore, setThoroughnessScore] = useState<number>(0);
  const [comments, setComments] = useState<string>("");
  const [reviewVerdict, setReviewVerdict] = useState<"accept" | "minor" | "major" | "reject" | null>(null);
  const [isSavingReview, setIsSavingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [matrixFeedback, setMatrixFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [matrixState, setMatrixState] = useState<Record<string, "lead" | "supporting" | "none">>({});

  const authorSlots = [
    { name: currentUser?.fullName || currentUser?.username || "Primary Author", roleTitle: "Manuscript Owner" },
  ];

  const loadAssignments = useCallback(async () => {
    setIsLoadingAssignments(true);
    setAssignmentsError(null);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/peer-review/assignments`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setAssignmentsError(json?.message || "Couldn't load your peer review assignments right now. Try refreshing the page.");
        setAssignments([]);
        return;
      }
      const json = await res.json();
      const rows: PeerReviewAssignment[] = Array.isArray(json?.data) ? json.data : [];
      setAssignments(rows);
      setSelectedRef((prev) =>
        prev && rows.some((r) => r.manuscript_ref === prev) ? prev : rows[0]?.manuscript_ref || ""
      );
    } catch {
      setAssignmentsError("Network error while loading peer-review assignments.");
      setAssignments([]);
    } finally {
      setIsLoadingAssignments(false);
    }
  }, []);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    if (!selectedRef) {
      setReviewVerdict(null);
      setComments("");
      setOriginalityScore(0);
      setRigorScore(0);
      setReproducibilityScore(0);
      setThoroughnessScore(0);
      setMatrixState({});
      setReviewFeedback(null);
      return;
    }
    let cancelled = false;
    apiFetch(`${resolveApiV1Base()}/peer-review/evaluations/${encodeURIComponent(selectedRef)}`)
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        const ev = json?.data;
        if (!cancelled && ev) {
          setReviewVerdict(ev.verdict || null);
          setOriginalityScore(Number(ev.originality_score ?? 0));
          setRigorScore(Number(ev.rigor_score ?? 0));
          setReproducibilityScore(Number(ev.reproducibility_score ?? 0));
          setThoroughnessScore(Number(ev.thoroughness_score ?? 0));
          setComments(ev.comments || "");
          setReviewFeedback({ type: "success", message: "Loaded saved evaluation." });
        } else if (!cancelled) {
          setReviewVerdict(null);
          setOriginalityScore(0);
          setRigorScore(0);
          setReproducibilityScore(0);
          setThoroughnessScore(0);
          setComments("");
          setReviewFeedback(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReviewFeedback({
            type: "error",
            message: "Unable to load saved evaluation. Please refresh and try again.",
          });
        }
      });

    apiFetch(`${resolveApiV1Base()}/peer-review/credit-matrix/${encodeURIComponent(selectedRef)}`)
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.data?.matrix_json) {
          setMatrixState(json.data.matrix_json);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReviewFeedback({
            type: "error",
            message: "Unable to load saved evaluation. Please refresh and try again.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRef]);

  const activeAssignment = assignments.find((a) => a.manuscript_ref === selectedRef) || null;

  const toggleRole = (authorIdx: number, roleIdx: number) => {
    const key = `${authorIdx}-${roleIdx}`;
    setMatrixState((prev) => {
      const current = prev[key] || "none";
      const next = current === "none" ? "lead" : current === "lead" ? "supporting" : "none";
      return { ...prev, [key]: next };
    });
  };

  const handleSubmitEvaluation = async () => {
    if (!selectedRef || !reviewVerdict) return;
    setIsSavingReview(true);
    setReviewFeedback(null);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/peer-review/evaluations`, {
        method: "POST",
        body: JSON.stringify({
          manuscriptRef: selectedRef,
          verdict: reviewVerdict,
          originalityScore,
          rigorScore,
          reproducibilityScore,
          thoroughnessScore,
          comments,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setReviewFeedback({
          type: "error",
          message: json?.message || "Couldn't save your evaluation right now. Try again in a moment.",
        });
        return;
      }
      setReviewFeedback({
        type: "success",
        message: `Saved evaluation (${reviewVerdict}) for ${selectedRef}.`,
      });
      loadAssignments();
    } catch {
      setReviewFeedback({
        type: "error",
        message: "Network error while saving evaluation.",
      });
    } finally {
      setIsSavingReview(false);
    }
  };

  const handleSaveMatrix = async () => {
    if (!selectedRef) return;
    setMatrixFeedback(null);
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/peer-review/credit-matrix/${encodeURIComponent(selectedRef)}`, {
        method: "PUT",
        body: JSON.stringify({ matrix: matrixState }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setMatrixFeedback({
          type: "error",
          message: json?.message || "Failed to save CRediT matrix.",
        });
        return;
      }
      setMatrixFeedback({
        type: "success",
        message: `CRediT matrix saved for ${selectedRef}.`,
      });
    } catch {
      setMatrixFeedback({
        type: "error",
        message: "Network error while saving CRediT matrix.",
      });
    }
  };

  return (
    <div className="flex-1 min-w-0 h-dvh overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans p-6 sm:p-10 selection:bg-[#3E6248]/20 selection:text-[#173F35]">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E4DCCB] dark:border-[#233327] pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE6D7]/60 dark:bg-[#1F2E23] border border-[#66866A]/30 mb-3">
              <Scale size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
              <span className="font-mono text-xs uppercase tracking-widest text-[#3E6248] dark:text-[#4ADE80] font-semibold">
                Double-Blind Review Workspace
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
              Peer Review &amp; CRediT Attribution
            </h1>
            <p className="font-serif text-base text-[#62685E] dark:text-[#A4B3A2] mt-2 max-w-2xl leading-relaxed">
              Review manuscripts assigned to your account under blinded metadata, record structured scores and feedback, and maintain 14-role CRediT contribution matrices.
            </p>
          </div>

          <button
            type="button"
            onClick={loadAssignments}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] font-mono text-xs text-[#3E6248] dark:text-[#4ADE80] cursor-pointer hover:bg-[#DCE6D7]/40 transition-colors self-start"
          >
            <RefreshCw size={13} />
            <span>Refresh Assignments</span>
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-[#E4DCCB] dark:border-[#233327] pb-3 flex-wrap">
          {[
            { id: "reviewer-desk", label: "Reviewer Workspace", icon: EyeOff },
            { id: "credit-matrix", label: "CRediT 14-Role Matrix", icon: Users2 },
            { id: "cope-workflow", label: "Integrity Guidelines", icon: ShieldAlert },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as "reviewer-desk" | "credit-matrix" | "cope-workflow")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-sans font-semibold transition-all cursor-pointer border ${
                  active
                    ? "bg-[#3E6248] text-[#FAF7F0] border-[#3E6248] shadow-xs"
                    : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A4B3A2] border-[#E4DCCB] dark:border-[#233327] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Assignment Selector / Empty State */}
        {isLoadingAssignments ? (
          <div className="bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-2xl p-8 text-center text-xs font-mono text-[#62685E] dark:text-[#A4B3A2]">
            Loading assigned manuscripts...
          </div>
        ) : assignmentsError ? (
          <div className="bg-white dark:bg-[#131C15] border border-[#B33D35]/40 rounded-2xl p-6 text-xs font-mono text-[#B33D35]">
            {assignmentsError}
          </div>
        ) : assignments.length === 0 ? (
          <div className="bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-10 text-center space-y-3">
            <FileText size={28} className="mx-auto text-[#62685E] opacity-60 dark:text-[#A3B899]" />
            <h2 className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
              No manuscripts currently assigned
            </h2>
            <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] max-w-md mx-auto m-0">
              When an editor assigns a blinded manuscript to your account, it will appear here for evaluation and scoring.
            </p>
          </div>
        ) : (
          <>
            {/* Assignments Selector Strip */}
            <div className="flex items-center gap-2 flex-wrap">
              {assignments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedRef(a.manuscript_ref)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-mono cursor-pointer transition-colors ${
                    a.manuscript_ref === selectedRef
                      ? "bg-[#202920] text-white border-[#202920]"
                      : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A4B3A2] border-[#E4DCCB] dark:border-[#233327]"
                  }`}
                >
                  {a.manuscript_ref} · {a.status}
                </button>
              ))}
            </div>

            {/* TAB 1: REVIEWER DESK */}
            {activeTab === "reviewer-desk" && activeAssignment && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-7 bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-6 sm:p-8 shadow-2xs space-y-5">
                  <div className="flex items-center justify-between border-b border-[#E4DCCB] dark:border-[#233327] pb-3 gap-2 flex-wrap">
                    <span className="font-mono text-xs uppercase font-bold text-[#3E6248] dark:text-[#4ADE80]">
                      Manuscript ID: {activeAssignment.manuscript_ref}
                    </span>
                    <span className="font-mono text-[11px] text-[#62685E] bg-[#FAF7F0] dark:bg-[#18231B] px-2 py-0.5 rounded border border-[#E4DCCB] dark:border-[#233327] dark:text-[#A3B899]">
                      Status: {activeAssignment.status}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                      {activeAssignment.title}
                    </h2>
                    <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] font-mono text-xs text-[#62685E] dark:text-[#A4B3A2]">
                      Author identity redacted for double-blind review · Alias: {activeAssignment.blind_alias || "Anonymous Reviewer"}
                    </div>
                  </div>

                  {activeAssignment.abstract && (
                    <p className="font-serif text-sm text-[#202920] dark:text-[#EDEAE2] leading-relaxed">
                      <strong>Abstract:</strong> {activeAssignment.abstract}
                    </p>
                  )}

                  <div className="pt-3 border-t border-[#E4DCCB] dark:border-[#233327] flex items-center justify-end">
                    <Link
                      href="/reader"
                      className="text-xs font-mono text-[#3E6248] dark:text-[#4ADE80] hover:underline flex items-center gap-1 no-underline font-semibold"
                    >
                      <span>Open Academic Reader</span>
                      <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>

                {/* Reviewer Scorecard */}
                <div className="lg:col-span-5 bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                  <div className="border-b border-[#E4DCCB] dark:border-[#233327] pb-3">
                    <span className="font-mono text-xs uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] font-bold block mb-1">
                      Referee Scorecard
                    </span>
                    <h3 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                      Evaluation &amp; Recommendation
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {[
                      { id: "score-originality", label: "Originality & Novelty", value: originalityScore, set: setOriginalityScore },
                      { id: "score-rigor", label: "Statistical Soundness", value: rigorScore, set: setRigorScore },
                      { id: "score-reproducibility", label: "Reproducibility", value: reproducibilityScore, set: setReproducibilityScore },
                      { id: "score-thoroughness", label: "Literature Thoroughness", value: thoroughnessScore, set: setThoroughnessScore },
                    ].map((crit) => (
                      <div key={crit.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label htmlFor={crit.id} className="font-sans text-[#202920] dark:text-[#EDEAE2]">
                            {crit.label}
                          </label>
                          <span className="font-mono font-bold text-[#3E6248] dark:text-[#4ADE80]">
                            {crit.value.toFixed(1)} / 10
                          </span>
                        </div>
                        <input
                          id={crit.id}
                          type="range"
                          min={0}
                          max={10}
                          step={0.5}
                          value={crit.value}
                          onChange={(e) => crit.set(Number(e.target.value))}
                          className="w-full accent-[#3E6248]"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="review-comments"
                      className="font-mono text-[10.5px] uppercase font-bold tracking-wider text-[#62685E] dark:text-[#A4B3A2] block"
                    >
                      Reviewer Comments
                    </label>
                    <textarea
                      id="review-comments"
                      rows={4}
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      placeholder="Summarize strengths, methodological issues, and requested revisions..."
                      className="w-full px-3 py-2 rounded-xl border border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#18231B] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] resize-y"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="font-mono text-[10.5px] uppercase font-bold tracking-wider text-[#62685E] dark:text-[#A4B3A2] block">
                      Recommendation
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "accept", label: "Accept" },
                        { id: "minor", label: "Minor Revision" },
                        { id: "major", label: "Major Revision" },
                        { id: "reject", label: "Reject" },
                      ].map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => setReviewVerdict(btn.id as "accept" | "minor" | "major" | "reject")}
                          className={`p-2.5 rounded-xl border text-xs font-mono font-semibold transition-all cursor-pointer ${
                            reviewVerdict === btn.id
                              ? "bg-[#202920] text-white border-[#202920] shadow-xs"
                              : "bg-[#FAF7F0] dark:bg-[#18231B] text-[#62685E] dark:text-[#A4B3A2] border-[#E4DCCB] dark:border-[#233327]"
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitEvaluation}
                    disabled={isSavingReview || !reviewVerdict}
                    className="w-full py-3 rounded-full bg-[#3E6248] hover:bg-[#293E30] disabled:opacity-50 text-[#FAF7F0] font-sans text-xs font-semibold uppercase tracking-wider border border-[#66866A]/20 cursor-pointer transition-colors"
                  >
                    {isSavingReview ? "Saving Evaluation..." : "Submit Evaluation"}
                  </button>
                  {reviewFeedback && (
                    <p
                      role={reviewFeedback.type === "error" ? "alert" : "status"}
                      className={`text-xs font-mono m-0 px-3 py-2 rounded-lg border ${
                        reviewFeedback.type === "error"
                          ? "text-[#B33D35] dark:text-[#FCA5A5] bg-[#FBF1F0] dark:bg-[#3A1E1C] border-[#D9A7A3] dark:border-[#6B2D29]"
                          : "text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7]/50 dark:bg-[#1F2E23] border-[#66866A]/30"
                      }`}
                    >
                      {reviewFeedback.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: CREDIT MATRIX */}
            {activeTab === "credit-matrix" && (
              <div className="bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] rounded-3xl p-6 sm:p-8 shadow-2xs space-y-6">
                <div className="border-b border-[#E4DCCB] dark:border-[#233327] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs uppercase tracking-wider text-[#3E6248] dark:text-[#4ADE80] font-bold block mb-1">
                      CRediT Taxonomy · {selectedRef}
                    </span>
                    <h2 className="font-serif text-xl font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
                      Author Contribution Matrix
                    </h2>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#3E6248]" /> Lead
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#DCE6D7] border border-[#66866A]" /> Supporting
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveMatrix}
                      className="ml-2 px-3 py-1.5 rounded-full bg-[#3E6248] hover:bg-[#293E30] text-[#FAF7F0] text-[11px] font-sans font-semibold cursor-pointer transition-colors"
                    >
                      Save Matrix
                    </button>
                  </div>
                </div>
                {matrixFeedback && (
                  <p
                    role={matrixFeedback.type === "error" ? "alert" : "status"}
                    className={`text-xs font-mono m-0 px-3 py-2 rounded-lg border ${
                      matrixFeedback.type === "error"
                        ? "text-[#B33D35] dark:text-[#FCA5A5] bg-[#FBF1F0] dark:bg-[#3A1E1C] border-[#D9A7A3] dark:border-[#6B2D29]"
                        : "text-[#3E6248] dark:text-[#4ADE80] bg-[#DCE6D7]/50 dark:bg-[#1F2E23] border-[#66866A]/30"
                    }`}
                  >
                    {matrixFeedback.message}
                  </p>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#18231B]">
                        <th className="p-3 font-mono font-bold">Role</th>
                        {authorSlots.map((author, aIdx) => (
                          <th key={aIdx} className="p-3 font-serif font-normal min-w-[160px]">
                            <span className="font-bold block">{author.name}</span>
                            <span className="font-mono text-[10px] text-[#62685E] dark:text-[#A4B3A2] block">
                              {author.roleTitle}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4DCCB] dark:divide-[#233327]">
                      {CREDIT_ROLES.map((role, rIdx) => (
                        <tr key={rIdx}>
                          <td className="p-3 font-mono text-[11.5px] font-semibold">{role}</td>
                          {authorSlots.map((_, aIdx) => {
                            const key = `${aIdx}-${rIdx}`;
                            const state = matrixState[key] || "none";
                            return (
                              <td key={aIdx} className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleRole(aIdx, rIdx)}
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold mx-auto cursor-pointer border transition-all ${
                                    state === "lead"
                                      ? "bg-[#3E6248] text-white border-[#3E6248]"
                                      : state === "supporting"
                                      ? "bg-[#DCE6D7] text-[#293E30] border-[#66866A]"
                                      : "bg-transparent text-[#62685E] border-[#E4DCCB] dark:border-[#233327]"
                                  } dark:text-[#A3B899]`}
                                  title={`Toggle contribution for ${role}`}
                                >
                                  {state === "lead" ? "L" : state === "supporting" ? "S" : "—"}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 3: INTEGRITY GUIDELINES */}
        {activeTab === "cope-workflow" && (
          <div className="p-6 rounded-3xl bg-white dark:bg-[#131C15] border border-[#E4DCCB] dark:border-[#233327] shadow-2xs space-y-4">
            <h2 className="font-serif text-lg font-normal text-[#202920] dark:text-[#EDEAE2] m-0">
              Publication Integrity &amp; Conflict-of-Interest Policy
            </h2>
            <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] font-sans leading-relaxed m-0">
              Automated plagiarism scanning, image forensics, and formal ethics escalation workflows are not connected to an external vendor in this deployment. Reviewers must manually disclose conflicts of interest and decline assignments for manuscripts they authored or contributed to.
            </p>
            <div className="p-4 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] flex items-center justify-between gap-4 flex-wrap">
              <span className="font-mono text-xs text-[#202920] dark:text-[#EDEAE2]">
                Escalation Workflow Status: Not enabled
              </span>
              <button
                type="button"
                disabled
                className="px-4 py-2 rounded-full border border-[#B33D35]/40 text-[#B33D35]/60 text-xs font-mono uppercase font-semibold cursor-not-allowed"
              >
                Ethics Escalation (Unavailable)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
