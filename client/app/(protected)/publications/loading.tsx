export default function PublicationsLoading() {
  return (
    <div role="status" aria-label="Loading publications" className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] font-sans pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90 backdrop-blur-md px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-2 rounded-full bg-[#66866A]/40 dark:bg-[#4ADE80]/40 animate-pulse" />
          <div className="h-4 w-48 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded animate-pulse" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-8 w-28 rounded-full bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 animate-pulse" />
          <div className="h-8 w-32 rounded-full bg-[#3E6248]/20 dark:bg-[#4ADE80]/20 animate-pulse" />
        </div>
      </header>

      {/* Main Content Skeleton */}
      <main className="max-w-[1360px] mx-auto px-8 py-8">
        {/* Title area */}
        <div className="mb-8">
          <div className="h-4 w-40 bg-[#F2EBDD] dark:bg-[#131C15] rounded-full mb-2 animate-pulse" />
          <div className="h-9 w-96 max-w-full bg-[#E4DCCB] dark:bg-[#1F2E23] rounded-xl mb-2 animate-pulse" />
          <div className="h-4 w-[540px] max-w-full bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded animate-pulse" />
        </div>

        {/* Tab & Search controls */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 w-24 rounded-xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] animate-pulse" />
            ))}
          </div>
          <div className="h-9 w-64 rounded-xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] animate-pulse" />
        </div>

        {/* Publications List Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] animate-pulse flex flex-col justify-between h-52">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="h-4 w-20 bg-[#F2EBDD] dark:bg-[#131C15] rounded-full" />
                    <div className="h-3 w-32 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
                  </div>
                  <div className="h-5 w-4/5 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded mb-2" />
                  <div className="h-3 w-full bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded mb-1.5" />
                  <div className="h-3 w-3/4 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-[#E4DCCB]/40 dark:border-[#233327]/40">
                  <div className="h-3 w-32 bg-[#DCE6D7] dark:bg-[#1A281E] rounded" />
                  <div className="h-3 w-20 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
                </div>
              </div>
            ))}
          </div>

          {/* Right Rail / Recommendations Skeleton */}
          <div className="space-y-4">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] animate-pulse">
              <div className="h-4 w-36 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded mb-4" />
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB]/60 dark:border-[#233327]/60" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}