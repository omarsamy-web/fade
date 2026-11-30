/** Shared form-control look so Input, Select, Textarea and raw native controls stay identical. */
export const controlBase =
  "w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground transition placeholder:text-muted focus:border-accent disabled:opacity-60";
export const controlHeight = "h-11";
const chevron =
  "appearance-none pe-9 bg-no-repeat bg-[length:1rem] bg-[position:right_0.75rem_center] rtl:bg-[position:left_0.75rem_center] bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%236b6b73'%3E%3Cpath d='M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z'/%3E%3C/svg%3E\")]";
export const controlClass = `${controlBase} ${controlHeight}`;
export const selectClass = `${controlClass} ${chevron}`;
export const textareaClass = `${controlBase} py-2.5`;
