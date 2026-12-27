"use client";

export default function RootLoading() {
  // Render matching theme background instantly during initial route transition
  return (
    <div
      role="status"
      aria-label="Loading Cambium Research"
      className="fixed inset-0 z-[10000] bg-[#FAF7F0] dark:bg-[#0E140F]"
    />
  );
}
