"use client";

import { cn } from "@/lib/cn";
import { useId, type InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export function Input({ label, error, className, id, ...rest }: InputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium">{label}</label>
      <input
        id={inputId}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        {...rest}
        className={cn(
          "h-11 w-full rounded-xl border bg-surface px-4 text-base transition placeholder:text-muted focus:border-accent",
          error ? "border-danger" : "border-border",
          className,
        )}
      />
      {error && <p id={`${inputId}-err`} role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
