/// Egyptian mobile numbers: +20 then 1[0125] and 8 digits. Accepts 01x…, 201x…, +201x… and Arabic-Indic digits.
/// Mirrors `src/lib/phone.ts` on the server. Returns E.164 or null.
String? normalizeEgyptPhone(String input) {
  final ascii = input
      .replaceAllMapped(RegExp('[٠-٩]'), (m) => String.fromCharCode(m[0]!.codeUnitAt(0) - 0x0660 + 48))
      .replaceAll(RegExp(r'[\s\-()]'), '');
  final m = RegExp(r'^(?:\+?20|0)?(1[0125]\d{8})$').firstMatch(ascii);
  return m == null ? null : '+20${m.group(1)}';
}

bool isEgyptPhone(String input) => normalizeEgyptPhone(input) != null;
