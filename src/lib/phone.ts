/**
 * Egyptian mobile numbers: +20 followed by 1[0125] and 8 digits.
 * Accepts 01xxxxxxxxx, 201xxxxxxxxx, +201xxxxxxxxx, and Arabic-Indic digits.
 * Returns E.164 (+20…) or null.
 */
export function normalizeEgyptPhone(input: string): string | null {
  const ascii = input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\-()]/g, "");
  const m = /^(?:\+?20|0)?(1[0125]\d{8})$/.exec(ascii);
  return m ? `+20${m[1]}` : null;
}

export const isEgyptPhone = (input: string) => normalizeEgyptPhone(input) !== null;
