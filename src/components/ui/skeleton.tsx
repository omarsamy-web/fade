import { cn } from "@/lib/cn";
import type { HTMLAttributes } from "react";

export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden {...rest} className={cn("animate-pulse rounded-xl bg-border/70", className)} />;
}
