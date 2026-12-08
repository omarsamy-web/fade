import { cn } from "@/lib/cn";
import type { HTMLAttributes } from "react";

const tones = {
  neutral: "bg-border/70 text-foreground",
  accent: "bg-accent/15 text-accent-strong",
  success: "bg-success/15 text-success",
  danger: "bg-danger/15 text-danger",
} as const;

export function Badge({ tone = "neutral", className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return <span {...rest} className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)} />;
}
