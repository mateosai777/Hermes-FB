/**
 * Version reporting for the client.
 *
 * AUTHORITY: `src/version.ts` (generated from `version.json` on every release).
 * It is checked first and wins over every network/storage source, so a stale
 * localStorage entry can never block or fake an update.
 *
 * Resolution order:
 *   1. `src/version.ts` build constants – compiled into this exact bundle/APK
 *   2. `/api/app-update/status`         – running Express server (web / PWA)
 *   3. `AndroidNativeApp.getVersionName()` – compiled APK wrapper
 *   4. `/ota-manifest.json`             – manifest bundled with the current build
 *   5. localStorage                     – OTA baseline (files only, never displayed)
 */

import { APP_BUILD, APP_BUILT_AT, APP_COMMIT, APP_VERSION } from '../version';

export const FALLBACK_APP_VERSION = APP_VERSION;
export const FALLBACK_APP_BUILD = APP_BUILD;

export const DEFAULT_GITHUB_REPO = 'mateosai777/SpeakFlow';
export const DEFAULT_GITHUB_BRANCH = 'main';

/**
 * Repositories used by older builds (<= 3.21.x). They must be kept in sync
 * until every installed client has migrated, otherwise OTA keeps reinstalling
 * the old release.
 */
export const LEGACY_GITHUB_REPOS = ['mateosai777/Fluent-Buddy', 'mateosai777/Hermes-FB'];

/** Normalizes a configured repo and migrates legacy names to the current one. */
export function migrateLegacyRepo(repo: string | undefined | null): string {
  const clean = String(repo || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!clean) return DEFAULT_GITHUB_REPO;
  const isLegacy = LEGACY_GITHUB_REPOS.some(
    legacy => legacy.toLowerCase() === clean.toLowerCase()
  );
  return isLegacy ? DEFAULT_GITHUB_REPO : clean;
}

export const INSTALLED_VERSION_KEY = 'fluent_buddy_installed_version_v1';
export const INSTALLED_FILES_KEY = 'fluent_buddy_installed_files_v1';
export const LAST_CHECK_KEY = 'fluent_buddy_last_check_v1';
/** @deprecated legacy snapshot, read once for migration */
export const LEGACY_SNAPSHOT_KEY = 'fluent_buddy_ota_files_snapshot_v1';
/** @deprecated legacy commit key, read once for migration */
export const LEGACY_COMMIT_KEY = 'fluent_buddy_ota_commit_v1';

export type AppVersionSource = 'build' | 'server' | 'apk' | 'manifest' | 'installed' | 'fallback';

export interface InstalledBuildInfo {
  version: string;
  build: number;
  commit?: string;
  builtAt?: string;
  files?: Record<string, string>;
}

export interface AppVersionInfo {
  version: string;
  build: number;
  commit?: string;
  builtAt?: string;
  source: AppVersionSource;
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getInstalledBuildInfo(): InstalledBuildInfo | null {
  if (typeof localStorage === 'undefined') return null;
  const stored = safeParse<Partial<InstalledBuildInfo>>(
    localStorage.getItem(INSTALLED_VERSION_KEY),
    {}
  );
  const version = String(stored.version || '').trim();
  if (!version) return null;
  const build = Number(stored.build);
  return {
    version,
    build: Number.isFinite(build) && build > 0 ? build : FALLBACK_APP_BUILD,
    commit: stored.commit ? String(stored.commit) : undefined,
    builtAt: stored.builtAt ? String(stored.builtAt) : undefined,
    files: stored.files,
  };
}

export function saveInstalledBuildInfo(info: InstalledBuildInfo): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const { files, ...meta } = info;
    localStorage.setItem(INSTALLED_VERSION_KEY, JSON.stringify(meta));
    if (files) {
      localStorage.setItem(INSTALLED_FILES_KEY, JSON.stringify(files));
    }
    localStorage.setItem(LAST_CHECK_KEY, new Date().toISOString());
  } catch {
    // storage full / private mode — ignore
  }
}

export function getInstalledFilesMap(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {};
  const direct = safeParse<Record<string, string>>(localStorage.getItem(INSTALLED_FILES_KEY), {});
  if (Object.keys(direct).length > 0) return direct;
  // one-time migration from the legacy snapshot key
  return safeParse<Record<string, string>>(localStorage.getItem(LEGACY_SNAPSHOT_KEY), {});
}

export function formatAppVersion(info: Pick<AppVersionInfo, 'version' | 'build'>): string {
  return `v${info.version} · build ${info.build}`;
}

async function fetchWithTimeout(url: string, ms = 3000): Promise<Response | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

export async function detectAppVersion(): Promise<AppVersionInfo> {
  // 0. Build-time authority (src/version.ts) — never overridden by caches.
  return {
    version: APP_VERSION,
    build: APP_BUILD,
    commit: APP_COMMIT || undefined,
    builtAt: APP_BUILT_AT || undefined,
    source: 'build',
  };
}

/** Network/diagnostic resolution used only when the build constant is unavailable. */
export async function detectServerVersion(): Promise<AppVersionInfo> {
  const installed = getInstalledBuildInfo();

  // 1. Express backend
  const statusRes = await fetchWithTimeout('/api/app-update/status');
  if (statusRes && statusRes.ok) {
    try {
      const data = await statusRes.json();
      if (data && data.version) {
        return {
          version: String(data.version),
          build: Number(data.buildNumber) || FALLBACK_APP_BUILD,
          commit: data.git?.commitHash ? String(data.git.commitHash) : undefined,
          builtAt: data.builtAt ? String(data.builtAt) : undefined,
          source: 'server',
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Manifest bundled with / served to this build (reflects OTA-applied files)
  const manifestRes = await fetchWithTimeout('/ota-manifest.json');
  if (manifestRes && manifestRes.ok) {
    try {
      const m = await manifestRes.json();
      if (m && m.version) {
        return {
          version: String(m.version),
          build: Number(m.buildNumber) || FALLBACK_APP_BUILD,
          commit: m.commitHash ? String(m.commitHash) : undefined,
          builtAt: m.builtAt ? String(m.builtAt) : undefined,
          source: 'manifest',
        };
      }
    } catch {
      // fall through
    }
  }

  // 3. Android APK wrapper version (does NOT change on OTA, hence checked after the manifest)
  const apkVersion = (window as any)?.AndroidNativeApp?.getVersionName?.();
  if (typeof apkVersion === 'string' && apkVersion.trim()) {
    return {
      version: apkVersion.trim(),
      build: installed?.build ?? FALLBACK_APP_BUILD,
      commit: installed?.commit,
      builtAt: installed?.builtAt,
      source: 'apk',
    };
  }

  // 4. Last update recorded on this device
  if (installed) {
    return {
      version: installed.version,
      build: installed.build,
      commit: installed.commit,
      builtAt: installed.builtAt,
      source: 'installed',
    };
  }

  return {
    version: FALLBACK_APP_VERSION,
    build: FALLBACK_APP_BUILD,
    source: 'fallback',
  };
}
