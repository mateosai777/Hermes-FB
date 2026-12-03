import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, DownloadCloud, GitBranch, RefreshCw, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { isStandaloneAndroidApk } from '../utils/androidBridge';
import { isNewerVersion } from '../utils/versionCompare';
import {
  applyOtaUpdate,
  fetchRemoteManifest,
  getRepoConfig,
  readInstalledBuild,
  restartApplication,
  SKIPPED_VERSION_KEY,
} from '../services/otaClient';

type Phase = 'hidden' | 'available' | 'updating' | 'done' | 'error';

interface VersionSnapshot {
  version: string;
  build: number;
}

interface RemoteSnapshot {
  version: string;
  build?: number;
  pendingFiles: number;
  repo: string;
  branch: string;
}

/**
 * Launch-time update check (APK / installed PWA).
 * Compares the running bundle version with the newest GitHub release and
 * offers a one-tap update showing "vOLD → vNEW".
 */
export const AppUpdatePrompt: React.FC = () => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';

  const [phase, setPhase] = useState<Phase>('hidden');
  const [installed, setInstalled] = useState<VersionSnapshot | null>(null);
  const [remote, setRemote] = useState<RemoteSnapshot | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [updatedCount, setUpdatedCount] = useState(0);

  const checkForUpdate = useCallback(async () => {
    const isInstalledApp =
      isStandaloneAndroidApk() ||
      Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches);
    if (!isInstalledApp) return;

    const config = getRepoConfig();
    const [local, manifest] = await Promise.all([readInstalledBuild(), fetchRemoteManifest(config)]);
    if (!local || !manifest) return;
    if (!isNewerVersion(manifest.version, local.version)) return;

    try {
      if (sessionStorage.getItem(SKIPPED_VERSION_KEY) === manifest.version) return;
    } catch {
      // ignore
    }

    const pendingFiles = (manifest.files || []).filter(
      file => local.files[file.path] !== file.sha256
    ).length;

    setInstalled({ version: local.version, build: local.build });
    setRemote({
      version: manifest.version,
      build: manifest.buildNumber,
      pendingFiles,
      repo: config.repo,
      branch: config.branch,
    });
    setPhase('available');
    setIsOpen(true);
  }, []);

  useEffect(() => {
    const timer = setTimeout(checkForUpdate, 2500);
    return () => clearTimeout(timer);
  }, [checkForUpdate]);

  const dismissForSession = () => {
    try {
      if (remote?.version) sessionStorage.setItem(SKIPPED_VERSION_KEY, remote.version);
    } catch {
      // ignore
    }
    setIsOpen(false);
    setPhase('hidden');
  };

  const handleUpdate = async () => {
    setPhase('updating');
    setErrorText('');
    const result = await applyOtaUpdate();
    if (!result.ok) {
      setErrorText(result.error || (isEn ? 'Update failed.' : 'Aktualizacja nie powiodła się.'));
      setPhase('error');
      return;
    }
    setUpdatedCount(result.changedFiles.length);
    setPhase('done');
    setTimeout(() => {
      void restartApplication();
    }, 1600);
  };

  if (!isOpen || !installed || !remote) return null;

  const versionLine = (
    <div className="flex items-center justify-center gap-2 font-mono">
      <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm">
        v{installed.version}
      </span>
      <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
      <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-sm font-extrabold shadow-sm">
        v{remote.version}
      </span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-500 to-emerald-500 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 shrink-0" />
              <div>
                <h3 className="text-sm font-extrabold leading-tight">
                  {isEn ? 'New version available' : 'Dostępna nowa wersja aplikacji'}
                </h3>
                <p className="text-[11px] text-white/80 mt-0.5">
                  {isEn ? 'Fluent Buddy update is ready to install' : 'Aktualizacja Fluent Buddy jest gotowa do instalacji'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissForSession}
              disabled={phase === 'updating' || phase === 'done'}
              className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              aria-label={isEn ? 'Close' : 'Zamknij'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {versionLine}

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                {isEn ? 'Files to download' : 'Pliki do pobrania'}
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                {remote.pendingFiles}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <GitBranch className="w-3 h-3" />
                {isEn ? 'Source' : 'Źródło'}
              </span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate max-w-[220px]">
                {remote.repo}@{remote.branch}
              </span>
            </div>
          </div>

          {phase === 'error' && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-[11px] text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorText}</span>
            </div>
          )}

          {phase === 'done' && (
            <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-[11px] text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? `Updated to v${remote.version} (${updatedCount} files). Restarting…`
                  : `Zaktualizowano do v${remote.version} (${updatedCount} plików). Restartowanie…`}
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleUpdate}
              disabled={phase === 'updating' || phase === 'done'}
              className="flex-1 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {phase === 'updating' ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <DownloadCloud className="w-4 h-4" />
              )}
              <span>
                {phase === 'updating'
                  ? isEn
                    ? 'Updating…'
                    : 'Aktualizowanie…'
                  : phase === 'error'
                  ? isEn
                    ? 'Retry update'
                    : 'Spróbuj ponownie'
                  : isEn
                  ? 'Update now'
                  : 'Aktualizuj teraz'}
              </span>
            </button>
            <button
              type="button"
              onClick={dismissForSession}
              disabled={phase === 'updating' || phase === 'done'}
              className="px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              {isEn ? 'Later' : 'Później'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
