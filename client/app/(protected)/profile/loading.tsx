/**
 * /profile loading skeleton — 3-column shimmer matching the full profile builder layout.
 * Renders instantly as a pure server component with dark-mode aware tokens.
 */
export default function ProfileLoading() {
  return (
    <div
      role="status"
      aria-label="Loading profile builder"
      className="flex w-full min-h-dvh bg-[#FAF7F0] dark:bg-[#0E140F] animate-pulse"
    >
      {/* Left rail skeleton — 240px */}
      <div className="hidden md:flex w-[240px] shrink-0 bg-[#F2EBDD]/60 dark:bg-[#131C15] border-r border-[#E4DCCB] dark:border-[#233327] px-6 py-8 flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <div className="h-4 w-20 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-2.5 w-36 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
        </div>

        <div className="p-4 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-md">
          <div className="flex justify-between mb-2">
            <div className="h-2.5 w-20 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
            <div className="h-2.5 w-7 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          </div>
          <div className="h-1 bg-[#E4DCCB] dark:bg-[#233327] rounded-full">
            <div className="h-full w-[55%] bg-[#3E6248]/40 dark:bg-[#4ADE80]/40 rounded-full" />
          </div>
        </div>

        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`flex items-center gap-3 p-3 rounded border ${
              i === 0
                ? "bg-white dark:bg-[#18231B] border-[#E4DCCB] dark:border-[#233327]"
                : "bg-transparent border-transparent"
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full shrink-0 ${
                i === 0
                  ? "bg-[#3E6248]/60 dark:bg-[#4ADE80]/60"
                  : "bg-[#E4DCCB] dark:bg-[#1F2E23]"
              }`}
            />
            <div
              style={{ width: `${60 + i * 8}px` }}
              className="h-3 rounded bg-[#E4DCCB]/80 dark:bg-[#1F2E23]"
            />
          </div>
        ))}
      </div>

      {/* Center content skeleton — flex-1 */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-6 sm:px-10 pt-10 pb-8 border-b border-[#E4DCCB] dark:border-[#233327] flex flex-col gap-2.5">
          <div className="h-2.5 w-32 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-8 w-80 max-w-full rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-3.5 w-[440px] max-w-full rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
        </div>

        <div className="flex-1 px-6 sm:px-10 py-8 flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <div className="h-2.5 w-40 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
            <div className="h-6 w-60 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
            <div className="h-3.5 w-48 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
          </div>

          <div className="flex items-start gap-5">
            <div className="w-[88px] h-[88px] rounded-full bg-[#E4DCCB] dark:bg-[#1F2E23] shrink-0" />
            <div className="flex flex-col gap-2 pt-1">
              <div className="h-8 w-28 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
              <div className="h-3 w-44 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
            </div>
          </div>

          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <div className="h-2.5 w-20 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
              <div className="h-10 rounded border border-[#E4DCCB] dark:border-[#233327] bg-white dark:bg-[#18231B]" />
            </div>
          ))}
        </div>

        <div className="px-6 sm:px-10 py-5 border-t border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0] dark:bg-[#0E140F] flex items-center justify-between">
          <div className="h-9 w-20 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="flex gap-3">
            <div className="h-9 w-36 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
            <div className="h-9 w-24 rounded bg-[#3E6248]/30 dark:bg-[#4ADE80]/25" />
          </div>
        </div>
      </div>

      {/* Right preview skeleton — 340px */}
      <div className="hidden xl:flex w-[340px] shrink-0 bg-[#F2EBDD]/60 dark:bg-[#131C15] border-l border-[#E4DCCB] dark:border-[#233327] px-6 py-7 flex-col gap-5">
        <div className="flex flex-col gap-1 pb-4 border-b border-[#E4DCCB] dark:border-[#233327]">
          <div className="h-2.5 w-16 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-3 w-28 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
        </div>

        <div className="bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-md p-5 flex flex-col items-center gap-2.5">
          <div className="w-16 h-16 rounded-full bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-4 w-24 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
          <div className="h-3 w-36 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
          <div className="h-3 w-28 rounded bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
        </div>

        {[100, 80, 120].map((w, i) => (
          <div
            key={i}
            className="bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-md p-4 flex flex-col gap-2"
          >
            <div
              style={{ width: `${w}px` }}
              className="h-2.5 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]"
            />
            <div className="h-9 rounded bg-[#E4DCCB]/70 dark:bg-[#131C15]" />
          </div>
        ))}
      </div>
    </div>
  );
}
