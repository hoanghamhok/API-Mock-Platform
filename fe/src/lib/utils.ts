import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function statusTone(status: number) {
  if (status >= 500) {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (status >= 400) {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-700';
}

export function formatDuration(ms?: number | null) {
  if (ms == null) {
    return '-';
  }
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(2)}s`;
}
