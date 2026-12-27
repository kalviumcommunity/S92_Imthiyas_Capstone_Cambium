export default function CareersLoading() {
  return (
    <div role="status" aria-label="Loading careers page" className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] font-sans pb-24">
      {/* Header Skeleton */}
      <header className="border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[#E4DCCB] dark:bg-[#1F2E23] animate-pulse" />
          <div className="h-4 w-28 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-4">
          <div className="h-4 w-16 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded animate-pulse" />
          <div className="h-9 w-24 bg-[#3E6248]/20 dark:bg-[#4ADE80]/20 rounded-full animate-pulse" />
        </div>
      </header>

      {/* Hero Skeleton */}
      <main className="max-w-5xl mx-auto px-6 pt-16 space-y-6">
        <div className="h-6 w-32 bg-[#DCE6D7] dark:bg-[#1A281E] rounded-full animate-pulse" />
        <div className="h-12 w-2/3 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded-2xl animate-pulse" />
        <div className="h-5 w-1/2 bg-[#E4DCCB]/70 dark:bg-[#1F2E23]/70 rounded animate-pulse" />

        {/* Roles List Skeleton */}
        <div className="space-y-4 pt-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] h-28 flex items-center justify-between animate-pulse">
              <div className="space-y-2">
                <div className="h-5 w-48 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
                <div className="h-3.5 w-32 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
              </div>
              <div className="h-9 w-28 rounded-full bg-[#3E6248]/20 dark:bg-[#4ADE80]/20" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
