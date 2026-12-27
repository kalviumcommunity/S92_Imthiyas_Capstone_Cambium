export default function AuthLoading() {
  return (
    <div role="status" aria-label="Loading authentication" className="flex flex-col gap-6 animate-pulse w-full">
      <div className="flex flex-col gap-3 mb-2">
        <div className="w-3/4 h-8 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded-lg" />
        <div className="w-1/2 h-4 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
      </div>

      <div className="flex flex-col gap-3">
        <div className="w-full h-11 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
        <div className="w-full h-11 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
      </div>

      <div className="relative flex items-center gap-3 py-2">
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#1F2E23]" />
        <div className="w-32 h-3 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded" />
        <div className="flex-1 h-px bg-[#E4DCCB] dark:bg-[#1F2E23]" />
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="w-24 h-3.5 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
          <div className="w-full h-11 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
        </div>

        <div className="flex flex-col gap-2">
          <div className="w-24 h-3.5 bg-[#E4DCCB] dark:bg-[#1F2E23] rounded" />
          <div className="w-full h-11 bg-white dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] rounded-xl" />
        </div>

        <div className="w-full h-11 bg-[#3E6248]/30 dark:bg-[#4ADE80]/30 rounded-full mt-2" />
      </div>

      <div className="w-48 h-3.5 bg-[#E4DCCB]/60 dark:bg-[#1F2E23]/60 rounded mx-auto mt-2" />
    </div>
  );
}
