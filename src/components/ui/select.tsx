import { cn } from "@/lib/cn";
import type { SelectHTMLAttributes } from "react";
import { selectClass } from "./control";

/** Native select with the shared control look. Pass aria-label when there is no visible label. */
export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={cn(selectClass, className)} />;
}
