/** Shared form-control look so Input, Select, Textarea and raw native controls stay identical. */
export const controlBase =
  "w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground transition placeholder:text-muted focus:border-accent disabled:opacity-60";
export const controlHeight = "h-11";
const chevron = "select-chevron appearance-none pe-9";
export const controlClass = `${controlBase} ${controlHeight}`;
export const selectClass = `${controlClass} ${chevron}`;
export const textareaClass = `${controlBase} py-2.5`;
