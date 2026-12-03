/** Semantic-ish version comparison for "v3.21.1" / "3.22.0" strings. */
export function parseVersion(raw: string): number[] {
  return String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0]
    .split('+')[0]
    .split('.')
    .map(part => {
      const n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
}

/** Returns 1 when a > b, -1 when a < b, 0 when equal. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const x = left[i] ?? 0;
    const y = right[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export function isNewerVersion(remote?: string | null, installed?: string | null): boolean {
  if (!remote || !installed) return false;
  const cleanRemote = String(remote).trim();
  const cleanInstalled = String(installed).trim();
  if (!cleanRemote || !cleanInstalled) return false;
  return compareVersions(cleanRemote, cleanInstalled) > 0;
}
