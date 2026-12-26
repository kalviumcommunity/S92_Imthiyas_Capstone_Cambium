import { DashboardSkeleton } from "@/components/ui/skeletons/skeleton";

export default function ProtectedDefaultLoading() {
  return (
    <div
      role="status"
      aria-label="Loading workspace..."
      className="flex-1 min-h-0 bg-[#FAF7F0] dark:bg-[#0E140F]"
    >
      <DashboardSkeleton />
    </div>
  );
}
