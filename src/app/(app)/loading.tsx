import { PageSkeleton } from "@/components/ui/page-skeleton";

export default function AppLoading() {
  return (
    <div className="loading-glass-panel">
      <PageSkeleton />
    </div>
  );
}
