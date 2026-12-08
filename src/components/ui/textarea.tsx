import { cn } from "@/lib/cn";
import type { TextareaHTMLAttributes } from "react";
import { textareaClass } from "./control";

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cn(textareaClass, className)} />;
}
