import { AlertTriangle, X } from 'lucide-react';
import { Localized } from '../utils/i18n';

export interface ConfirmActionConfig {
  title: string;
  description: string;
  targetLabel?: string;
  confirmText?: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface ConfirmActionModalProps {
  config: ConfirmActionConfig | null;
  busy: boolean;
  onCancel: () => void;
  onProceed: () => void;
}

export function ConfirmActionModal({
  config,
  busy,
  onCancel,
  onProceed,
}: ConfirmActionModalProps) {
  if (!config) return null;

  return (
    <Localized>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h2 id="confirm-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {config.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{config.description}</p>
          {config.targetLabel && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-200 font-mono-tabular break-all">
              {config.targetLabel}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onProceed}
            disabled={busy}
            className={`px-4 py-2 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap shrink-0 ${
              config.isDestructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-600 hover:bg-blue-700'
            } disabled:opacity-60`}
          >
            {busy ? 'Đang xử lý...' : config.confirmText || 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
    </Localized>
  );
}
