import 'package:fade_app/core/app_gate.dart';
import 'package:fade_app/core/phone.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('compareVersions compares numerically, not lexically', () {
    expect(compareVersions('1.10.0', '1.9.2'), 1);
    expect(compareVersions('1.0.0', '1.0.0'), 0);
    expect(compareVersions('1.0', '1.0.1'), -1);
    expect(compareVersions('2.0.0+5', '2.0.0'), 0);
    expect(compareVersions('0.9.9', '1.0.0'), -1);
  });

  test('Egyptian phone normalisation matches the server', () {
    expect(normalizeEgyptPhone('01012345678'), '+201012345678');
    expect(normalizeEgyptPhone('+20 101 234 5678'), '+201012345678');
    expect(normalizeEgyptPhone('٠١٠١٢٣٤٥٦٧٨'), '+201012345678');
    expect(normalizeEgyptPhone('0131234567'), isNull);
    expect(isEgyptPhone('12345'), isFalse);
  });
}
