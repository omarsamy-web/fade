/// Small helpers for the JSON API. Prisma serialises Decimal as a string and DateTime as ISO-8601 UTC.
typedef Json = Map<String, dynamic>;

num? asNum(Object? v) {
  if (v == null) return null;
  if (v is num) return v;
  return num.tryParse(v.toString());
}

double asDouble(Object? v, [double fallback = 0]) => asNum(v)?.toDouble() ?? fallback;
int asInt(Object? v, [int fallback = 0]) => asNum(v)?.toInt() ?? fallback;
String asStr(Object? v, [String fallback = '']) => v == null ? fallback : v.toString();
bool asBool(Object? v) => v == true;
Json asMap(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Json> asList(Object? v) => v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Json>[];
DateTime? asDate(Object? v) => v == null ? null : DateTime.tryParse(v.toString())?.toUtc();

/// Pick the localized variant of a bilingual field pair, e.g. loc(biz, 'name', 'ar') → biz['nameAr'] (falls back to the other language).
String loc(Object? obj, String key, String lang) {
  final m = asMap(obj);
  final primary = m['$key${lang == 'ar' ? 'Ar' : 'En'}'];
  final fallback = m['$key${lang == 'ar' ? 'En' : 'Ar'}'];
  if (primary is String && primary.isNotEmpty) return primary;
  return fallback is String ? fallback : '';
}
