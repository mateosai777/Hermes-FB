import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { detectAppVersion, formatAppVersion, type AppVersionInfo } from '../utils/appVersion';

/**
 * Small, unobtrusive app version line rendered under the Settings header.
 * Reads the version from the running backend / APK / bundled manifest.
 */
export const AppVersionBadge: React.FC<{ label?: string }> = ({ label }) => {
  const [info, setInfo] = useState<AppVersionInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    detectAppVersion().then(next => {
      if (!cancelled) setInfo(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const versionText = info
    ? `${formatAppVersion(info)}${info.builtAt ? ` · ${formatDate(info.builtAt)}` : ''}${
        info.commit ? ` · #${info.commit}` : ''
      }`
    : '…';

  return (
    <p className="pt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
      <Info className="w-3 h-3 shrink-0" />
      <span title="Fluent Buddy – AI English Speaking Coach">
        {label ? `${label}: ` : ''}v{versionText.replace(/^v/, '')}
      </span>
    </p>
  );
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
