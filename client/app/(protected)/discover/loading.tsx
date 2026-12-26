export default function DiscoverLoading() {
  return (
    <div role="status" className="flex flex-1 h-dvh overflow-hidden bg-canvas dark:bg-[#0E140F] font-sans" aria-label="Loading discover">
      <div className="flex flex-1 min-w-0 overflow-hidden">
        <main className="flex-1 min-w-0 max-w-[820px] px-10 py-8 overflow-y-auto h-dvh">
          <div className="h-3 w-20 rounded bg-edge-default dark:bg-[#233327] mb-2 animate-pulse" />
          <div className="h-8 w-96 rounded-md bg-edge-default dark:bg-[#233327] mb-3 animate-pulse" />
          <div className="h-4 w-80 rounded bg-edge-default/60 dark:bg-[#233327]/60 mb-6 animate-pulse" />
          <div className="h-10 w-full rounded-md bg-surface-raised dark:bg-[#18231B] border border-edge-default dark:border-[#233327] mb-8 animate-pulse" />
          <div className="grid gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 rounded-md bg-surface-raised dark:bg-[#18231B] border border-edge-default dark:border-[#233327] animate-pulse p-4" />
            ))}
          </div>
        </main>
        <div className="w-[288px] p-8 border-l border-edge-default dark:border-[#233327] hidden lg:block bg-surface-base dark:bg-[#0E140F]">
          <div className="h-4 w-32 rounded bg-edge-default dark:bg-[#233327] mb-4 animate-pulse" />
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded bg-surface-raised dark:bg-[#18231B] border border-edge-default dark:border-[#233327] animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}