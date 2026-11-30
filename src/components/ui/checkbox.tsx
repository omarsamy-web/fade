import { cn } from "@/lib/cn";
import type { InputHTMLAttributes, ReactNode } from "react";

/** Checkbox with an inline label; the whole row is the tap target. */
export function Checkbox({ label, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode }) {
  return (
    <label className={cn("inline-flex min-h-8 cursor-pointer items-center gap-2 font-normal", className)}>
      <input {...rest} type="checkbox" className="size-5 shrink-0 accent-[var(--accent)]" />
      <span>{label}</span>
    </label>
  );
}
