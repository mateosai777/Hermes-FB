/**
 * OTA client used by the launch-time update prompt (and reusable elsewhere).
 *
 * Responsibilities:
 *  - resolve the GitHub repository configured in the app,
 *  - read the remote OTA manifest (public GitHub raw, else the server),
 *  - detect the build that is actually running on this device,
 *  - apply the update (native APK overlay or server-side file replacement).
 */
import { updateAuthHeaders } from '../utils/updateAuth';
import { isStandaloneAndroidApk } from '../utils/androidBridge';
import {
  DEFAULT_GITHUB_BRANCH,
  DEFAULT_GITHUB_REPO,
  getInstalledBuildInfo,
  getInstalledFilesMap,
  migrateLegacyRepo,
  saveInstalledBuildInfo,
} from '../utils/appVersion';

export const GITHUB_CFG_KEY = 'fluent_buddy_github_update_cfg_v1';
export const SKIPPED_VERSION_KEY = 'fluent_buddy_skipped_update_version_v1';

export interface OtaManifestFile {
  path: string;
  sha256: string;
  size?: number;
}

export interface OtaManifest {
  version: string;
  buildNumber?: number;
  commitHash?: string;
  builtAt?: string;
  githubRepo?: string;
  githubBranch?: string;
  files?: OtaManifestFile[];
}

export interface RepoConfig {
  repo: string;
  branch: string;
}

export interface InstalledBuild {
  version: string;
  build: number;
  commit?: string;
  files: Record<string, string>;
  source: 'manifest' | 'storage' | 'apk';
}

export interface UpdateResult {
  ok: boolean;
  version?: string;
  changedFiles: string[];
  error?: string;
}

export function parseOwnerRepo(input: string): { owner: string; repo: string } | null {
  const clean = String(input || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return { owner: parts[0], repo: parts[1] };
  }
  return null;
}

/** Repository configured by the user in Settings (legacy names are migrated). */
export function getRepoConfig(): RepoConfig {
  try {
    const saved = JSON.parse(localStorage.getItem(GITHUB_CFG_KEY) || '{}');
    const repo = migrateLegacyRepo(saved.repoUrl);
    const branch = String(saved.branch || DEFAULT_GITHUB_BRANCH).trim() || DEFAULT_GITHUB_BRANCH;
    // Persist the migration so older clients stop pointing at the stale repo.
    if (repo !== saved.repoUrl || saved.branch !== branch) {
      try {
        localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify({ repoUrl: repo, branch }));
      } catch {
        // ignore
      }
    }
    return { repo, branch };
  } catch {
    return { repo: DEFAULT_GITHUB_REPO, branch: DEFAULT_GITHUB_BRANCH };
  }
}

export function githubRawBase(config: RepoConfig): string | null {
  const parsed = parseOwnerRepo(config.repo);
  if (!parsed) return null;
  return `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${config.branch || DEFAULT_GITHUB_BRANCH}`;
}

async function fetchJson(url: string, timeoutMs = 8000): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Remote manifest: GitHub raw first (works in the APK), then same-origin server. */
export async function fetchRemoteManifest(config: RepoConfig = getRepoConfig()): Promise<OtaManifest | null> {
  const urls: string[] = [];
  const rawBase = githubRawBase(config);
  if (rawBase) {
    urls.push(`${rawBase}/public/ota-manifest.json?t=${Date.now()}`);
    urls.push(`${rawBase}/ota-manifest.json?t=${Date.now()}`);
  }
  if (!isStandaloneAndroidApk()) {
    urls.push(`/api/ota/manifest?t=${Date.now()}`);
  }
  urls.push('/ota-manifest.json');

  for (const url of urls) {
    const data = await fetchJson(url);
    if (data && typeof data.version === 'string') {
      return data as OtaManifest;
    }
  }
  return null;
}

function manifestFileMap(manifest: OtaManifest | null): Record<string, string> {
  const map: Record<string, string> = {};
  for (const file of manifest?.files || []) {
    if (file?.path && file?.sha256) map[file.path] = file.sha256;
  }
  return map;
}

/**
 * The build that is currently running.
 * Order matters: the served/bundled manifest describes the actual bundle,
 * while `getVersionName()` only describes the APK wrapper (which OTA does not change).
 */
export async function readInstalledBuild(): Promise<InstalledBuild | null> {
  const localManifest = await fetchJson('/ota-manifest.json', 4000);
  if (localManifest && typeof localManifest.version === 'string') {
    return {
      version: localManifest.version,
      build: Number(localManifest.buildNumber) || 0,
      commit: localManifest.commitHash ? String(localManifest.commitHash) : undefined,
      files: manifestFileMap(localManifest as OtaManifest),
      source: 'manifest',
    };
  }

  const stored = getInstalledBuildInfo();
  if (stored) {
    return {
      version: stored.version,
      build: stored.build,
      commit: stored.commit,
      files: getInstalledFilesMap(),
      source: 'storage',
    };
  }

  const apkVersion = (window as any)?.AndroidNativeApp?.getVersionName?.();
  if (typeof apkVersion === 'string' && apkVersion.trim()) {
    return {
      version: apkVersion.trim(),
      build: 0,
      files: getInstalledFilesMap(),
      source: 'apk',
    };
  }

  return null;
}

async function persistInstalledFromManifest(fallbackVersion?: string): Promise<void> {
  const manifest = await fetchJson('/ota-manifest.json', 5000);
  if (manifest && typeof manifest.version === 'string') {
    saveInstalledBuildInfo({
      version: manifest.version || fallbackVersion || '0.0.0',
      build: Number(manifest.buildNumber) || 0,
      commit: manifest.commitHash ? String(manifest.commitHash) : undefined,
      builtAt: manifest.builtAt ? String(manifest.builtAt) : undefined,
      files: manifestFileMap(manifest as OtaManifest),
    });
    return;
  }
  if (fallbackVersion) {
    saveInstalledBuildInfo({ version: fallbackVersion, build: 0, files: getInstalledFilesMap() });
  }
}

/** Applies the update: native APK overlay or server-side file replacement. */
export async function applyOtaUpdate(config: RepoConfig = getRepoConfig()): Promise<UpdateResult> {
  const rawBase = githubRawBase(config);
  const bridge = (window as any)?.AndroidNativeApp;

  if (isStandaloneAndroidApk() && bridge?.performOtaUpdate) {
    if (!rawBase) {
      return { ok: false, changedFiles: [], error: 'Brak repozytorium GitHub w konfiguracji.' };
    }
    try {
      const result = await new Promise<any>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Przekroczono czas aktualizacji OTA (30 s).')),
          30000
        );
        window.__onAndroidOtaComplete = res => {
          clearTimeout(timeout);
          resolve(res);
        };
        bridge.performOtaUpdate(rawBase, true);
      });
      if (!result?.success) {
        return { ok: false, changedFiles: [], error: result?.error || 'Błąd aktualizacji OTA w APK.' };
      }
      await persistInstalledFromManifest(result.version);
      return {
        ok: true,
        version: result.version,
        changedFiles: Array.isArray(result.updatedFiles) ? result.updatedFiles : [],
      };
    } catch (err: any) {
      return { ok: false, changedFiles: [], error: err?.message || 'Błąd aktualizacji OTA w APK.' };
    }
  }

  // Browser / PWA: the server replaces files inside dist/ and returns a fresh manifest
  try {
    const res = await fetch('/api/app-update/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...updateAuthHeaders() },
      body: JSON.stringify({
        repoUrl: config.repo,
        branch: config.branch,
        token: '',
        clientFiles: getInstalledFilesMap(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { ok: false, changedFiles: [], error: data?.error || 'Nie udało się pobrać aktualizacji.' };
    }
    saveInstalledBuildInfo({
      version: data.version || '0.0.0',
      build: Number(data.buildNumber) || 0,
      commit: data.commitHash ? String(data.commitHash) : undefined,
      builtAt: data.manifest?.builtAt ? String(data.manifest.builtAt) : undefined,
      files: manifestFileMap(data.manifest || null),
    });
    return {
      ok: true,
      version: data.version,
      changedFiles: Array.isArray(data.updatedFiles) ? data.updatedFiles : [],
    };
  } catch (err: any) {
    return { ok: false, changedFiles: [], error: err?.message || 'Błąd pobierania aktualizacji.' };
  }
}

/** Restarts the app: native restart in the APK, full reload in the browser. */
export async function restartApplication(): Promise<void> {
  const bridge = (window as any)?.AndroidNativeApp;
  if (isStandaloneAndroidApk() && bridge?.restartApp) {
    bridge.restartApp();
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.update().catch(() => {});
        await reg.unregister().catch(() => {});
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      for (const key of keys) await caches.delete(key).catch(() => {});
    }
  } catch {
    // ignore
  }
  window.location.reload();
}
