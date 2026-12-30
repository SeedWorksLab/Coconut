import { selectApkName } from '../../src/utils/apk-name';

test('prefers device ABI order, never asset order', () => {
  const names = ['coconut-1.0.0-x86_64.apk', 'coconut-1.0.0.apk',
    'coconut-1.0.0-armeabi-v7a.apk', 'coconut-1.0.0-arm64-v8a.apk'];
  expect(selectApkName('Coconut', 'v1.0.0', names, ['arm64-v8a', 'armeabi-v7a']))
    .toBe('coconut-1.0.0-arm64-v8a.apk');
  expect(selectApkName('Coconut', '1.0.0', names, ['x86_64'])).toBe(names[0]);
  expect(selectApkName('Coconut', '1.0.0', names.slice(0, 3), ['arm64-v8a', 'armeabi-v7a']))
    .toBe('coconut-1.0.0-armeabi-v7a.apk');
  expect(selectApkName('Coconut', '1.0.0', names, ['unknown'])).toBe('coconut-1.0.0.apk');
});

test('falls back to universal or historical APKs, never debug or incompatible builds', () => {
  expect(selectApkName('Coconut', '1.0.0', ['coconut-1.0.0.apk'])).toBe('coconut-1.0.0.apk');
  expect(selectApkName('Coconut', '1.0.0', ['Coconut.apk'])).toBe('Coconut.apk');
  expect(selectApkName('Coconut', '1.0.0',
    ['coconut-1.0.0-debug.apk', 'coconut-1.0.0-x86.apk'], ['arm64-v8a'])).toBeNull();
});
