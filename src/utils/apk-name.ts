const ABIS = new Set(['arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86']);

export function selectApkName(
  app: string, version: string, names: readonly string[], supportedAbis: readonly string[] = [],
): string | null {
  const base = `${app.toLowerCase()}-${version.replace(/^v/, '')}`;
  for (const abi of supportedAbis) {
    const name = `${base}-${abi}.apk`;
    if (ABIS.has(abi) && names.includes(name)) return name;
  }
  return [base + '.apk', `${app}.apk`].find((name) => names.includes(name)) ?? null;
}
