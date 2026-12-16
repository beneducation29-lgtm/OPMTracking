import { useEffect } from 'react';
import { Localized } from '../utils/i18n';
import {
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  Clock,
  Diamond,
  ExternalLink,
  X,
} from 'lucide-react';
import type { CheckpointAlert, TimelineTask } from '../utils/timeline';
import { formatShortDateVi, STATUS_LABELS_VI } from '../utils/timeline';

interface CheckpointAlertModalProps {
  open: boolean;
  projectName: string;
  referenceDateIso: string;
  alerts: CheckpointAlert[];
  allTasks: TimelineTask[];
  alertWindowDays: number;
  hasWorkspaceToken: boolean;
  onClose: () => void;
  onToggleCheckpointChecked: (taskId: string) => void;
  onCheckAllUrgent: () => void;
  onSelectTask: (task: TimelineTask) => void;
  onSyncCalendar: (task: TimelineTask) => void;
  onJumpToCalendar: () => void;
  onEnableNotifications: () => void;
  notificationsEnabled: boolean;
}

export function CheckpointAlertModal({
  open,
  projectName,
  referenceDateIso,
  alerts,
  allTasks,
  alertWindowDays,
  hasWorkspaceToken,
  onClose,
  onToggleCheckpointChecked,
  onCheckAllUrgent,
  onSelectTask,
  onSyncCalendar,
  onJumpToCalendar,
  onEnableNotifications,
  notificationsEnabled,
}: CheckpointAlertModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const urgencyRank = { overdue: 0, critical: 1, warning: 2, upcoming: 3 } as const;
  const urgentAlerts = [...alerts.filter((a) => a.needsCheck)].sort(
    (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] ||
      (b.riskScore || 0) - (a.riskScore || 0) ||
      a.daysUntilCp - b.daysUntilCp
  );
  const overdueCount = urgentAlerts.filter((a) => a.urgency === 'overdue').length;
  const dueTodayCount = urgentAlerts.filter((a) => a.daysUntilCp === 0 && a.urgency !== 'overdue').length;
  const criticalCount = urgentAlerts.filter((a) => a.urgency === 'critical').length;
  const upcomingCount = urgentAlerts.filter((a) => a.daysUntilCp > 0 && a.urgency !== 'overdue').length;
  const checkedCpCount = allTasks.filter(
    (t) => !t.isPhase && (t.isCheckpoint || Boolean(t.checkpointDate)) && t.checkpointChecked
  ).length;

  const hasCritical = overdueCount > 0 || dueTodayCount > 0 || criticalCount > 0;

  return (
    <Localized>
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm sm:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cp-alert-modal-title"
      data-testid="cp-fullscreen-alert"
    >
      <div
        className={`flex-1 w-full h-full bg-white dark:bg-slate-950 border sm:rounded-xl shadow-2xl overflow-hidden flex flex-col ${
          hasCritical
            ? 'border-red-300 dark:border-red-900/70'
            : 'border-amber-300 dark:border-amber-900/60'
        }`}
      >
        {/* Full-Screen Urgent Banner Header */}
        <div
          className={`px-5 sm:px-8 py-4 sm:py-5 border-b flex items-center justify-between gap-4 shrink-0 ${
            hasCritical
              ? 'bg-red-50/90 dark:bg-red-950/50 border-red-200 dark:border-red-900/60'
              : 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                hasCritical
                  ? 'bg-red-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {hasCritical ? (
                <AlertOctagon className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  OPM Tracking
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{projectName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">Hôm nay: {referenceDateIso}</span>
              </div>
              <h2
                id="cp-alert-modal-title"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 mt-0.5 text-balance"
              >
                {urgentAlerts.length > 0
                  ? `Smart Checkpoint: ${urgentAlerts.length} hạng mục cần chú ý`
                  : 'Không có cảnh báo tiến độ hoặc Checkpoint'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                {urgentAlerts.length > 0
                  ? `Kết hợp hạn Checkpoint, ngày kết thúc kế hoạch và độ lệch tiến độ thực tế so với kế hoạch. Đây là cảnh báo theo quy tắc, không phải dự báo AI.`
                  : `Không phát hiện hạng mục có Checkpoint hoặc tiến độ cần cảnh báo.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cảnh báo CP toàn màn hình"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md shrink-0 whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Đóng cảnh báo</span>
          </button>
        </div>

        {/* Real-Time Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 shrink-0">
          <div className="px-5 sm:px-8 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Hạng mục quá hạn</p>
            <p className="text-2xl font-bold font-mono-tabular text-red-600 dark:text-red-400 mt-0.5">
              {overdueCount}
            </p>
          </div>
          <div className="px-5 sm:px-8 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Đến hạn hôm nay</p>
            <p className="text-2xl font-bold font-mono-tabular text-amber-600 dark:text-amber-400 mt-0.5">
              {dueTodayCount}
            </p>
          </div>
          <div className="px-5 sm:px-8 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sắp tới (≤ {alertWindowDays} ngày)
            </p>
            <p className="text-2xl font-bold font-mono-tabular text-blue-600 dark:text-blue-400 mt-0.5">
              {upcomingCount}
            </p>
          </div>
          <div className="px-5 sm:px-8 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">CP đã xác nhận check</p>
            <p className="text-2xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400 mt-0.5">
              {checkedCpCount}
            </p>
          </div>
        </div>

        {/* Scrollable Full-Width Checklist */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-3 bg-white dark:bg-slate-950">
          {urgentAlerts.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center space-y-3 max-w-md mx-auto">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tất cả Checkpoint trong ngưỡng {alertWindowDays} ngày đã được kiểm tra
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Bạn có thể mở Lịch CP để xem toàn bộ lịch trình tháng và đồng bộ với Google Calendar.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {urgentAlerts.map((alert) => {
                const t = alert.task;
                const cpDate = t.checkpointDate || t.plannedFinish;
                const isOverdue = alert.daysUntilCp < 0;
                const isToday = alert.daysUntilCp === 0;
                const isScheduleOverdue = alert.urgency === 'critical' && alert.daysUntilCp > 0 && (alert.riskReason || '').includes('Đã quá hạn hoàn thành kế hoạch');
                const isCritical = isOverdue || isToday || alert.urgency === 'critical';
                const latestAction = t.actionHistory?.[0] || '';
                const priority = t.priority || 'P2';
                const statusLabel = STATUS_LABELS_VI[t.agileStatus] || t.agileStatus;
                const actionHint = priority === 'P0'
                  ? 'P0 · Escalate ngay: chỉ định người chịu trách nhiệm, mở blocker review và chốt phương án phục hồi trong ngày.'
                  : priority === 'P1' && alert.urgency === 'critical'
                    ? 'P1 · Ưu tiên cao: xác nhận owner, kiểm tra phụ thuộc và tổ chức pre-check trước hạn.'
                    : alert.daysUntilCp < 0 || isScheduleOverdue
                      ? 'Quá hạn: mở escalation ngay, chốt owner và kế hoạch phục hồi trong ngày.'
                      : alert.daysUntilCp <= 1
                    ? 'T-1 / T-0: tổ chức CP war-room, xác nhận evidence và người phê duyệt.'
                    : alert.daysUntilCp <= 3
                      ? 'T-3: pre-review hồ sơ, kiểm tra blocker và xác nhận tiêu chí pass/fail.'
                      : alert.daysUntilCp <= 7
                        ? 'T-7: rà soát phụ thuộc, nguồn lực và tiến độ deliverable với owner.'
                        : alert.daysUntilCp <= 14 ? 'T-14: xác nhận scope, owner, đầu ra cần nộp và lịch pre-check.' : 'T-30: khóa scope, owner, deliverable và kế hoạch chuẩn bị.';

                return (
                  <div
                    key={t.id}
                    className={`p-4 sm:p-5 rounded-lg border flex flex-col justify-between gap-4 transition-colors ${
                      isCritical
                        ? 'bg-red-50/60 dark:bg-red-950/25 border-red-200 dark:border-red-900/70'
                        : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              isOverdue || isToday
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {isOverdue
                              ? `Quá hạn ${Math.abs(alert.daysUntilCp)} ngày`
                              : isToday
                                ? 'Đến hạn hôm nay'
                                : `Còn ${alert.daysUntilCp} ngày`}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                            Hạn CP: {formatShortDateVi(cpDate)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="text-slate-600 dark:text-slate-400">{statusLabel}</span>
                          <span className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${
                            priority === 'P0' ? 'bg-red-600 text-white' :
                            priority === 'P1' ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' :
                            priority === 'P2' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' :
                            'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}>{priority}</span>
                        </div>

                        <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-slate-100">
                          {t.progress}%
                        </span>
                      </div>

                      <div className="flex items-start gap-2">
                        <Diamond className="w-4 h-4 mt-0.5 text-amber-600 dark:text-amber-400 fill-amber-100 dark:fill-amber-900/40 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectTask(t);
                            }}
                            className="text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left flex items-center gap-1.5"
                          >
                            <span className="truncate">
                              {t.taskCode ? `${t.taskCode} · ` : ''}
                              {t.title}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                            <span>WBS {t.wbs}</span>
                            {t.department && <span>Bộ phận: {t.department}</span>}
                            <span>Phụ trách: {t.assignee || 'Chưa giao'}</span>
                            <span>
                              Calendar:{' '}
                              {t.googleCalendarEventId ? (
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  Đã gắn nhắc lịch
                                </span>
                              ) : (
                                <span className="text-slate-500 dark:text-slate-400">
                                  Chưa đồng bộ
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {alert.riskReason && (
                        <div className="rounded-md border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                          <span className="font-semibold">Lý do cảnh báo: </span>{alert.riskReason}
                          {typeof alert.riskScore === 'number' && <span className="ml-2 font-semibold">Risk score {alert.riskScore}/100</span>}
                        </div>
                      )}
                      <div className="rounded-md border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-200">
                        <span className="font-semibold">Gợi ý hành động: </span>{actionHint}
                      </div>
                      {(t.cpLabel || latestAction) && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-1 text-xs">
                          {t.cpLabel && (
                            <p className="font-medium text-amber-800 dark:text-amber-300">
                              Mốc kiểm soát: {t.cpLabel}
                            </p>
                          )}
                          {latestAction && (
                            <p className="text-blue-700 dark:text-blue-400 font-medium">
                              Action mới nhất: {latestAction}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                      <div className="flex flex-wrap items-center gap-2">
                        {(t.isCheckpoint || Boolean(t.checkpointDate)) && !t.checkpointChecked && (
                          <button
                            type="button"
                            onClick={() => onToggleCheckpointChecked(t.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-md hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đánh dấu đã check CP
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectTask(t);
                          }}
                          className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Cập nhật chi tiết
                        </button>
                      </div>

                      {hasWorkspaceToken && !t.googleCalendarEventId && (
                        <button
                          type="button"
                          onClick={() => onSyncCalendar(t)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-md hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          Gắn Google Calendar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-8 py-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onEnableNotifications}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap"
            >
              <AlertTriangle className="w-4 h-4" />
              {notificationsEnabled ? 'Đã bật thông báo trên màn hình' : 'Bật thông báo CP trên màn hình'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onJumpToCalendar();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              Mở Lịch CP &amp; Google Calendar
            </button>

            {urgentAlerts.length > 1 && (
              <button
                type="button"
                onClick={onCheckAllUrgent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                Xác nhận đã check tất cả ({urgentAlerts.length})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap"
          >
            Tạm ẩn cảnh báo
          </button>
        </div>
      </div>
    </div>
    </Localized>
  );
}
