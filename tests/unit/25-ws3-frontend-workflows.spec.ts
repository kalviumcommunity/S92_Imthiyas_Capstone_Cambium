import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Suite 25: Workstream 3 — Frontend Workflows, Error Honesty & Accessibility", () => {
  it("EW-301: bookmarks page invokes removeBookmark API and syncs clear failures honestly", () => {
    const src = read("client/app/bookmarks/page.tsx");
    expect(src).toContain("await removeBookmark(apiMatch.id)");
    expect(src).toContain("Promise.allSettled(");
    expect(src).toContain("saved-searches");
  });

  it("EW-301: opportunities and discover propagate bookmark sync failures instead of silent catch", () => {
    const opps = read("client/app/(protected)/opportunities/page.tsx");
    const disc = read("client/app/(protected)/discover/page.tsx");
    expect(opps).not.toContain("toggleBookmark(id).catch(() => {})");
    expect(opps).not.toContain("removeBookmarkByOpportunity(id).catch(() => {})");
    expect(opps).toContain("createSavedSearch");
    expect(disc).toContain("toggleBookmark(id)");
    expect(disc).toContain("Bookmark sync failed");
  });

  it("EW-302: useOptimisticCompliance does not substitute fake rows or swallow review errors", () => {
    const hook = read("client/lib/hooks/useOptimisticQueries.ts");
    const page = read("client/app/(protected)/compliance/page.tsx");
    expect(hook).not.toContain("if (!live || live.length === 0) return INITIAL_COMPLIANCE_PROTOCOLS");
    expect(hook).toContain('queryClient.invalidateQueries({ queryKey: ["compliance-protocols"] })');
    expect(hook).not.toContain("Non-blocking fallback when viewing static showcase IDs offline");
    expect(page).toContain("No IRB compliance protocols recorded yet.");
  });

  it("EW-303: graph filters live links, agent-reader surfaces API errors, notifications checks refresh result", () => {
    const graph = read("client/app/(protected)/graph/page.tsx");
    const reader = read("client/app/(protected)/agent-reader/page.tsx");
    const notif = read("client/app/(protected)/notifications/page.tsx");
    expect(graph).not.toContain("INITIAL_LINKS.filter(");
    expect(graph).toContain("links.filter(");
    expect(reader).toContain("Live AI assistant is currently unavailable");
    expect(notif).toContain("Inbox sync failed");
  });

  it("EW-304: community wires Report Post + moderator queue endpoints", () => {
    const api = read("client/lib/api.ts");
    const community = read("client/app/(protected)/community/page.tsx");
    expect(api).toContain("/community/posts/${postId}/reports");
    expect(api).toContain("/community/reports/${reportId}/resolve");
    expect(api).toContain("/bookmarks/saved-searches");
    expect(community).toContain("reportCommunityPost");
    expect(community).toContain("getCommunityReports");
    expect(community).toContain("resolveCommunityReport");
  });

  it("EW-305: all 8 formerly unsemantic modals & 4 partial modals wire useAccessibleModal", () => {
    const modalFiles = [
      "client/components/CreateOpportunityModal.tsx",
      "client/components/community/StructuredReviewModal.tsx",
      "client/components/opportunities/GrantEligibilityCheckerModal.tsx",
      "client/components/publications/JournalScopeMatcherModal.tsx",
      "client/components/ui/conflict-modal.tsx",
      "client/components/ui/feature-gate-modal.tsx",
      "client/components/ui/session-lock-modal.tsx",
      "client/components/ui/workspace-provisioning-modal.tsx",
      "client/components/CitationExportModal.tsx",
      "client/components/ui/ai-progress-modal.tsx",
      "client/components/ui/citation-modal.tsx",
      "client/components/ui/destructive-modal.tsx",
    ];
    for (const rel of modalFiles) {
      const content = read(rel);
      expect(content).toContain("useAccessibleModal");
      expect(content).toContain('role="dialog"');
      expect(content).toContain('aria-modal="true"');
    }
  });
});
