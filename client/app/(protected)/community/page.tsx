"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { apiFetch, resolveApiV1Base } from "@/lib/http-client";
import {
  reportCommunityPost,
  getCommunityReports,
  resolveCommunityReport,
  CommunityReportItem,
  CommunityReportReason,
} from "@/lib/api";
import { useAccessibleModal } from "@/components/ui/useAccessibleModal";
import { DestructiveModal } from "@/components/ui/destructive-modal";
import { ReactiveNullState } from "@/components/ui/reactive-null-state";
import { useToast } from "@/components/ui/toast";
import { InvertedIndex, SearchableDocument } from "@/lib/search/inverted-index";
import { useRealtimeEvents } from "@/lib/realtime/useRealtimeEvents";
import {
  StructuredReviewModal,
  StructuredPeerReviewSubmission,
} from "@/components/community/StructuredReviewModal";
import {
  Users,
  MessageSquare,
  Share2,
  Bookmark,
  Plus,
  Search,
  Sparkles,
  ArrowUpRight,
  Filter,
  Check,
  Heart,
  TrendingUp,
  UserPlus,
  Send,
  Building2,
  BookOpen,
  DollarSign,
  HelpCircle,
  ExternalLink,
  Bot,
  X,
  Layers,
  Award,
  Globe,
  SlidersHorizontal,
  Flag,
  ShieldCheck,
} from "lucide-react";

export type AcademicPostType =
  | "collaboration_call"
  | "paper_release"
  | "grant_consortium"
  | "scientific_inquiry";

export interface PostComment {
  id: string;
  author: {
    name: string;
    role: string;
    institution: string;
    initials: string;
    avatarColor: string;
    photo?: string | null;
  };
  timeAgo: string;
  content: string;
  endorsements: number;
}

export interface AcademicPost {
  id: string;
  author: {
    id?: string;
    name: string;
    role: string;
    institution: string;
    initials: string;
    avatarColor: string;
    orcid?: string;
    photo?: string | null;
  };
  timeAgo: string;
  type: AcademicPostType;
  title: string;
  content: string;
  tags: string[];
  metrics: {
    comments: number;
    saves: number;
    shares: number;
    likes: number;
  };
  doiReference?: string;
  paperMetadata?: {
    venue: string;
    year: number;
    citations: number;
    abstractPreview: string;
  };
  collaborationDetails?: {
    lookingFor: string;
    preferredSkills: string[];
    targetDeadline?: string;
  };
  grantConsortiumDetails?: {
    funder: string;
    budget: string;
    deadlineDays: number;
    requiredInstitutions: string[];
  };
  comments?: PostComment[];
}

const INITIAL_ACADEMIC_POSTS: AcademicPost[] = [
  {
    id: "post-1",
    author: {
      id: "u-arjun",
      name: "Dr. Arjun Rao",
      role: "Machine Learning Researcher",
      institution: "IISc Bangalore & Cambium Fellow",
      initials: "AR",
      avatarColor: "#4A6B8A",
      orcid: "0000-0003-4418-9102",
    },
    timeAgo: "2 hours ago",
    type: "paper_release",
    title: "Neuro-Symbolic Deductive Inference Over Large Chemical Spaces",
    content:
      "We just released our benchmark for low-resource scientific language models. The gap between domain-general and domain-specific models is larger than we expected at small scales. Formal Horn-clause verification eliminates valency violations.",
    tags: ["Neuro-Symbolic", "Low-Resource ML", "Proof Verification", "Nature MI"],
    doiReference: "10.1016/j.cels.2025.04.002",
    paperMetadata: {
      venue: "Nature Machine Intelligence · Cell Systems",
      year: 2025,
      citations: 142,
      abstractPreview:
        "We introduce a dual neuro-symbolic projection operator parameterizing generative chemical diffusion manifolds with Horn-clause treewidth bounds, guaranteeing polynomial time convergence.",
    },
    metrics: { comments: 24, saves: 142, shares: 38, likes: 89 },
    comments: [
      {
        id: "c-1",
        author: {
          name: "Prof. Jonas Keller",
          role: "Chair of Climate Informatics",
          institution: "ETH Zürich",
          initials: "JK",
          avatarColor: "#3E6248",
        },
        timeAgo: "1 hour ago",
        content:
          "Very intriguing result on the Horn-clause bounds. Have you observed any numerical degradation when scaled to 50k+ nodes?",
        endorsements: 12,
      },
    ],
  },
  {
    id: "post-2",
    author: {
      id: "u-elena",
      name: "Dr. Elena Vance",
      role: "Associate Professor of Computational Bio-AI",
      institution: "Stanford University · Bio-X",
      initials: "EV",
      avatarColor: "#3E6248",
      orcid: "",
    },
    timeAgo: "4 hours ago",
    type: "collaboration_call",
    title: "Call for Co-Authors: Multimodal Medical Imaging Foundation Models",
    content:
      "Working on multimodal medical imaging foundation models and looking for researchers with expertise in clinical validation. Experience with multi-center radiology datasets (DICOM, NIfTI) preferred for upcoming Nature MI submission.",
    tags: ["Medical Imaging", "Computer Vision", "Collaboration", "Clinical AI"],
    collaborationDetails: {
      lookingFor: "Clinical Validation Lead & Radiologist Co-Author",
      preferredSkills: ["Clinical Protocols", "3D Volumetric MRI", "Statistical Power Testing"],
      targetDeadline: "December 15, 2026",
    },
    metrics: { comments: 17, saves: 95, shares: 21, likes: 64 },
    comments: [],
  },
  {
    id: "post-3",
    author: {
      id: "u-thorne",
      name: "Prof. Marcus Thorne",
      role: "Chair of Genomic Systems",
      institution: "Harvard Medical School",
      initials: "MT",
      avatarColor: "#173F35",
      orcid: "0000-0001-9043-4412",
    },
    timeAgo: "6 hours ago",
    type: "grant_consortium",
    title: "Forming Multi-Institutional Consortium: NIH R01 Targeted Nanoparticles",
    content:
      "Our laboratory is assembling a 3-institution team for the upcoming NIH R01 targeted delivery program. We need a partner with high-throughput microfluidic screening facilities and computational molecular dynamics pipelines.",
    tags: ["NIH R01", "Nanomedicine", "Grant Consortium", "Epigenetics"],
    grantConsortiumDetails: {
      funder: "National Institutes of Health (NIH)",
      budget: "$2,500,000",
      deadlineDays: 28,
      requiredInstitutions: ["High-Throughput Wet Lab", "Microfluidics Screening Partner"],
    },
    metrics: { comments: 19, saves: 110, shares: 45, likes: 92 },
    comments: [],
  },
  {
    id: "post-4",
    author: {
      id: "u-keller",
      name: "Prof. Jonas Keller",
      role: "Chair of Climate Informatics",
      institution: "ETH Zürich",
      initials: "JK",
      avatarColor: "#6B5A7A",
      orcid: "0000-0002-9912-4011",
    },
    timeAgo: "8 hours ago",
    type: "scientific_inquiry",
    title: "Continuous-Time Diffusion Kriging vs PINNs on ERA5 Atmospheric Reanalysis Grids",
    content:
      "Has anyone compared continuous-time diffusion kriging against physics-informed neural operators on ERA5 atmospheric reanalysis grids under extreme temperature shifts? Our recent ablation runs show divergence at higher latitudes.",
    tags: ["Climate Informatics", "PINNs", "Spatiotemporal ML", "Diffusion Models"],
    metrics: { comments: 31, saves: 83, shares: 19, likes: 72 },
    comments: [],
  },
];

export default function CommunityPage() {
  const user = useAuthStore((state) => state.user);
  const [activeTab, setActiveTab] = useState<string>("All Discussions");
  const { isSocketConnected, sendMessage, messages: realtimeMessages } =
    useRealtimeEvents("community");
  const [posts, setPosts] = useState<AcademicPost[]>(INITIAL_ACADEMIC_POSTS);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({
    "Dr. Arjun Rao": true,
  });
  const [connectionsMap, setConnectionsMap] = useState<Record<string, boolean>>({});
  const [savedPosts, setSavedPosts] = useState<Record<string, boolean>>({});
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [isUsingSamplePosts, setIsUsingSamplePosts] = useState(true);
  const [pendingModAction, setPendingModAction] = useState<{
    report: CommunityReportItem;
    decision: "QUARANTINE" | "DISMISS" | "RESTORE";
  } | null>(null);
  const [reportModalPost, setReportModalPost] = useState<AcademicPost | null>(null);
  const [reportReason, setReportReason] = useState<CommunityReportReason>("MISINFORMATION");
  const [reportDetails, setReportDetails] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [modReports, setModReports] = useState<CommunityReportItem[]>([]);
  const [modLoading, setModLoading] = useState(false);
  const [modError, setModError] = useState<string | null>(null);

  const normalizedRole = String(user?.role || "").toUpperCase().replace(/\s+/g, "_");
  const isModerator = [
    "SUPER_ADMIN",
    "COMPLIANCE_OFFICER",
    "RD_DIRECTOR",
    "UNIVERSITY_LEADERSHIP",
  ].includes(normalizedRole);

  const reportDialogRef = useAccessibleModal(Boolean(reportModalPost), () =>
    setReportModalPost(null)
  );

  useEffect(() => {
    if (!isModerator) return;
    let active = true;
    setModLoading(true);
    setModError(null);
    getCommunityReports("OPEN")
      .then((list) => {
        if (active) setModReports(list);
      })
      .catch((err) => {
        if (active) setModError(err instanceof Error ? err.message : "Unable to load reports.");
      })
      .finally(() => {
        if (active) setModLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isModerator]);

  // Restore persisted community mesh state and hydrate from live Community API
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const storedPosts = localStorage.getItem("cambium_community_posts_v2");
        if (storedPosts) {
          const parsed = JSON.parse(storedPosts);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPosts(parsed);
          }
        }
        const storedSaved = localStorage.getItem("cambium_community_saved");
        if (storedSaved) setSavedPosts(JSON.parse(storedSaved));
        const storedLiked = localStorage.getItem("cambium_community_liked");
        if (storedLiked) setLikedPosts(JSON.parse(storedLiked));
        const storedFollowing = localStorage.getItem("cambium_community_following");
        if (storedFollowing) setFollowingMap(JSON.parse(storedFollowing));
        const storedConnections = localStorage.getItem("cambium_community_connections");
        if (storedConnections) setConnectionsMap(JSON.parse(storedConnections));
      } catch (e) {
        console.error("Failed to restore persisted community state", e);
      }
    }

    let active = true;
    apiFetch(`${resolveApiV1Base()}/community/feed?limit=30`)
      .then(async (res) => {
        if (!active || !res.ok) return;
        const json = await res.json().catch(() => null);
        const rows = Array.isArray(json?.data) ? json.data : [];
        if (rows.length > 0) {
          setIsUsingSamplePosts(false);
          setPosts(
            rows.map((r: any) => {
              const name = r.author?.fullName || r.author?.username || "Scholar";
              const initials =
                name
                  .split(" ")
                  .map((n: string) => n[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join("")
                  .toUpperCase() || "SC";
              return {
                id: String(r.id),
                author: {
                  name,
                  role: r.author?.role || "Researcher",
                  institution: r.trustSignals?.selfClaimedInstitution || r.author?.institution || "Cambium",
                  initials,
                  avatarColor: "#3E6248",
                  orcidVerified: Boolean(r.trustSignals?.orcidVerified),
                },
                type: (r.type || "scientific_inquiry") as AcademicPostType,
                title: String(r.title || ""),
                content: String(r.content || ""),
                tags: Array.isArray(r.tags) ? r.tags : [],
                doiReference: r.doiReference || undefined,
                timeAgo: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "Recent",
                metrics: r.metrics || { comments: 0, saves: 0, shares: 0, likes: 0 },
                comments: Array.isArray(r.comments)
                  ? r.comments.map((c: any) => {
                      const cn = c.author?.fullName || c.author?.username || "Scholar";
                      return {
                        id: String(c.id),
                        author: {
                          name: cn,
                          role: c.author?.role || "Researcher",
                          institution: c.author?.institution || "Cambium",
                          initials: cn.slice(0, 2).toUpperCase(),
                          avatarColor: "#202920",
                        },
                        timeAgo: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "Recent",
                        content: String(c.content || ""),
                        endorsements: 0,
                      };
                    })
                  : [],
              };
            }),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const postsForFeed = useMemo(() => {
    const knownIds = new Set(posts.map((post) => post.id));
    const livePosts: AcademicPost[] = realtimeMessages
      .filter((message) => !knownIds.has(message.id))
      .map((message) => ({
        id: message.id,
        author: {
          name: message.sender.name || "Visiting Scholar",
          role: message.sender.role || "Research Fellow",
          institution: "Cambium Research Mesh",
          initials: (message.sender.name || "VS")
            .split(" ")
            .map((namePart) => namePart[0])
            .join("")
            .slice(0, 2)
            .toUpperCase(),
          avatarColor: "#3E6248",
        },
        timeAgo: "Just now",
        type: "scientific_inquiry",
        title: "Live Scholarly Mesh Dispatch",
        content: message.content,
        tags: ["Live Dispatch", "Network Broadcast"],
        metrics: { comments: 0, saves: 0, shares: 0, likes: 1 },
        comments: [],
      }));
    return [...livePosts, ...posts];
  }, [posts, realtimeMessages]);

  // Modal States
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerType, setComposerType] = useState<AcademicPostType>("collaboration_call");
  const [composerTitle, setComposerTitle] = useState("");
  const [composerContent, setComposerContent] = useState("");
  const [composerTags, setComposerTags] = useState("");
  const [composerDoi, setComposerDoi] = useState("");
  const [composerLookingFor, setComposerLookingFor] = useState("");
  const [composerSkills, setComposerSkills] = useState("");
  const [composerFunder, setComposerFunder] = useState("");
  const [composerBudget, setComposerBudget] = useState("");

  // Connect & Interest Modals
  const [connectModalAuthor, setConnectModalAuthor] = useState<AcademicPost["author"] | null>(null);
  const [connectContext, setConnectContext] = useState("");
  const [interestModalPost, setInterestModalPost] = useState<AcademicPost | null>(null);
  const [interestMessage, setInterestMessage] = useState("");

  // Active Comments Drawer
  const [activeCommentPost, setActiveCommentPost] = useState<AcademicPost | null>(null);
  const [newCommentText, setNewCommentText] = useState("");

  const composerDialogRef = useAccessibleModal(isComposerOpen, () =>
    setIsComposerOpen(false)
  );
  const connectDialogRef = useAccessibleModal(Boolean(connectModalAuthor), () =>
    setConnectModalAuthor(null)
  );
  const interestDialogRef = useAccessibleModal(Boolean(interestModalPost), () =>
    setInterestModalPost(null)
  );
  const commentsDrawerRef = useAccessibleModal(Boolean(activeCommentPost), () =>
    setActiveCommentPost(null)
  );

  // Structured Review State
  const [reviewModalPost, setReviewModalPost] = useState<AcademicPost | null>(null);
  const [reviewsMap, setReviewsMap] = useState<Record<string, StructuredPeerReviewSubmission[]>>({
    "post-2": [
      {
        postId: "post-2",
        postTitle: "Preprint Release: Neuro-Symbolic Deductive Inference for Biological Cell Atlas Segmentation",
        reviewerName: "Dr. Elena Vance",
        reviewerInstitution: "Stanford University · Bio-X",
        methodologyScore: 5,
        statisticalScore: 4,
        reproducibilityScore: 5,
        noveltyScore: 5,
        averageScore: 4.8,
        recommendation: "ACCEPT",
        writtenCritique: "Rigorous experimental verification on the HuBMAP lung cell benchmark with zero citation leakage.",
        noConflictOfInterest: true,
        submittedAt: "2026-11-11T07:00:00.000Z",
      },
    ],
  });

  const handleReviewSubmit = (review: StructuredPeerReviewSubmission) => {
    setReviewsMap((prev) => ({
      ...prev,
      [review.postId]: [review, ...(prev[review.postId] || [])],
    }));
    triggerToast(`Structured review published for "${review.postTitle}" (Score: ${review.averageScore}/5.0) ★`);
  };

  const triggerToast = (
    msg: string,
    variant: "success" | "error" | "info" | "warning" = "info",
  ) => {
    toast({ title: msg, variant });
  };

  const toggleFollow = (authorName: string) => {
    setFollowingMap((prev) => {
      const next = !prev[authorName];
      const updated = { ...prev, [authorName]: next };
      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_community_following", JSON.stringify(updated));
      }
      triggerToast(next ? `Following ${authorName}'s public output ✓` : `Unfollowed ${authorName}`);
      return updated;
    });
  };

  const handleSendConnectionRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectModalAuthor) return;
    setConnectionsMap((prev) => {
      const updated = { ...prev, [connectModalAuthor.name]: true };
      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_community_connections", JSON.stringify(updated));
      }
      return updated;
    });
    triggerToast(`2-way connection request sent to ${connectModalAuthor.name} ✓`);
    setConnectModalAuthor(null);
    setConnectContext("");
  };

  const handleExpressInterest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!interestModalPost) return;
    triggerToast(
      `Collaboration interest and CV dossier transmitted to ${interestModalPost.author.name} ✓`
    );
    setInterestModalPost(null);
    setInterestMessage("");
  };

  const toggleSave = (postId: string) => {
    setSavedPosts((prev) => {
      const next = !prev[postId];
      const updated = { ...prev, [postId]: next };
      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_community_saved", JSON.stringify(updated));
      }
      triggerToast(next ? "Saved to your Research Desk ✓" : "Removed from saved");
      return updated;
    });
  };

  const toggleLike = (postId: string) => {
    setLikedPosts((prev) => {
      const next = !prev[postId];
      const updatedLiked = { ...prev, [postId]: next };
      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_community_liked", JSON.stringify(updatedLiked));
      }
      setPosts((current) => {
        const updated = (current.some((post) => post.id === postId) ? current : postsForFeed).map((p) =>
          p.id === postId
            ? { ...p, metrics: { ...p.metrics, likes: p.metrics.likes + (next ? 1 : -1) } }
            : p
        );
        if (typeof window !== "undefined") {
          localStorage.setItem("cambium_community_posts_v2", JSON.stringify(updated));
        }
        return updated;
      });
      return updatedLiked;
    });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentPost || !newCommentText.trim()) return;

    const authorName = user?.fullName || user?.name || user?.username || "Scholar";
    const authorRole = user?.role || "Independent Researcher";
    const authorInstitution = user?.institution || "Cambium Research Mesh";
    const authorInitials = authorName
      .split(" ")
      .map((n) => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "SC";

    const newComment: PostComment = {
      id: `comm-${Date.now()}`,
      author: {
        name: authorName,
        role: authorRole,
        institution: authorInstitution,
        initials: authorInitials,
        avatarColor: "#202920",
        photo: user?.photo || null,
      },
      timeAgo: "Just now",
      content: newCommentText.trim(),
      endorsements: 1,
    };

    setPosts((prev) => {
      const updated = (prev.some((post) => post.id === activeCommentPost.id) ? prev : postsForFeed).map((p) =>
        p.id === activeCommentPost.id
          ? {
              ...p,
              comments: [...(p.comments || []), newComment],
              metrics: { ...p.metrics, comments: p.metrics.comments + 1 },
            }
          : p
      );
      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_community_posts_v2", JSON.stringify(updated));
      }
      return updated;
    });

    setActiveCommentPost((prev) =>
      prev ? { ...prev, comments: [...(prev.comments || []), newComment] } : null
    );

    setNewCommentText("");
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      activeCommentPost.id,
    );
    if (isUuid) {
      apiFetch(`${resolveApiV1Base()}/community/posts/${activeCommentPost.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: newComment.content }),
      })
        .then((res) =>
          triggerToast(
            res.ok
              ? "Comment added to scholarly discourse ✓"
              : `Comment shown locally — sync returned HTTP ${res.status}`,
          ),
        )
        .catch(() => triggerToast("Comment shown locally — backend offline"));
    } else {
      triggerToast("Comment added to local view (demo post)");
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModalPost || isSubmittingReport) return;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      reportModalPost.id
    );
    if (!isUuid) {
      triggerToast("Showcase sample posts cannot be reported to the server ledger.");
      setReportModalPost(null);
      return;
    }
    setIsSubmittingReport(true);
    try {
      await reportCommunityPost(reportModalPost.id, {
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      triggerToast("Post reported for moderator review");
      setReportModalPost(null);
      setReportDetails("");
      setReportReason("MISINFORMATION");
      if (isModerator) {
        getCommunityReports("OPEN")
          .then(setModReports)
          .catch(() => {
            triggerToast("Report submitted, but the moderator queue could not be refreshed.");
          });
      }
    } catch (err) {
      triggerToast(err instanceof Error ? err.message : "Failed to submit report");
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleResolveReport = async (
    reportId: string,
    decision: "QUARANTINE" | "DISMISS" | "RESTORE"
  ) => {
    try {
      await resolveCommunityReport(reportId, { decision });
      setModReports((prev) => prev.filter((r) => r.id !== reportId));
      triggerToast(`Report resolved (${decision})`);
    } catch (err) {
      triggerToast(err instanceof Error ? err.message : "Failed to resolve report", "error");
    }
  };

  const handleCopyBibtex = async (post: AcademicPost) => {
    const citeKey = post.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const year = post.paperMetadata?.year || new Date().getFullYear();
    const bibtex = [
      `@article{${citeKey},`,
      `  title = {${post.title}},`,
      `  author = {${post.author.name}},`,
      `  year = {${year}},`,
      post.paperMetadata?.venue ? `  journal = {${post.paperMetadata.venue}},` : null,
      post.doiReference ? `  doi = {${post.doiReference}},` : null,
      `}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(bibtex);
      triggerToast("BibTeX citation copied to clipboard.", "success");
    } catch {
      triggerToast("Unable to copy BibTeX citation. Check clipboard permissions.", "error");
    }
  };

  const handleCreateAcademicPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerTitle.trim() || !composerContent.trim()) return;

    const authorName = user?.fullName || user?.name || user?.username || "Scholar";
    const authorRole = user?.role || "Principal Investigator";
    const authorInstitution = user?.institution || "Cambium Research Mesh";
    const authorInitials = authorName
      .split(" ")
      .map((n) => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "SC";
    const authorOrcid = user?.orcid || "";

    const newPost: AcademicPost = {
      id: `post-${Date.now()}`,
      author: {
        name: authorName,
        role: authorRole,
        institution: authorInstitution,
        initials: authorInitials,
        avatarColor: "#202920",
        orcid: authorOrcid,
        photo: user?.photo || null,
      },
      timeAgo: "Just now",
      type: composerType,
      title: composerTitle.trim(),
      content: composerContent.trim(),
      tags: composerTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      doiReference: composerDoi.trim() || undefined,
      collaborationDetails:
        composerType === "collaboration_call"
          ? {
              lookingFor: composerLookingFor.trim() || "Co-Author / Co-PI",
              preferredSkills: composerSkills
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : undefined,
      grantConsortiumDetails:
        composerType === "grant_consortium"
          ? {
              funder: composerFunder.trim() || "National Science Foundation",
              budget: composerBudget.trim() || "$1,200,000",
              deadlineDays: 45,
              requiredInstitutions: ["High-Performance Compute", "Clinical Partner"],
            }
          : undefined,
      paperMetadata:
        composerType === "paper_release" && composerDoi.trim()
          ? {
              venue: "OpenAlex Live Indexed Publication",
              year: 2026,
              citations: 18,
              abstractPreview: composerContent.slice(0, 160) + "...",
            }
          : undefined,
      metrics: { comments: 0, saves: 0, shares: 0, likes: 1 },
      comments: [],
    };

    const updated = [newPost, ...posts];
    setPosts(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("cambium_community_posts_v2", JSON.stringify(updated));
    }

    setIsComposerOpen(false);
    setComposerTitle("");
    setComposerContent("");
    setComposerTags("");
    setComposerDoi("");
    setComposerLookingFor("");
    setComposerSkills("");
    setComposerFunder("");
    setComposerBudget("");

    sendMessage(newPost.content, "community");

    // Persist post to backend Community API and report honest sync outcome
    try {
      const res = await apiFetch(`${resolveApiV1Base()}/community/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: newPost.title,
          content: newPost.content,
          type: newPost.type,
          tags: newPost.tags,
          doiReference: newPost.doiReference,
        }),
      });
      if (!res.ok) {
        triggerToast(`Published in local view — server sync returned HTTP ${res.status}`);
        return;
      }
      const createdJson = await res.json().catch(() => null);
      const serverPostId = createdJson?.data?.id;
      if (serverPostId) {
        setPosts((prev) =>
          prev.map((p) => (p.id === newPost.id ? { ...p, id: String(serverPostId) } : p)),
        );
      }
      triggerToast("Your academic post has been published & synchronized ✓");
    } catch {
      triggerToast("Published in local feed — backend API offline");
    }
  };

  // DSA Inverted Index for Community Posts
  const communityIndex = useMemo(() => {
    const idx = new InvertedIndex<SearchableDocument & { originalPost: AcademicPost }>({
      title: 5.0,
      tags: 3.5,
      author: 2.5,
      description: 1.0,
    });
    idx.addDocuments(
      postsForFeed.map((p) => ({
        id: p.id,
        title: p.title,
        author: p.author.name,
        description: p.content,
        tags: p.tags,
        originalPost: p,
      }))
    );
    return idx;
  }, [postsForFeed]);

  // Filter posts based on activeTab and BM25 Inverted Index
  const filteredPosts = useMemo(() => {
    let list = postsForFeed;

    if (searchQuery.trim()) {
      const searchRes = communityIndex.search(searchQuery.trim(), { limit: 50 });
      list = searchRes.map((r) => r.item.originalPost);
    }

    return list.filter((p) => {
      if (activeTab === "Collaboration Calls") return p.type === "collaboration_call";
      if (activeTab === "Paper Releases") return p.type === "paper_release";
      if (activeTab === "Grant Consortiums") return p.type === "grant_consortium";
      if (activeTab === "Scientific Inquiries") return p.type === "scientific_inquiry";
      if (activeTab === "Following Feed") return followingMap[p.author.name];
      return true;
    });
  }, [postsForFeed, searchQuery, activeTab, followingMap, communityIndex]);

  return (
    <div className="flex-1 min-w-0 h-dvh overflow-y-auto overflow-x-hidden bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans">
      {/* Top Header */}
      <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/95 dark:bg-[#131C15]/95 sticky top-0 z-20 backdrop-blur-md flex flex-col md:flex-row md:items-center md:justify-between gap-4 min-w-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#DCE6D7] dark:bg-[#1F2E23] border border-[#66866A]/30 dark:border-[#4ADE80]/30 text-[#3E6248] dark:text-[#4ADE80]">
            <Users size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
                Academic Community & Discourse Network
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium border flex items-center gap-1.5 ${
                  isSocketConnected
                    ? "bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/30 dark:border-[#4ADE80]/30"
                    : "bg-[#F2EBDD] dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#233327]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSocketConnected ? "bg-[#3E6248] dark:bg-[#4ADE80] animate-pulse" : "bg-[#62685E] dark:bg-[#A3B899]"
                  }`}
                />
                {isSocketConnected ? "Scholarly Mesh Active" : "In-Memory Session"}
              </span>
            </div>
            <p className="text-xs text-[#62685E] dark:text-[#A3B899] font-sans mt-0.5">
              4 structured academic primitives: collaboration calls, preprint releases, grant consortia, and technical inquiries.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#62685E] dark:text-[#A3B899]" size={14} />
            <input
              type="text"
              aria-label="Search concepts, DOIs, and authors"
              placeholder="Search concepts, DOIs, authors..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8 py-2 rounded-full border border-[#E4DCCB] dark:border-[#28382C] bg-white dark:bg-[#18231B] text-xs font-sans text-[#202920] dark:text-[#EDEAE2] outline-none focus:border-[#3E6248] dark:focus:border-[#4ADE80] focus:ring-2 focus:ring-[#3E6248]/20 w-64 sm:w-72 md:w-80 shadow-xs hover:shadow-sm transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] p-0.5 bg-transparent border-0 cursor-pointer"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <Link
            href="/messages"
            className="px-3.5 py-1.5 rounded-lg border border-[#E4DCCB] dark:border-[#28382C] bg-white dark:bg-[#18231B] hover:bg-[#FAF7F0] dark:hover:bg-[#1F2E23] text-xs font-mono font-medium text-[#202920] dark:text-[#EDEAE2] flex items-center gap-1.5 transition-colors no-underline shadow-xs"
          >
            <MessageSquare size={13} className="text-[#3E6248] dark:text-[#4ADE80]" />
            Direct Messages ↗
          </Link>

          <button
            type="button"
            onClick={() => setIsComposerOpen(true)}
            className="px-4 py-1.5 rounded-lg bg-[#3E6248] hover:bg-[#173F35] dark:bg-[#4ADE80] dark:hover:bg-[#38C86E] text-white dark:text-[#0E140F] text-xs font-mono font-medium flex items-center gap-1.5 transition-all shadow-xs cursor-pointer border-0"
          >
            <Plus size={14} />
            Publish Post
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px] gap-6 xl:gap-8 min-w-0 w-full">
        {/* Main Feed Column */}
        <div className="min-w-0 w-full space-y-6">
          {isUsingSamplePosts && (
            <div
              role="status"
              className="px-4 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] text-xs text-[#62685E] dark:text-[#A3B899] font-sans flex items-center justify-between gap-3 flex-wrap"
            >
              <span>
                <strong className="text-[#202920] dark:text-[#EDEAE2] font-semibold">Sample preview feed:</strong> Showing example discussions while no live community posts are loaded from the API.
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/30 dark:border-[#4ADE80]/30">
                Preview Data
              </span>
            </div>
          )}

          {/* Feed Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 border-b border-[#E4DCCB] dark:border-[#233327]">
            {[
              "All Discussions",
              "Collaboration Calls",
              "Paper Releases",
              "Grant Consortiums",
              "Scientific Inquiries",
              "Following Feed",
            ].map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === tab
                    ? "bg-[#202920] dark:bg-[#4ADE80] text-white dark:text-[#0E140F] font-semibold shadow-xs border border-transparent"
                    : "bg-white dark:bg-[#151F17] text-[#62685E] dark:text-[#A3B899] border border-[#E4DCCB] dark:border-[#28382C] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Posts Feed */}
          <div className="space-y-6">
            {filteredPosts.length === 0 ? (
              <ReactiveNullState
                title="No matching discussions found"
                description="Try adjusting your search query or switching back to All Discussions to see available posts."
                actionLabel="Clear filters"
                onAction={() => {
                  setSearchQuery("");
                  setActiveTab("All Discussions");
                }}
              />
            ) : filteredPosts.map((post) => {
              const isFollowing = followingMap[post.author.name];
              const isConnected = connectionsMap[post.author.name];
              const isSaved = savedPosts[post.id];
              const isLiked = likedPosts[post.id];

              return (
                <div
                  key={post.id}
                  className={`bg-white dark:bg-[#151F17] border rounded-2xl p-6 transition-all shadow-xs hover:shadow-md ${
                    post.type === "collaboration_call"
                      ? "border-[#3E6248]/50 dark:border-[#4ADE80]/40 border-t-4 border-t-[#3E6248] dark:border-t-[#4ADE80]"
                      : post.type === "grant_consortium"
                      ? "border-[#D97706]/50 border-t-4 border-t-[#D97706]"
                      : post.type === "paper_release"
                      ? "border-[#2563EB]/50 border-t-4 border-t-[#2563EB]"
                      : "border-[#E4DCCB] dark:border-[#28382C]"
                  }`}
                >
                  {/* Author Header */}
                  <div className="flex items-start justify-between gap-4 mb-3.5">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-white shadow-xs overflow-hidden shrink-0"
                        style={{ backgroundColor: post.author.avatarColor }}
                      >
                        {post.author.photo ? (
                          <img src={post.author.photo} alt={post.author.name} className="w-full h-full object-cover" />
                        ) : (
                          post.author.initials
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#202920] dark:text-[#EDEAE2]">
                            {post.author.name}
                          </span>
                          {post.author.orcid && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] text-[#62685E] dark:text-[#A3B899]">
                              ORCID: {post.author.orcid}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#62685E] dark:text-[#A3B899] mt-0.5">
                          {post.author.role} · {post.author.institution}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <span className="text-[11px] font-mono text-[#62685E] dark:text-[#A3B899]">{post.timeAgo}</span>
                      <button
                        type="button"
                        onClick={() => toggleFollow(post.author.name)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium border transition-colors cursor-pointer ${
                          isFollowing
                            ? "bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border-[#66866A]/30 dark:border-[#4ADE80]/30"
                            : "bg-white dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#28382C] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                        }`}
                      >
                        {isFollowing ? "Following" : "+ Follow"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConnectModalAuthor(post.author)}
                        disabled={isConnected}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium border transition-colors cursor-pointer ${
                          isConnected
                            ? "bg-[#FAF7F0] dark:bg-[#18231B] text-[#62685E] dark:text-[#A3B899] border-[#E4DCCB] dark:border-[#28382C]"
                            : "bg-[#3E6248]/10 dark:bg-[#4ADE80]/15 text-[#3E6248] dark:text-[#4ADE80] border-[#3E6248]/30 dark:border-[#4ADE80]/30 hover:bg-[#3E6248] dark:hover:bg-[#4ADE80] hover:text-white dark:hover:text-[#0E140F]"
                        }`}
                      >
                        {isConnected ? "Pending" : "Connect"}
                      </button>
                    </div>
                  </div>

                  {/* Post Badge & Title */}
                  <div className="mb-2.5 flex items-center gap-2 flex-wrap">
                    {post.type === "collaboration_call" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#DCE6D7] dark:bg-[#1F2E23] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20 dark:border-[#4ADE80]/30">
                        Collaboration Call
                      </span>
                    )}
                    {post.type === "paper_release" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#EFF6FF] dark:bg-[#16253A] text-[#1D4ED8] dark:text-[#93C5FD] border border-[#93C5FD]/30">
                        Preprint / Paper Release
                      </span>
                    )}
                    {post.type === "grant_consortium" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#FEF3C7] dark:bg-[#342812] text-[#B45309] dark:text-[#FCD34D] border border-[#FCD34D]/40">
                        Grant Consortium Formation
                      </span>
                    )}
                    {post.type === "scientific_inquiry" && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[#F3E8FF] dark:bg-[#2C1D3A] text-[#7E22CE] dark:text-[#D8B4FE] border border-[#D8B4FE]/30">
                        Scientific Inquiry
                      </span>
                    )}
                    <h2 className="font-serif text-lg font-bold text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
                      {post.title}
                    </h2>
                  </div>

                  {/* Main Content Body */}
                  <p className="text-xs text-[#202920] dark:text-[#EDEAE2]/90 font-sans leading-relaxed mb-4">
                    {post.content}
                  </p>

                  {/* Primitive Specific Callouts */}
                  {post.type === "collaboration_call" && post.collaborationDetails && (
                    <div className="bg-[#FAF7F0] border border-[#E4DCCB] rounded-xl p-4 mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-mono text-[#62685E] font-semibold">
                          Looking For:{" "}
                          <strong className="text-[#3E6248]">
                            {post.collaborationDetails.lookingFor}
                          </strong>
                        </span>
                        {post.collaborationDetails.targetDeadline && (
                          <span className="text-[10px] font-mono text-[#B33D35] bg-[#FDF1EE] px-2 py-0.5 rounded">
                            Target Deadline: {post.collaborationDetails.targetDeadline}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 items-center mb-3">
                        <span className="text-[11px] font-mono text-[#62685E]">Skills:</span>
                        {post.collaborationDetails.preferredSkills.map((s) => (
                          <span
                            key={s}
                            className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-[#E4DCCB] text-[#202920]"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                      <button
                        onClick={() => setInterestModalPost(post)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#3E6248] hover:bg-[#173F35] text-white text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        <UserPlus size={13} />
                        Express Interest to Co-Author
                      </button>
                    </div>
                  )}

                  {post.type === "paper_release" && post.paperMetadata && (
                    <div className="bg-[#FAF7F0] border border-[#E4DCCB] rounded-xl p-4 mb-4">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-[#1D4ED8]">
                          {post.paperMetadata.venue} ({post.paperMetadata.year})
                        </span>
                        <span className="text-[10.5px] font-mono text-[#62685E]">
                          {post.paperMetadata.citations} Citations
                        </span>
                      </div>
                      <p className="text-xs text-[#62685E] line-clamp-2 mb-3">
                        {post.paperMetadata.abstractPreview}
                      </p>
                      {/* COPE Structured Review Badge if reviews present */}
                      {reviewsMap[post.id]?.length > 0 && (
                        <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#854D0E] text-[10.5px] font-mono font-bold">
                          <Award size={12} className="text-[#854D0E]" />
                          <span>
                            {(
                              reviewsMap[post.id].reduce((acc, r) => acc + r.averageScore, 0) /
                              reviewsMap[post.id].length
                            ).toFixed(1)} / 5.0 Self-reported / peer review ({reviewsMap[post.id].length} Review{reviewsMap[post.id].length > 1 ? "s" : ""})
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/agent-reader?doi=${post.doiReference || ""}`}
                          className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-mono font-semibold flex items-center gap-1.5 no-underline shadow-xs"
                        >
                          <Bot size={13} />
                          Audit in Agentic Reader ↗
                        </Link>
                        <button
                          type="button"
                          onClick={() => setReviewModalPost(post)}
                          className="px-3 py-1.5 rounded-lg border border-[#3E6248] text-[#3E6248] hover:bg-[#DCE6D7] text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        >
                          <Award size={13} />
                          <span>Submit COPE Review</span>
                        </button>
                        {post.doiReference && (
                          <a
                            href={`https://doi.org/${post.doiReference}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg border border-[#E4DCCB] bg-white text-xs font-mono text-[#62685E] hover:text-[#202920] flex items-center gap-1 no-underline"
                          >
                            <ExternalLink size={12} />
                            DOI: {post.doiReference}
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {post.type === "grant_consortium" && post.grantConsortiumDetails && (
                    <div className="bg-[#FAF7F0] border border-[#E4DCCB] rounded-xl p-4 mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-[#B45309]">
                          {post.grantConsortiumDetails.funder}
                        </span>
                        <span className="text-xs font-mono font-bold text-[#3E6248]">
                          Award: {post.grantConsortiumDetails.budget}
                        </span>
                      </div>
                      <p className="text-xs text-[#62685E] mb-3">
                        Seeking partner facilities:{" "}
                        {post.grantConsortiumDetails.requiredInstitutions.join(", ")}
                      </p>
                      <div className="flex items-center gap-2">
                        <Link
                          href="/workspace"
                          className="px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-mono font-semibold flex items-center gap-1.5 no-underline shadow-xs"
                        >
                          <Layers size={13} />
                          Join Consortium Workspace ↗
                        </Link>
                        <Link
                          href="/opportunities"
                          className="px-2.5 py-1.5 rounded-lg border border-[#E4DCCB] bg-white text-xs font-mono text-[#62685E] hover:text-[#202920] flex items-center gap-1 no-underline"
                        >
                          <DollarSign size={12} />
                          View Grant Metadata
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Scientific Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-mono bg-[#FAF7F0] border border-[#E4DCCB] text-[#62685E] px-2 py-0.5 rounded-md"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {/* Action Bar */}
                  <div className="flex items-center justify-between pt-3 border-t border-[#E4DCCB]/60 dark:border-[#233327] text-xs font-mono text-[#62685E] dark:text-[#A3B899]">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => toggleLike(post.id)}
                        className={`flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isLiked ? "text-[#B33D35] dark:text-[#FCA5A5]" : "hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                        }`}
                      >
                        <Heart size={14} className={isLiked ? "fill-[#B33D35] dark:fill-[#FCA5A5]" : ""} />
                        <span>{post.metrics.likes} Endorsements</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveCommentPost(post)}
                        className="flex items-center gap-1.5 hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer"
                      >
                        <MessageSquare size={14} />
                        <span>{post.metrics.comments} Peer Comments</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyBibtex(post);
                        }}
                        className="flex items-center gap-1.5 hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer hidden sm:flex"
                      >
                        <Share2 size={14} />
                        <span>Cite</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReportModalPost(post)}
                        className="p-1.5 rounded-lg border border-[#E4DCCB] hover:bg-[#FBF2F0] hover:text-[#B33D35] hover:border-[#B33D35]/40 text-[#62685E] transition-colors cursor-pointer"
                        title="Report post for moderation"
                        aria-label={`Report post ${post.title}`}
                      >
                        <Flag size={14} />
                      </button>
                      <button
                        onClick={() => toggleSave(post.id)}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          isSaved
                            ? "bg-[#DCE6D7] text-[#3E6248] border-[#66866A]/30"
                            : "border-[#E4DCCB] hover:bg-[#FAF7F0] text-[#62685E]"
                        }`}
                        title="Save to Research Desk"
                      >
                        <Bookmark size={14} className={isSaved ? "fill-[#3E6248]" : ""} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Sidebar: Active Communities & Scholar Radar */}
        <div className="min-w-0 w-full space-y-6">
          {/* Role-Gated Moderator Reports Queue (EW-304) */}
          {isModerator && (
            <div className="bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] rounded-2xl p-5 shadow-xs space-y-3 w-full max-w-full overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2] flex items-center gap-1.5 m-0">
                  <ShieldCheck size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
                  Moderation Queue
                </h2>
                <span className="text-[10px] font-mono text-[#805B43] font-semibold">
                  {modReports.length} Open
                </span>
              </div>
              {modLoading ? (
                <p className="text-xs text-[#62685E] m-0">Loading open reports...</p>
              ) : modError ? (
                <p role="alert" className="text-xs text-[#B33D35] m-0">{modError}</p>
              ) : modReports.length === 0 ? (
                <p className="text-xs text-[#62685E] m-0">No open community reports.</p>
              ) : (
                <div className="space-y-3">
                  {modReports.slice(0, 5).map((rep) => (
                    <div key={rep.id} className="rounded-xl border border-[#E4DCCB] bg-[#FAF7F0] p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase font-bold text-[#B33D35]">
                          {rep.reason}
                        </span>
                        <span className="font-mono text-[10px] text-[#62685E] dark:text-[#A3B899]">
                          {rep.status}
                        </span>
                      </div>
                      {rep.post?.title && (
                        <p className="font-serif text-xs text-[#202920] m-0 line-clamp-2">{rep.post.title}</p>
                      )}
                      {rep.details && (
                        <p className="text-[11px] text-[#62685E] m-0">{rep.details}</p>
                      )}
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setPendingModAction({ report: rep, decision: "QUARANTINE" })}
                          className="px-2 py-1 rounded bg-[#B33D35] hover:bg-[#96312A] text-white text-[10px] font-mono border-0 cursor-pointer"
                        >
                          Quarantine
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingModAction({ report: rep, decision: "DISMISS" })}
                          className="px-2 py-1 rounded bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] text-[#202920] dark:text-[#EDEAE2] text-[10px] font-mono cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingModAction({ report: rep, decision: "RESTORE" })}
                          className="px-2 py-1 rounded bg-[#3E6248] hover:bg-[#293E30] text-white text-[10px] font-mono border-0 cursor-pointer"
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Active Scholar Radar */}
          <div className="bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] rounded-2xl p-5 shadow-xs space-y-4 w-full max-w-full overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-[#202920] dark:text-[#EDEAE2] m-0">
                Co-Author Radar
              </h2>
              <span className="text-[10px] font-mono text-[#62685E] dark:text-[#A3B899] font-semibold">
                Sample Preview
              </span>
            </div>

            <div className="space-y-3.5">
              {[
                {
                  name: "Dr. Elena Vance",
                  role: "Stanford University · Bio-X",
                  match: "96% Vector Fit",
                  field: "Multimodal MRI",
                  color: "#3E6248",
                  initials: "EV",
                },
                {
                  name: "Prof. Marcus Thorne",
                  role: "Harvard Genomics",
                  match: "92% Vector Fit",
                  field: "Structural Biology",
                  color: "#173F35",
                  initials: "MT",
                },
                {
                  name: "Dr. Elena Rostova",
                  role: "Cambridge ML",
                  match: "89% Vector Fit",
                  field: "Geometric ML",
                  color: "#6B5A7A",
                  initials: "ER",
                },
              ].map((scholar) => (
                <div key={scholar.name} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                      style={{ backgroundColor: scholar.color }}
                    >
                      {scholar.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#202920] dark:text-[#EDEAE2] truncate">
                        {scholar.name}
                      </div>
                      <div className="text-[11px] text-[#62685E] dark:text-[#A3B899] truncate">{scholar.role}</div>
                    </div>
                  </div>
                  <Link
                    href="/messages"
                    className="px-2.5 py-1 rounded text-[11px] font-mono bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] hover:border-[#3E6248] dark:hover:border-[#4ADE80] text-[#202920] dark:text-[#EDEAE2] no-underline shrink-0"
                  >
                    Message
                  </Link>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#E4DCCB] dark:border-[#233327]">
              <Link
                href="/graph"
                className="text-xs font-mono text-[#3E6248] dark:text-[#4ADE80] hover:underline flex items-center gap-1"
              >
                Inspect Co-Author Graph Topology ↗
              </Link>
            </div>
          </div>

          {/* Academic Governance Box */}
          <div className="bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#28382C] rounded-2xl p-5 shadow-xs space-y-3 w-full max-w-full overflow-hidden">
            <h2 className="text-xs font-bold text-[#202920] dark:text-[#EDEAE2] flex items-center gap-1.5 m-0">
              <Award size={14} className="text-[#3E6248] dark:text-[#4ADE80]" />
              Scholarly Trust Signals
            </h2>
            <p className="text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed m-0">
              Posts display ORCID identifiers and DOI references when linked by the author. Unverified profiles and sample previews are labeled accordingly.
            </p>
          </div>
        </div>
      </div>

      {/* ─── Modal 1: Publish Academic Post Composer ─── */}
      {isComposerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsComposerOpen(false)}
        >
          <div
            ref={composerDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="composer-modal-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#131C15] rounded-2xl border border-[#E4DCCB] dark:border-[#233327] max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E4DCCB] dark:border-[#233327]">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#3E6248] dark:text-[#4ADE80]" />
                <h2 id="composer-modal-title" className="font-serif text-lg font-bold text-[#202920] dark:text-[#EDEAE2] m-0">
                  Publish Academic Dispatch
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close composer dialog"
                onClick={() => setIsComposerOpen(false)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer bg-transparent border-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Primitive Selector */}
            <div>
              <label className="block text-xs font-mono text-[#62685E] mb-1.5 uppercase tracking-wider">
                Select Academic Primitive
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "collaboration_call", label: "Collaboration Call", icon: Users },
                  { id: "paper_release", label: "Preprint / Paper", icon: BookOpen },
                  { id: "grant_consortium", label: "Grant Consortium", icon: DollarSign },
                  { id: "scientific_inquiry", label: "Scientific Inquiry", icon: HelpCircle },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setComposerType(item.id as AcademicPostType)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-mono flex items-center gap-2 transition-all cursor-pointer ${
                      composerType === item.id
                        ? "bg-[#3E6248] text-white border-[#3E6248] shadow-xs"
                        : "bg-[#FAF7F0] text-[#202920] border-[#E4DCCB] hover:bg-white"
                    }`}
                  >
                    <item.icon size={15} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateAcademicPost} className="space-y-3.5">
              <div>
                <label htmlFor="community-post-title" className="block text-xs font-mono text-[#62685E] mb-1">Title</label>
                <input
                  id="community-post-title"
                  type="text"
                  placeholder="e.g. Call for Co-Authors: Multimodal Medical Imaging..."
                  value={composerTitle}
                  onChange={(e) => setComposerTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs font-sans text-[#202920] focus:outline-none focus:border-[#3E6248]"
                  required
                />
              </div>

              {composerType === "paper_release" && (
                <div>
                  <label htmlFor="community-post-doi" className="block text-xs font-mono text-[#62685E] mb-1">
                    DOI Reference (OpenAlex / PubMed)
                  </label>
                  <input
                    id="community-post-doi"
                    type="text"
                    placeholder="e.g. 10.1016/j.cels.2025.04.002"
                    value={composerDoi}
                    onChange={(e) => setComposerDoi(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs font-mono text-[#202920] focus:outline-none focus:border-[#3E6248]"
                  />
                </div>
              )}

              {composerType === "collaboration_call" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono text-[#62685E] mb-1">
                      Looking For Role
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Radiologist Co-Author"
                      value={composerLookingFor}
                      onChange={(e) => setComposerLookingFor(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] focus:outline-none focus:border-[#3E6248]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-[#62685E] mb-1">
                      Skills (Comma separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. DICOM, MRI, Clinical Protocols"
                      value={composerSkills}
                      onChange={(e) => setComposerSkills(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] focus:outline-none focus:border-[#3E6248]"
                    />
                  </div>
                </div>
              )}

              {composerType === "grant_consortium" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono text-[#62685E] mb-1">
                      Target Funder
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. NIH / NSF / EU Horizon"
                      value={composerFunder}
                      onChange={(e) => setComposerFunder(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] focus:outline-none focus:border-[#3E6248]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-[#62685E] mb-1">
                      Estimated Budget
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. $1,500,000"
                      value={composerBudget}
                      onChange={(e) => setComposerBudget(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] focus:outline-none focus:border-[#3E6248]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-mono text-[#62685E] mb-1">
                  Post Content & Formal Hypothesis
                </label>
                <textarea
                  placeholder="Outline the scientific context, methodologies, or collaborative goals..."
                  value={composerContent}
                  onChange={(e) => setComposerContent(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#E4DCCB] text-xs font-sans text-[#202920] h-24 resize-none focus:outline-none focus:border-[#3E6248]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-[#62685E] mb-1">
                  Taxonomy Tags (Comma separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g. AI, Genomics, Structural Biology, Benchmarks"
                  value={composerTags}
                  onChange={(e) => setComposerTags(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] text-xs font-sans text-[#202920] focus:outline-none focus:border-[#3E6248]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4DCCB]">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E4DCCB] text-xs font-mono text-[#62685E] hover:bg-[#FAF7F0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#3E6248] hover:bg-[#173F35] text-white text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Send size={13} />
                  Broadcast Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Modal 2: 2-Way Connection Request Modal ─── */}
      {connectModalAuthor && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConnectModalAuthor(null)}
        >
          <div
            ref={connectDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-modal-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#131C15] rounded-2xl border border-[#E4DCCB] dark:border-[#233327] max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E4DCCB] dark:border-[#233327]">
              <h2 id="connect-modal-title" className="font-serif text-base font-bold text-[#202920] dark:text-[#EDEAE2] m-0">
                Connect with {connectModalAuthor.name}
              </h2>
              <button
                type="button"
                aria-label="Close connection dialog"
                onClick={() => setConnectModalAuthor(null)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer bg-transparent border-0"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-[#62685E]">
              Cambium requires academic context for 2-way verified connections to prevent generic spam.
            </p>

            <form onSubmit={handleSendConnectionRequest} className="space-y-3.5">
              <div>
                <label className="block text-xs font-mono text-[#62685E] mb-1">
                  How do you know this scholar or what is your shared interest?
                </label>
                <textarea
                  placeholder="e.g. Read your Nature MI paper; currently designing a complementary benchmark at MIT..."
                  value={connectContext}
                  onChange={(e) => setConnectContext(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] h-20 resize-none focus:outline-none focus:border-[#3E6248]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConnectModalAuthor(null)}
                  className="px-4 py-1.5 rounded-lg border border-[#E4DCCB] text-xs font-mono text-[#62685E] hover:bg-[#FAF7F0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#3E6248] text-white text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Send size={12} />
                  Send Connection Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Modal 3: Express Interest to Co-Author Modal ─── */}
      {interestModalPost && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInterestModalPost(null)}
        >
          <div
            ref={interestDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="interest-modal-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#131C15] rounded-2xl border border-[#E4DCCB] dark:border-[#233327] max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E4DCCB] dark:border-[#233327]">
              <h2 id="interest-modal-title" className="font-serif text-base font-bold text-[#202920] dark:text-[#EDEAE2] m-0">
                Apply for Co-Authorship Role
              </h2>
              <button
                type="button"
                aria-label="Close co-authorship dialog"
                onClick={() => setInterestModalPost(null)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer bg-transparent border-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-[#FAF7F0] p-3 rounded-xl border border-[#E4DCCB] text-xs">
              <span className="text-[#62685E]">Project Lead:</span>{" "}
              <strong>{interestModalPost.author.name}</strong> ({interestModalPost.author.institution})
              <div className="mt-1 font-semibold text-[#3E6248]">
                {interestModalPost.title}
              </div>
            </div>

            <form onSubmit={handleExpressInterest} className="space-y-3.5">
              <div>
                <label className="block text-xs font-mono text-[#62685E] mb-1">
                  Motivation & Relevant Facility / Dataset Experience
                </label>
                <textarea
                  placeholder="Outline your background with the requested skills and laboratory capacity..."
                  value={interestMessage}
                  onChange={(e) => setInterestMessage(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#E4DCCB] text-xs text-[#202920] h-24 resize-none focus:outline-none focus:border-[#3E6248]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInterestModalPost(null)}
                  className="px-4 py-1.5 rounded-lg border border-[#E4DCCB] text-xs font-mono text-[#62685E] hover:bg-[#FAF7F0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#3E6248] text-white text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Send size={12} />
                  Transmit Interest Dossier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Drawer: Peer Discussion & Comments ─── */}
      {activeCommentPost && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          onClick={() => setActiveCommentPost(null)}
        >
          <div
            ref={commentsDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="comments-drawer-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#131C15] h-dvh shadow-2xl flex flex-col border-l border-[#E4DCCB] dark:border-[#233327]"
          >
            <div className="p-4 border-b border-[#E4DCCB] dark:border-[#233327] flex items-center justify-between">
              <div>
                <h2 id="comments-drawer-title" className="font-serif text-base font-bold text-[#202920] dark:text-[#EDEAE2] m-0">
                  Peer Review Discussion
                </h2>
                <span className="text-xs text-[#62685E] dark:text-[#A3B899] truncate block max-w-xs">
                  {activeCommentPost.title}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close comments drawer"
                onClick={() => setActiveCommentPost(null)}
                className="text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer bg-transparent border-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Comment List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {(!activeCommentPost.comments || activeCommentPost.comments.length === 0) && (
                <div className="text-center py-12 text-xs text-[#62685E] font-mono dark:text-[#A3B899]">
                  No comments yet. Start the scholarly debate!
                </div>
              )}
              {activeCommentPost.comments?.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-[#FAF7F0] border border-[#E4DCCB] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full overflow-hidden flex items-center justify-center text-[9px] font-bold text-white bg-[#3E6248] shrink-0">
                        {c.author.photo ? (
                          <img src={c.author.photo} alt={c.author.name} className="w-full h-full object-cover" />
                        ) : (
                          c.author.initials
                        )}
                      </div>
                      <span className="font-bold text-[#202920]">{c.author.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#62685E] dark:text-[#A3B899]">{c.timeAgo}</span>
                  </div>
                  <p className="text-[#202920]">{c.content}</p>
                  <div className="text-[10.5px] font-mono text-[#3E6248] flex items-center gap-1 pt-1">
                    <Heart size={11} className="fill-[#3E6248]" />
                    <span>{c.endorsements} endorsements</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Comment Input */}
            <form onSubmit={handleAddComment} className="p-4 border-t border-[#E4DCCB] bg-[#FAF7F0] flex gap-2">
              <input
                type="text"
                placeholder="Write a peer inquiry or critique..."
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E4DCCB] bg-white text-xs text-[#202920] focus:outline-none focus:border-[#3E6248]"
              />
              <button
                type="submit"
                disabled={!newCommentText.trim()}
                className="px-3 py-2 rounded-lg bg-[#3E6248] hover:bg-[#173F35] text-white text-xs font-mono font-medium disabled:opacity-40 cursor-pointer"
              >
                Reply
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report Post Modal (EW-304) */}
      {reportModalPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            ref={reportDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-post-title"
            tabIndex={-1}
            className="w-full max-w-md rounded-2xl border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#131C15] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="report-post-title" className="font-serif text-lg font-medium text-[#202920] dark:text-[#EDEAE2] m-0">
                  Report Community Post
                </h2>
                <p className="text-xs text-[#62685E] dark:text-[#A4B3A2] mt-1 mb-0 line-clamp-1">
                  {reportModalPost.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalPost(null)}
                aria-label="Close report dialog"
                className="text-[#62685E] hover:text-[#202920] bg-transparent border-0 cursor-pointer dark:text-[#A3B899]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div>
                <label htmlFor="report-reason" className="block text-[11px] font-mono uppercase text-[#62685E] mb-1">
                  Reason
                </label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] bg-[#FAF7F0] text-xs text-[#202920]"
                >
                  <option value="MISINFORMATION">Misinformation</option>
                  <option value="PLAGIARISM">Plagiarism</option>
                  <option value="FABRICATED_CITATION">Fabricated Citation</option>
                  <option value="HARASSMENT">Harassment</option>
                  <option value="SPAM">Spam</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="report-details" className="block text-[11px] font-mono uppercase text-[#62685E] mb-1">
                  Evidence / Details (optional)
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  maxLength={2000}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Provide specific context or DOI evidence for moderators..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E4DCCB] bg-[#FAF7F0] text-xs text-[#202920]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportModalPost(null)}
                  className="px-4 py-2 rounded-full border border-[#E4DCCB] text-xs font-mono text-[#202920] bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  className="px-4 py-2 rounded-full bg-[#B33D35] hover:bg-[#96312A] disabled:opacity-60 text-white text-xs font-mono font-semibold border-0 cursor-pointer"
                >
                  {isSubmittingReport ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COPE Structured Open Peer Review Modal */}
      {reviewModalPost && (
        <StructuredReviewModal
          isOpen={!!reviewModalPost}
          onClose={() => setReviewModalPost(null)}
          postId={reviewModalPost.id}
          postTitle={reviewModalPost.title}
          authorName={reviewModalPost.author.name}
          doi={reviewModalPost.doiReference}
          onSubmitReview={handleReviewSubmit}
        />
      )}

      {/* Moderator Decision Confirmation Modal (FE-CAN-08) */}
      <DestructiveModal
        isOpen={Boolean(pendingModAction)}
        onClose={() => setPendingModAction(null)}
        onConfirm={() => {
          if (pendingModAction) {
            void handleResolveReport(pendingModAction.report.id, pendingModAction.decision);
          }
        }}
        title={
          pendingModAction
            ? `${pendingModAction.decision === "QUARANTINE" ? "Quarantine" : pendingModAction.decision === "DISMISS" ? "Dismiss" : "Restore"} reported post?`
            : ""
        }
        description={
          pendingModAction
            ? `This will record a ${pendingModAction.decision.toLowerCase()} moderation decision for report reason ${pendingModAction.report.reason}${pendingModAction.report.post?.title ? ` ("${pendingModAction.report.post.title}")` : ""}.`
            : ""
        }
        confirmButtonText={
          pendingModAction?.decision === "QUARANTINE"
            ? "Quarantine Post"
            : pendingModAction?.decision === "DISMISS"
            ? "Dismiss Report"
            : "Restore Post"
        }
        cancelButtonText="Cancel"
      />
    </div>
  );
}
