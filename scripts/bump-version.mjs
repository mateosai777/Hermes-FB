/**
 * Bumps the application version and keeps every version-bearing file in sync.
 *
 * Usage:
 *   node scripts/bump-version.mjs patch   # 3.21.0 -> 3.21.1
 *   node scripts/bump-version.mjs minor   # 3.21.0 -> 3.22.0
 *   node scripts/bump-version.mjs major   # 3.21.0 -> 4.0.0
 *   node scripts/bump-version.mjs sync    # only propagate version.json to other files
 */
import fs from 'fs';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = (process.argv[2] || 'patch').toLowerCase();

const versionFile = path.join(root, 'version.json');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf-8');
}

function bump(version, kind) {
  const parts = String(version || '0.0.0')
    .split('.')
    .map(n => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  if (kind === 'major') {
    parts[0] += 1;
    parts[1] = 0;
    parts[2] = 0;
  } else if (kind === 'minor') {
    parts[1] += 1;
    parts[2] = 0;
  } else if (kind === 'patch') {
    parts[2] += 1;
  }
  return parts.join('.');
}

const current = readJson(versionFile, { version: '3.21.0', build: 321 });
const nextVersion = mode === 'sync' ? String(current.version) : bump(current.version, mode);
const nextBuild = mode === 'sync' ? Number(current.build) || 321 : (Number(current.build) || 321) + 1;

const release = {
  version: nextVersion,
  build: nextBuild,
  releasedAt: new Date().toISOString(),
};
writeJson(versionFile, release);

// package.json + package-lock.json
const pkgFile = path.join(root, 'package.json');
const pkg = readJson(pkgFile, null);
if (pkg) {
  pkg.version = nextVersion;
  writeJson(pkgFile, pkg);
}
const lockFile = path.join(root, 'package-lock.json');
const lock = readJson(lockFile, null);
if (lock) {
  lock.version = nextVersion;
  if (lock.packages && lock.packages['']) lock.packages[''].version = nextVersion;
  writeJson(lockFile, lock);
}

// Static OTA manifests
for (const rel of ['public/ota-manifest.json', 'ota-manifest.json']) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const manifest = readJson(file, null);
  if (!manifest) continue;
  manifest.version = nextVersion;
  manifest.buildNumber = nextBuild;
  manifest.builtAt = release.releasedAt;
  writeJson(file, manifest);
}

// Bubblewrap TWA manifests
for (const rel of ['twa-manifest.json', 'public/twa-manifest.json']) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const manifest = readJson(file, null);
  if (!manifest) continue;
  manifest.appVersionName = nextVersion;
  manifest.appVersionCode = nextBuild;
  writeJson(file, manifest);
}

// Android manifest shipped with the APK wrapper
const androidManifest = path.join(root, 'android-apk/AndroidManifest.xml');
if (fs.existsSync(androidManifest)) {
  const xml = fs
    .readFileSync(androidManifest, 'utf-8')
    .replace(/android:versionCode="\d+"/, `android:versionCode="${nextBuild}"`)
    .replace(/android:versionName="[^"]*"/, `android:versionName="${nextVersion}"`);
  fs.writeFileSync(androidManifest, xml, 'utf-8');
}

// AUTHORITATIVE client-side version file (imported by src/utils/appVersion.ts)
const commitHash = (() => {
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: root,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
})();
const versionTs = `/**
 * AUTORYTATYWNE ŹRÓDŁO WERSJI APLIKACJI (100%).
 *
 * Wygenerowane przez scripts/bump-version.mjs — nie edytuj ręcznie.
 * Zmień version.json i uruchom \`node scripts/bump-version.mjs patch|minor|major\`.
 */

export const APP_VERSION = '${nextVersion}';
export const APP_BUILD = ${nextBuild};
export const APP_COMMIT = '${commitHash}';
export const APP_BUILT_AT = '${release.releasedAt}';

export const APP_IDENTITY = {
  name: 'SpeakFlow',
  packageId: 'app.fluentbuddy.s22',
  version: APP_VERSION,
  build: APP_BUILD,
  commit: APP_COMMIT,
  builtAt: APP_BUILT_AT,
} as const;

export function formatBuildLabel(): string {
  return \`v\${APP_VERSION} · build \${APP_BUILD}\${APP_COMMIT ? \` · #\${APP_COMMIT}\` : ''}\`;
}
`;
fs.writeFileSync(path.join(root, 'src/version.ts'), versionTs, 'utf-8');

console.log(`SpeakFlow: v${current.version} (build ${current.build}) -> v${nextVersion} (build ${nextBuild})`);
