import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Design tokens ported from the web app's globals.css.
class FadeColors {
  static const background = Color(0xFFFAF7F2);
  static const foreground = Color(0xFF1C1C1F);
  static const surface = Colors.white;
  static const muted = Color(0xFF6B6B73);
  static const border = Color(0xFFE8E2D8);
  static const accent = Color(0xFFE8870E);
  static const charcoal = Color(0xFF1C1C1F);
  static const danger = Color(0xFFC0392B);
  static const success = Color(0xFF1E8E5A);

  static const darkBackground = Color(0xFF131315);
  static const darkForeground = Color(0xFFF3EFE8);
  static const darkSurface = Color(0xFF1E1E22);
  static const darkMuted = Color(0xFFA1A1AA);
  static const darkBorder = Color(0xFF2E2E34);
  static const darkAccent = Color(0xFFF0A030);
}

ThemeData buildTheme(Brightness b) {
  final dark = b == Brightness.dark;
  final accent = dark ? FadeColors.darkAccent : FadeColors.accent;
  final scheme = ColorScheme.fromSeed(seedColor: FadeColors.accent, brightness: b).copyWith(
    primary: accent,
    onPrimary: FadeColors.charcoal,
    secondary: FadeColors.charcoal,
    surface: dark ? FadeColors.darkSurface : FadeColors.surface,
    onSurface: dark ? FadeColors.darkForeground : FadeColors.foreground,
    onSurfaceVariant: dark ? FadeColors.darkMuted : FadeColors.muted,
    outline: dark ? FadeColors.darkBorder : FadeColors.border,
    outlineVariant: dark ? FadeColors.darkBorder : FadeColors.border,
    error: FadeColors.danger,
  );
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: b);
  final radius = BorderRadius.circular(14);
  return base.copyWith(
    scaffoldBackgroundColor: dark ? FadeColors.darkBackground : FadeColors.background,
    textTheme: GoogleFonts.cairoTextTheme(base.textTheme),
    appBarTheme: AppBarTheme(
      backgroundColor: FadeColors.charcoal,
      foregroundColor: Colors.white,
      centerTitle: false,
      titleTextStyle: GoogleFonts.cairo(fontSize: 20, fontWeight: FontWeight.w800, color: Colors.white),
    ),
    cardTheme: CardThemeData(
      color: scheme.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: scheme.outline)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surface,
      border: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.outline)),
      enabledBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.outline)),
      focusedBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: accent, width: 2)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: accent,
        foregroundColor: FadeColors.charcoal,
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: radius),
        textStyle: const TextStyle(fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(minimumSize: const Size(48, 44), shape: RoundedRectangleBorder(borderRadius: radius), side: BorderSide(color: scheme.outline)),
    ),
    chipTheme: base.chipTheme.copyWith(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999))),
    navigationBarTheme: NavigationBarThemeData(indicatorColor: accent.withValues(alpha: 0.25)),
    dividerTheme: DividerThemeData(color: scheme.outline, space: 1),
  );
}
