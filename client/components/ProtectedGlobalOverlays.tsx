"use client";

import dynamic from "next/dynamic";

const CommandPalette = dynamic(
  () => import("@/components/ui/command-palette").then((mod) => mod.CommandPalette),
  { ssr: false }
);

const ShortcutsModal = dynamic(
  () => import("@/components/ui/shortcuts-modal").then((mod) => mod.ShortcutsModal),
  { ssr: false }
);

const GlobalRagAssistant = dynamic(
  () => import("@/components/ai/GlobalRagAssistant").then((mod) => mod.GlobalRagAssistant),
  { ssr: false }
);

/**
 * Lazily hydrates non-critical global protected-shell overlays (command palette,
 * keyboard shortcuts, and floating RAG copilot) after main route mount so initial
 * protected page JS payloads stay compact.
 */
export function ProtectedGlobalOverlays() {
  return (
    <>
      <CommandPalette />
      <ShortcutsModal />
      <GlobalRagAssistant />
    </>
  );
}
