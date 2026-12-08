import { LogoMark } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8" role="status" aria-busy="true">
      <LogoMark className="mx-auto h-12 w-12 animate-pulse" />
      <Skeleton className="h-9 w-1/3" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
      </div>
    </div>
  );
}
