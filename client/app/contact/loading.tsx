export default function ContactLoading() {
  return (
    <div role="status" aria-label="Loading contact page" className="min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] font-sans pb-24">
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
      <main className="max-w-4xl mx-auto px-6 pt-16 space-y-8">
        <div className="h-6 w-28 bg-[#DCE6D7] dark:bg-[#1A281E] rounded-full animate-pulse" />
        <div className="h-12 w-2/3 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded-2xl animate-pulse" />
        <div className="h-5 w-1/2 bg-[#E4DCCB]/70 dark:bg-[#1F2E23]/70 rounded animate-pulse" />

        {/* Form Skeleton */}
        <div className="p-8 rounded-3xl bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] space-y-6 animate-pulse">
          <div className="space-y-2">
            <div className="h-3 w-20 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
            <div className="h-10 w-full bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-20 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
            <div className="h-10 w-full bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-20 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
            <div className="h-28 w-full bg-[#FAF7F0] dark:bg-[#0E140F] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
          </div>
          <div className="h-10 w-36 rounded-full bg-[#3E6248]/25 dark:bg-[#4ADE80]/25" />
        </div>
      </main>
    </div>
  );
}
