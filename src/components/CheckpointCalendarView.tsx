import { useEffect, useMemo, useState } from 'react';
import { Localized } from '../utils/i18n';
import type { User } from 'firebase/auth';
import {
  BellPlus,
  Calendar as CalendarIcon,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Diamond,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogIn,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { CheckpointAlert, TimelineTask } from '../utils/timeline';
import { diffDays, formatIsoDate, formatShortDateVi, parseIsoDate } from '../utils/timeline';
import type { GoogleCalendarEventItem } from '../services/workspaceApi';

interface CheckpointCalendarViewProps {
  tasks: TimelineTask[];
  cpAlerts: CheckpointAlert[];
  referenceDateIso: string;
  alertWindowDays: number;
  user: User | null;
  accessToken: string | null;
  calendarId: string;
  calendarEvents: GoogleCalendarEventItem[];
  loadingCalendar: boolean;
  calendarError: string | null;
  calendarLastSyncedAt: string;
  onAlertWindowChange: (days: number) => void;
  onCalendarIdChange: (calendarId: string) => void;
  onGoogleLogin: () => void;
  onRefreshCalendar: (startIso: string, endIso: string) => void;
  onSelectTask: (task: TimelineTask) => void;
  onToggleCheckpointChecked: (taskId: string) => void;
  onCreateCalendarReminder: (task: TimelineTask) => void;
  onUpdateCalendarReminder: (task: TimelineTask) => void;
  onDeleteCalendarReminder: (task: TimelineTask) => void;
  onSyncAllCheckpointsToCalendar: () => void;
  onImportCalendarEvents: (events: GoogleCalendarEventItem[]) => void;
  onJumpToGantt: () => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function CheckpointCalendarView({
  tasks,
  cpAlerts,
  referenceDateIso,
  alertWindowDays,
  user,
  accessToken,
  calendarId,
  calendarEvents,
  loadingCalendar,
  calendarError,
  calendarLastSyncedAt,
  onAlertWindowChange,
  onCalendarIdChange,
  onGoogleLogin,
  onRefreshCalendar,
  onSelectTask,
  onToggleCheckpointChecked,
  onCreateCalendarReminder,
  onUpdateCalendarReminder,
  onDeleteCalendarReminder,
  onSyncAllCheckpointsToCalendar,
  onImportCalendarEvents,
  onJumpToGantt,
}: CheckpointCalendarViewProps) {
  const refDate = parseIsoDate(referenceDateIso);
  const [year, setYear] = useState(refDate.getUTCFullYear());
  const [month, setMonth] = useState(refDate.getUTCMonth()); // 0-indexed
  const [calendarIdDraft, setCalendarIdDraft] = useState(calendarId);
  const [queueFilter, setQueueFilter] = useState<'alerts' | 'all'>('alerts');

  const monthStartIso = formatIsoDate(new Date(Date.UTC(year, month, 1)));
  const monthEndDate = new Date(Date.UTC(year, month + 1, 0));
  const monthEndIso = formatIsoDate(monthEndDate);

  useEffect(() => {
    setCalendarIdDraft(calendarId);
  }, [calendarId]);

  useEffect(() => {
    if (accessToken) {
      onRefreshCalendar(monthStartIso, monthEndIso);
    }
  }, [accessToken, monthStartIso, monthEndIso, calendarId]);

  const calendarCells = useMemo(() => {
    const firstDow = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday = 0
    const daysInMonth = monthEndDate.getUTCDate();
    const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];

    for (let i = 0; i < firstDow; i++) {
      const d = new Date(Date.UTC(year, month, 1 - (firstDow - i)));
      cells.push({ iso: formatIsoDate(d), dayNum: d.getUTCDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(year, month, d));
      cells.push({ iso: formatIsoDate(dt), dayNum: d, inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const last = parseIsoDate(cells[cells.length - 1].iso);
      last.setUTCDate(last.getUTCDate() + 1);
      cells.push({ iso: formatIsoDate(last), dayNum: last.getUTCDate(), inMonth: false });
    }
    return cells;
  }, [year, month]);

  const allCheckpoints = useMemo(
    () =>
      tasks
        .filter((t) => !t.isPhase && (t.isCheckpoint || Boolean(t.checkpointDate)))
        .sort((a, b) =>
          (a.checkpointDate || a.plannedFinish).localeCompare(b.checkpointDate || b.plannedFinish)
        ),
    [tasks]
  );

  const unsyncedCheckpoints = useMemo(
    () => allCheckpoints.filter((t) => !t.googleCalendarEventId),
    [allCheckpoints]
  );

  const linkedEventIds = useMemo(
    () => new Set(tasks.map((t) => t.googleCalendarEventId).filter(Boolean)),
    [tasks]
  );

  const unlinkedCalendarEvents = useMemo(
    () => calendarEvents.filter((ev) => ev.id && !linkedEventIds.has(ev.id)),
    [calendarEvents, linkedEventIds]
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TimelineTask[]>();
    for (const t of tasks) {
      if (t.isPhase) continue;
      const key = t.checkpointDate || t.plannedFinish;
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [tasks]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, GoogleCalendarEventItem[]>();
    for (const ev of calendarEvents) {
      const list = map.get(ev.start) ?? [];
      list.push(ev);
      map.set(ev.start, list);
    }
    return map;
  }, [calendarEvents]);

  const handlePrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const displayedQueueItems: CheckpointAlert[] = useMemo(() => {
    if (queueFilter === 'alerts') return cpAlerts;
    return allCheckpoints.map((task) => {
      const cpDate = task.checkpointDate || task.plannedFinish;
      const daysUntilCp = diffDays(referenceDateIso, cpDate);
      const urgency: CheckpointAlert['urgency'] =
        daysUntilCp < 0
          ? 'overdue'
          : daysUntilCp <= 2
            ? 'critical'
            : daysUntilCp <= alertWindowDays
              ? 'warning'
              : 'upcoming';
      return {
        task,
        daysUntilCp,
        urgency,
        needsCheck: !task.checkpointChecked,
      };
    });
  }, [queueFilter, cpAlerts, allCheckpoints, referenceDateIso, alertWindowDays]);

  return (
    <Localized>
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Lịch Checkpoint &amp; Đồng bộ Google Calendar
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Theo dõi ngày Checkpoint thực tế, cảnh báo trước hạn và đồng bộ 2 chiều với Google Calendar của bạn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="cp-window-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Cảnh báo trước CP:
          </label>
          <select
            id="cp-window-select"
            value={alertWindowDays}
            onChange={(e) => onAlertWindowChange(Number(e.target.value))}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-md focus:outline-none focus:border-blue-600"
          >
            <option value={3}>3 ngày</option>
            <option value={5}>5 ngày</option>
            <option value={7}>7 ngày</option>
            <option value={14}>14 ngày</option>
            <option value={30}>30 ngày</option>
          </select>

          {accessToken ? (
            <button
              type="button"
              onClick={() => onRefreshCalendar(monthStartIso, monthEndIso)}
              disabled={loadingCalendar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCalendar ? 'animate-spin' : ''}`} />
              Làm mới Calendar
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoogleLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              <LogIn className="w-3.5 h-3.5" />
              {user ? 'Kết nối lại Google Calendar' : 'Kết nối Google Account & Calendar'}
            </button>
          )}
        </div>
      </div>

      {/* Google Account & 2-Way Calendar Sync Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="p-2 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 shrink-0">
            <CalendarCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {user && accessToken
                  ? `Tài khoản Google: ${user.displayName ? `${user.displayName} (${user.email})` : user.email}`
                  : user
                    ? `Đã đăng nhập ${user.email} — cần cấp lại quyền Google Calendar cho phiên này`
                    : 'Chưa kết nối tài khoản Google Calendar'}
              </span>
              {calendarLastSyncedAt && (
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  · Đồng bộ lúc {calendarLastSyncedAt.slice(11, 19)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
              Checkpoint đã lên lịch: {allCheckpoints.length - unsyncedCheckpoints.length}/{allCheckpoints.length} ·
              Sự kiện tháng {month + 1}/{year}: {calendarEvents.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accessToken && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onCalendarIdChange(calendarIdDraft.trim() || 'primary');
                }}
                className="flex items-center gap-1.5"
              >
                <label htmlFor="calendar-id-input" className="sr-only">
                  Calendar ID
                </label>
                <input
                  id="calendar-id-input"
                  type="text"
                  value={calendarIdDraft}
                  onChange={(e) => setCalendarIdDraft(e.target.value)}
                  placeholder="primary hoặc email lịch"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md w-44 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  title="Mặc định là primary (lịch chính của tài khoản Google)"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  Áp dụng lịch
                </button>
              </form>

              <button
                type="button"
                disabled={unsyncedCheckpoints.length === 0}
                onClick={onSyncAllCheckpointsToCalendar}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-45 whitespace-nowrap"
              >
                <BellPlus className="w-3.5 h-3.5" />
                Đẩy CP chưa có lịch ({unsyncedCheckpoints.length})
              </button>

              <button
                type="button"
                disabled={unlinkedCalendarEvents.length === 0}
                onClick={() => onImportCalendarEvents(unlinkedCalendarEvents)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Nhập sự kiện thành CP ({unlinkedCalendarEvents.length})
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Monthly Calendar Grid */}
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
              Tháng {month + 1} / {year}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="p-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setYear(refDate.getUTCFullYear());
                  setMonth(refDate.getUTCMonth());
                }}
                className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="p-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-r last:border-r-0 border-slate-200 dark:border-slate-800"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarCells.map((cell) => {
              const dayTasks = tasksByDate.get(cell.iso) ?? [];
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === referenceDateIso;

              return (
                <div
                  key={cell.iso}
                  className={`min-h-[108px] p-2 border-r border-b border-slate-100 dark:border-slate-800 text-xs flex flex-col gap-1 ${
                    cell.inMonth
                      ? 'bg-white dark:bg-slate-900'
                      : 'bg-slate-50/60 dark:bg-slate-950/50 text-slate-400 dark:text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono-tabular text-[11px] px-1.5 py-0.5 rounded ${
                        isToday
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                  </div>

                  {dayTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTask(t)}
                      className={`w-full text-left px-1.5 py-1 rounded text-[11px] truncate border transition-colors flex items-center gap-1 ${
                        t.isCheckpoint
                          ? t.checkpointChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 font-medium'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                      title={`${t.wbs} ${t.title} (${t.progress}%)${
                        t.googleCalendarEventId ? ' · Đã đồng bộ Google Calendar' : ''
                      }`}
                    >
                      {t.isCheckpoint && (
                        <Diamond className="w-2.5 h-2.5 shrink-0 text-amber-600 dark:text-amber-400 fill-amber-200 dark:fill-amber-900" />
                      )}
                      <span className="truncate flex-1">{t.title}</span>
                      {t.googleCalendarEventId && (
                        <Link2 className="w-2.5 h-2.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      )}
                    </button>
                  ))}

                  {dayEvents.map((ev) => (
                    <a
                      key={ev.id}
                      href={ev.htmlLink || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="block px-1.5 py-0.5 rounded text-[10px] truncate bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                      title={`Google Calendar (${ev.startTimeLabel || 'Cả ngày'}): ${ev.summary}`}
                    >
                      {ev.startTimeLabel && ev.startTimeLabel !== 'Cả ngày'
                        ? `${ev.startTimeLabel} `
                        : ''}
                      {ev.summary}
                    </a>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Alert & Google Calendar Action Queue */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Kiểm tra Checkpoint &amp; Đặt lịch
                </h2>
                <button
                  type="button"
                  onClick={onJumpToGantt}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Gantt →
                </button>
              </div>
              <select
                aria-label="Chế độ xem danh sách Checkpoint"
                value={queueFilter}
                onChange={(e) => setQueueFilter(e.target.value as 'alerts' | 'all')}
                className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
              >
                <option value="alerts">Cận hạn {alertWindowDays} ngày ({cpAlerts.length})</option>
                <option value="all">Tất cả Checkpoint ({allCheckpoints.length})</option>
              </select>
            </div>

            {displayedQueueItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                {allCheckpoints.length === 0
                  ? 'Chưa có Checkpoint nào trong dự án. Hãy tạo hạng mục Checkpoint ở tab Gantt & WBS hoặc nhập sự kiện từ Google Calendar.'
                  : `Không có Checkpoint nào sắp đến trong ${alertWindowDays} ngày tới. Chuyển sang "Tất cả Checkpoint" để đồng bộ các mốc xa hơn.`}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto pr-1">
                {displayedQueueItems.map((alert) => {
                  const hasCalendarLink = Boolean(alert.task.googleCalendarEventId);
                  return (
                    <div
                      key={alert.task.id}
                      className="py-3 first:pt-0 last:pb-0 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={`font-semibold ${
                            alert.urgency === 'overdue' || alert.urgency === 'critical'
                              ? 'text-red-600 dark:text-red-400'
                              : alert.urgency === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {alert.daysUntilCp < 0
                            ? `Quá hạn ${Math.abs(alert.daysUntilCp)} ngày`
                            : alert.daysUntilCp === 0
                              ? 'Đến hạn hôm nay'
                              : `Còn ${alert.daysUntilCp} ngày`}
                        </span>
                        <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                          {formatShortDateVi(alert.task.checkpointDate || alert.task.plannedFinish)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTask(alert.task)}
                        className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left block"
                      >
                        {alert.task.taskCode ? `${alert.task.taskCode} · ` : ''}
                        {alert.task.wbs}. {alert.task.title}
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Phụ trách: {alert.task.assignee} · Tiến độ {alert.task.progress}%
                        </span>
                        <div className="flex items-center gap-2">
                          {alert.task.googleSheetUrl && (
                            <a
                              href={alert.task.googleSheetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                            >
                              <FileSpreadsheet className="w-3 h-3" />
                              {alert.task.googleSheetLabel || 'Sheet'}
                            </a>
                          )}
                          {hasCalendarLink && (
                            <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded">
                              Đã đồng bộ Calendar
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onToggleCheckpointChecked(alert.task.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border ${
                            alert.task.checkpointChecked
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {alert.task.checkpointChecked ? 'Đã check' : 'Đánh dấu đã check'}
                        </button>

                        {!hasCalendarLink ? (
                          <button
                            type="button"
                            disabled={!accessToken}
                            onClick={() => onCreateCalendarReminder(alert.task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45"
                          >
                            <BellPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            Đưa lên Google Calendar
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={!accessToken}
                              onClick={() => onUpdateCalendarReminder(alert.task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45"
                            >
                              <RefreshCw className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                              Cập nhật lịch
                            </button>
                            <button
                              type="button"
                              disabled={!accessToken}
                              onClick={() => onDeleteCalendarReminder(alert.task)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-45"
                              title="Xóa sự kiện khỏi Google Calendar"
                            >
                              <Trash2 className="w-3 h-3" />
                              Gỡ lịch
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Sự kiện Google Calendar ({month + 1}/{year})
                </h2>
              </div>
              {accessToken && calendarEvents.length > 0 && (
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  {calendarEvents.length} sự kiện
                </span>
              )}
            </div>

            {!accessToken ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kết nối tài khoản Google để xem sự kiện thật từ Google Calendar, đẩy lịch nhắc Checkpoint hoặc nhập sự kiện từ Calendar thành mốc Checkpoint.
                </p>
                <button
                  type="button"
                  onClick={onGoogleLogin}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {user ? 'Kết nối lại Google Calendar' : 'Kết nối Google Calendar'}
                </button>
              </div>
            ) : calendarError ? (
              <p className="text-xs text-red-600 dark:text-red-400">{calendarError}</p>
            ) : loadingCalendar ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Đang tải sự kiện từ Google Calendar...</p>
            ) : calendarEvents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Không có sự kiện nào trên Google Calendar trong tháng {month + 1}/{year}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto pr-1">
                {calendarEvents.map((ev) => {
                  const alreadyLinked = linkedEventIds.has(ev.id);
                  return (
                    <div key={ev.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{ev.summary}</p>
                        <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          {ev.start}
                          {ev.startTimeLabel ? ` · ${ev.startTimeLabel}` : ''}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {alreadyLinked ? (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded">
                            Đã là CP
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onImportCalendarEvents([ev])}
                            className="px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50"
                          >
                            + Nhập thành CP
                          </button>
                        )}
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Mở sự kiện ${ev.summary} trên Google Calendar`}
                            className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
    </Localized>
  );
}
