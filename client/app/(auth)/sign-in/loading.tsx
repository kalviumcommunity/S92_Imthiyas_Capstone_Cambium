/**
 * Sign-in route skeleton — shown by Next.js during the Suspense boundary
 * while the page chunk + auth state hydrate.
 */
export default function SignInLoading() {
  return (
    <div
      role="status"
      aria-label="Loading sign-in form"
      className="flex flex-col gap-6 font-sans animate-pulse w-full"
    >
      {/* Heading skeleton */}
      <div className="flex flex-col gap-2">
        <div className="h-8 w-3/4 rounded-md bg-[#E4DCCB] dark:bg-[#1F2E23]" />
        <div className="h-4 w-1/2 rounded-md bg-[#E4DCCB]/70 dark:bg-[#18231B]" />
      </div>

      {/* OAuth skeletons × 3 */}
      <div className="flex flex-col gap-2.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-10 rounded-md border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/70 dark:bg-[#18231B]"
          />
        ))}
      </div>

      {/* Divider skeleton */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#233327]" />
        <div className="h-3 w-36 rounded-md bg-[#E4DCCB]/70 dark:bg-[#1F2E23]" />
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#233327]" />
      </div>

      {/* Email + Password skeleton */}
      <div className="flex flex-col gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="h-3.5 w-24 rounded bg-[#E4DCCB] dark:bg-[#1F2E23]" />
            <div className="h-10 rounded-md border border-[#E4DCCB] dark:border-[#233327] bg-[#F2EBDD]/70 dark:bg-[#18231B]" />
          </div>
        ))}

        {/* Submit skeleton */}
        <div className="h-10 rounded-md bg-[#3E6248]/25 dark:bg-[#4ADE80]/20 mt-1" />
      </div>

      {/* Footer skeleton */}
      <div className="h-3.5 w-44 rounded bg-[#E4DCCB]/70 dark:bg-[#1F2E23] mx-auto" />
    </div>
  );
}
