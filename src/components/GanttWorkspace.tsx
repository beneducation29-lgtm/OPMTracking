import { useEffect, useMemo, useRef, useState } from 'react';
import { Localized } from '../utils/i18n';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Diamond,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Link2,
  Maximize2,
  Minimize2,
  MessageSquarePlus,
  Moon,
  Pencil,
  Plus,
  ShieldAlert,
  RotateCcw,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AgileStatus,
  CheckpointAlert,
  RiskAssessment,
  TaskPriority,
  TimelineTask,
} from '../utils/timeline';
import {
  addDaysIso,
  computeTimelineBounds,
  diffDays,
  formatMmDd,
  formatShortDateVi,
  normalizeGoogleSheetUrl,
  parseIsoDate,
} from '../utils/timeline';

export type WorkspaceViewMode = 'both' | 'gantt' | 'table';
export type StatusFilterKey = 'ALL' | 'open' | 'ongoing' | 'monitoring' | 'completed';

type WorkStatusKey = Exclude<StatusFilterKey, 'ALL'>;

function getWorkStatusKey(task: TimelineTask): WorkStatusKey {
  // Status is an independently editable workflow field; do not infer it from
  // progress because a task can be 100% and still await checkpoint review.
  if (task.agileStatus === 'done') return 'completed';
  if (task.agileStatus === 'delayed' || task.agileStatus === 'cp_review') return 'monitoring';
  if (task.agileStatus === 'in_progress') return 'ongoing';
  return 'open';
}

const WORK_STATUS_META: Record<WorkStatusKey, { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700' },
  ongoing: { label: 'On-going', className: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
  monitoring: { label: 'Monitoring', className: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  completed: { label: 'Completed', className: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
};

interface GanttWorkspaceProps {
  tasks: TimelineTask[];
  risks: Record<string, RiskAssessment>;
  cpAlerts: CheckpointAlert[];
  referenceDateIso: string;
  alertWindowDays: number;
  theme: 'light' | 'dark';
  phaseFilter: string;
  linkedSheetId?: string;
  linkedSheetName?: string;
  calendarConnected?: boolean;
  calendarEventsCount?: number;
  onPhaseFilterChange: (phaseOrDept: string) => void;
  onSelectTask: (task: TimelineTask) => void;
  onQuickProgressChange: (taskId: string, progress: number) => void;
  onChangeTaskStatus: (taskId: string, status: AgileStatus) => void;
  onChangeTaskPriority: (taskId: string, priority: TaskPriority) => void;
  onReorderTasks: (sourceId: string, targetId: string) => void;
  onToggleCheckpointChecked: (taskId: string) => void;
  onAttachTaskSheet: (taskId: string, url: string, label?: string) => void;
  onAddTask: (isPhase: boolean, parentPhaseId?: string) => void;
  onAlertWindowChange: (days: number) => void;
  onToggleTheme: () => void;
  onOpenCpAlertModal: () => void;
  onResetData: () => void;
  onDownloadExcel: () => void;
  onExportCsv: () => void;
  onJumpToCalendar: () => void;
  onJumpToSheets: () => void;
  onJumpToDashboard: () => void;
}

const ROW_HEIGHT = 44;
const DAY_LETTERS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatCompactDdMm(iso: string): string {
  if (!iso) return '';
  const d = parseIsoDate(iso);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function GanttWorkspace({
  tasks,
  risks,
  cpAlerts,
  referenceDateIso,
  alertWindowDays,
  theme,
  phaseFilter,
  linkedSheetId,
  linkedSheetName,
  calendarConnected,
  calendarEventsCount = 0,
  onPhaseFilterChange,
  onSelectTask,
  onQuickProgressChange,
  onChangeTaskStatus,
  onChangeTaskPriority,
  onReorderTasks,
  onToggleCheckpointChecked,
  onAttachTaskSheet,
  onAddTask,
  onAlertWindowChange,
  onToggleTheme,
  onOpenCpAlertModal,
  onResetData,
  onDownloadExcel,
  onExportCsv,
  onJumpToCalendar,
  onJumpToSheets,
  onJumpToDashboard,
}: GanttWorkspaceProps) {
  const [collapsedPhases, setCollapsedPhases] = useState<Record<string, boolean>>({});
  const [isWorkItemsFullscreen, setIsWorkItemsFullscreen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('ALL');
  const [onlyCheckpoints, setOnlyCheckpoints] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('both');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dayWidth, setDayWidth] = useState<number>(30);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const [editingSheetTaskId, setEditingSheetTaskId] = useState<string | null>(null);
  const [sheetUrlDraft, setSheetUrlDraft] = useState<string>('');
  const [sheetLabelDraft, setSheetLabelDraft] = useState<string>('');
  const [sheetDraftError, setSheetDraftError] = useState<string>('');

  useEffect(() => {
    if (!isWorkItemsFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsWorkItemsFullscreen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isWorkItemsFullscreen]);

  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);

  const phases = useMemo(() => tasks.filter((t) => t.isPhase), [tasks]);
  const leafTasks = useMemo(() => tasks.filter((t) => !t.isPhase), [tasks]);

  const phaseMap = useMemo(() => {
    const map = new Map<string, TimelineTask>();
    for (const p of phases) map.set(p.id, p);
    return map;
  }, [phases]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      const dept = (t.department || '').trim();
      if (dept) set.add(dept);
    }
    return Array.from(set);
  }, [tasks]);

  const overallProgress = useMemo(() => {
    if (leafTasks.length === 0) return 0;
    let totalW = 0;
    let doneW = 0;
    for (const t of leafTasks) {
      const w = Math.max(1, t.storyPoints || 1);
      totalW += w;
      doneW += (t.progress / 100) * w;
    }
    return Math.round((doneW / Math.max(1, totalW)) * 100);
  }, [leafTasks]);

  const statusCounts = useMemo(() => {
    const counts: Record<WorkStatusKey, number> = {
      open: 0,
      ongoing: 0,
      monitoring: 0,
      completed: 0,
    };
    for (const task of leafTasks) counts[getWorkStatusKey(task)] += 1;
    const delayed = leafTasks.filter((task) => task.agileStatus === 'delayed').length;
    return { all: leafTasks.length, ...counts, delayed };
  }, [leafTasks]);

  const phaseStatusMap = useMemo(() => {
    const childrenByPhase = new Map<string, WorkStatusKey[]>();
    for (const task of leafTasks) {
      if (!task.parentId) continue;
      const statuses = childrenByPhase.get(task.parentId) || [];
      statuses.push(getWorkStatusKey(task));
      childrenByPhase.set(task.parentId, statuses);
    }

    const result = new Map<string, WorkStatusKey>();
    for (const phase of phases) {
      const childStatuses = childrenByPhase.get(phase.id) || [];
      let status: WorkStatusKey;
      if (childStatuses.length === 0) status = getWorkStatusKey(phase);
      else if (childStatuses.every((value) => value === 'completed')) status = 'completed';
      else if (childStatuses.includes('monitoring')) status = 'monitoring';
      else if (childStatuses.includes('ongoing')) status = 'ongoing';
      else status = 'open';
      result.set(phase.id, status);
    }
    return result;
  }, [phases, leafTasks]);

  const matchesLeafFilters = (t: TimelineTask): boolean => {
    if (phaseFilter !== 'ALL') {
      const isDeptMatch = (t.department || '').trim() === phaseFilter;
      if (t.parentId !== phaseFilter && !isDeptMatch) return false;
    }
    if (onlyCheckpoints && !t.isCheckpoint && !t.checkpointDate) return false;
    if (statusFilter !== 'ALL' && getWorkStatusKey(t) !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = `${t.taskCode || ''} ${t.title} ${t.assignee} ${t.department || ''} ${t.cpLabel || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const filteredLeafTasks = useMemo(
    () => leafTasks.filter(matchesLeafFilters),
    [leafTasks, phaseFilter, onlyCheckpoints, statusFilter, searchQuery]
  );

  const visibleTasks = useMemo(() => {
    const visibleLeafIds = new Set(filteredLeafTasks.map((t) => t.id));
    return tasks.filter((t) => {
      if (t.isPhase) {
        if (phaseFilter !== 'ALL') {
          const phaseHasMatch = filteredLeafTasks.some((c) => c.parentId === t.id);
          return t.id === phaseFilter || phaseHasMatch;
        }
        const hasAnyFilter =
          statusFilter !== 'ALL' || onlyCheckpoints || searchQuery.trim().length > 0;
        if (!hasAnyFilter) return true;
        return filteredLeafTasks.some((c) => c.parentId === t.id);
      }
      if (t.parentId && collapsedPhases[t.parentId]) return false;
      return visibleLeafIds.has(t.id);
    });
  }, [
    tasks,
    filteredLeafTasks,
    collapsedPhases,
    phaseFilter,
    statusFilter,
    onlyCheckpoints,
    searchQuery,
  ]);

  const { startIso, totalDays } = useMemo(
    () => computeTimelineBounds(tasks, referenceDateIso),
    [tasks, referenceDateIso]
  );

  const daysList = useMemo(() => {
    const list: {
      iso: string;
      dayNum: number;
      dow: number;
      monthLabel: string;
      isWeekend: boolean;
    }[] = [];
    for (let i = 0; i < totalDays; i++) {
      const iso = addDaysIso(startIso, i);
      const d = parseIsoDate(iso);
      const dow = d.getUTCDay();
      const dayNum = d.getUTCDate();
      const monthLabel = `T${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(2)}`;
      list.push({
        iso,
        dayNum,
        dow,
        monthLabel,
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return list;
  }, [startIso, totalDays]);

  const weekHeaders = useMemo(() => {
    const groups: { label: string; span: number; startIndex: number }[] = [];
    for (let i = 0; i < daysList.length; i += 7) {
      const slice = daysList.slice(i, i + 7);
      const first = slice[0];
      groups.push({
        label: `${first.dayNum}/${parseIsoDate(first.iso).getUTCMonth() + 1} (${first.monthLabel})`,
        span: slice.length,
        startIndex: i,
      });
    }
    return groups;
  }, [daysList]);

  const rowIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    visibleTasks.forEach((t, idx) => map.set(t.id, idx));
    return map;
  }, [visibleTasks]);

  const todayOffsetDays = diffDays(startIso, referenceDateIso);
  const timelineWidth = totalDays * dayWidth;
  const timelineHeight = Math.max(visibleTasks.length * ROW_HEIGHT, 220);

  const handleSyncScroll = (source: 'left' | 'right') => {
    if (syncingScrollRef.current) return;
    syncingScrollRef.current = true;
    const left = leftScrollRef.current;
    const right = rightScrollRef.current;
    if (left && right) {
      if (source === 'left') right.scrollTop = left.scrollTop;
      else left.scrollTop = right.scrollTop;
    }
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const handleJumpToToday = () => {
    const scroller = rightScrollRef.current;
    if (!scroller) return;
    const targetLeft = Math.max(0, todayOffsetDays * dayWidth - scroller.clientWidth / 3);
    scroller.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  const toggleAllPhases = () => {
    const anyCollapsed = Object.values(collapsedPhases).some(Boolean);
    if (anyCollapsed) {
      setCollapsedPhases({});
    } else {
      const next: Record<string, boolean> = {};
      for (const t of phases) next[t.id] = true;
      setCollapsedPhases(next);
    }
  };

  const urgentAlerts = cpAlerts.filter((a) => a.needsCheck);
  const highRiskCount = useMemo(
    () =>
      leafTasks.filter((t) => {
        const r = risks[t.id];
        return r && (r.missProbability >= 0.55 || r.severityScore >= 1.8);
      }).length,
    [leafTasks, risks]
  );
  const attachedSheetsCount = useMemo(
    () => leafTasks.filter((t) => Boolean(t.googleSheetUrl)).length,
    [leafTasks]
  );
  const linkedProjectSheetUrl = linkedSheetId
    ? `https://docs.google.com/spreadsheets/d/${linkedSheetId}/edit`
    : '';

  const openInlineSheetEditor = (task: TimelineTask) => {
    setEditingSheetTaskId(task.id);
    setSheetUrlDraft(task.googleSheetUrl || '');
    setSheetLabelDraft(task.googleSheetLabel || '');
    setSheetDraftError('');
  };

  const saveInlineSheetEditor = (taskId: string) => {
    const check = normalizeGoogleSheetUrl(sheetUrlDraft);
    if (!check.valid) {
      setSheetDraftError(check.error || 'Link Google Sheet không hợp lệ.');
      return;
    }
    onAttachTaskSheet(taskId, check.url, sheetLabelDraft);
    setEditingSheetTaskId(null);
    setSheetDraftError('');
  };

  const getSemanticBarColors = (task: TimelineTask) => {
    const isDone = task.progress >= 100 || task.agileStatus === 'done';
    const cpDate = task.checkpointDate || (task.isCheckpoint ? task.plannedFinish : '');
    const daysToCp = cpDate ? diffDays(referenceDateIso, cpDate) : 999;
    const isUrgentCp =
      (task.isCheckpoint || Boolean(task.checkpointDate)) &&
      !task.checkpointChecked &&
      daysToCp <= alertWindowDays;
    const isDelayed =
      task.agileStatus === 'delayed' || (!isDone && task.plannedFinish < referenceDateIso);

    if (isDone) {
      return {
        bar: '#16A34A',
        track: theme === 'dark' ? '#14532D' : '#DCFCE7',
        border: '#16A34A',
        diamond: '#15803D',
      };
    }
    if (isDelayed) {
      return {
        bar: '#DC2626',
        track: theme === 'dark' ? '#7F1D1D' : '#FEE2E2',
        border: '#DC2626',
        diamond: '#DC2626',
      };
    }
    if (isUrgentCp) {
      return {
        bar: '#D97706',
        track: theme === 'dark' ? '#78350F' : '#FEF3C7',
        border: '#D97706',
        diamond: '#D97706',
      };
    }
    if (
      task.agileStatus === 'in_progress' ||
      task.agileStatus === 'cp_review' ||
      task.progress > 0
    ) {
      return {
        bar: '#2563EB',
        track: theme === 'dark' ? '#1E3A8A' : '#DBEAFE',
        border: '#2563EB',
        diamond: '#2563EB',
      };
    }
    return {
      bar: '#64748B',
      track: theme === 'dark' ? '#334155' : '#E2E8F0',
      border: '#94A3B8',
      diamond: '#64748B',
    };
  };

  return (
    <Localized>
    <div className="flex flex-col gap-3.5 pb-6">
      <section className="opm-editorial-section-heading">
        <div>
          <p className="opm-section-kicker">01 / PROJECT PORTFOLIO</p>
          <h2>Dự án &amp; các giai đoạn triển khai</h2>
          <p>Tổng quan các nhóm công việc đang quản lý, phân theo giai đoạn và bộ phận phụ trách.</p>
        </div>
        <span className="opm-section-index">{phases.length.toString().padStart(2, '0')} NHÓM</span>
      </section>

      {/* 1. Streamlined Summary Strip + Live Cross-Feature Connectors */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Các mục tiến độ
            </span>
            <span className="hidden md:inline font-mono-tabular text-slate-400 dark:text-slate-500">
              · Hôm nay: {referenceDateIso}
            </span>

            {/* Compact Cross-Module Live Connectors */}
            <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onJumpToSheets}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 transition-colors"
                title="Quản lý đồng bộ Google Sheets & Báo cáo"
              >
                <FileSpreadsheet className="w-3 h-3" />
                {linkedSheetName
                  ? `Sheet: ${linkedSheetName.slice(0, 22)}${linkedSheetName.length > 22 ? '…' : ''}`
                  : attachedSheetsCount > 0
                    ? `${attachedSheetsCount} Sheet đính kèm`
                    : 'Liên kết Sheets'}
              </button>

              <button
                type="button"
                onClick={onJumpToCalendar}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/80 dark:hover:bg-blue-900/40 transition-colors"
                title="Đồng bộ 2 chiều Google Calendar & Lịch Checkpoint"
              >
                <CalendarClock className="w-3 h-3" />
                {calendarConnected ? `Calendar (${calendarEventsCount})` : 'Lịch CP'}
              </button>

              {highRiskCount > 0 && (
                <button
                  type="button"
                  onClick={onJumpToDashboard}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100/80 transition-colors"
                  title="Xem ma trận rủi ro AI ở tab Tổng quan"
                >
                  <ShieldAlert className="w-3 h-3" />
                  {highRiskCount} rủi ro AI
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <label
                htmlFor="workspace-cp-window"
                className="text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Ngưỡng CP:
              </label>
              <select
                id="workspace-cp-window"
                value={alertWindowDays}
                onChange={(e) => onAlertWindowChange(Number(e.target.value))}
                className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg"
              >
                <option value={3}>3 ngày</option>
                <option value={5}>5 ngày</option>
                <option value={7}>7 ngày</option>
                <option value={14}>14 ngày</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenCpAlertModal}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                urgentAlerts.length > 0
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Cảnh báo CP ({urgentAlerts.length})
            </button>

            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-100/80 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => theme !== 'light' && onToggleTheme()}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3 h-3 text-amber-500" />
                Sáng
              </button>
              <button
                type="button"
                onClick={() => theme !== 'dark' && onToggleTheme()}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  theme === 'dark'
                    ? 'bg-slate-900 text-slate-100 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Moon className="w-3 h-3 text-blue-400" />
                Tối
              </button>
            </div>

            <button
              type="button"
              onClick={() => onAddTask(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg whitespace-nowrap shrink-0 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              + Thêm mục
            </button>
          </div>
        </div>

        {/* Hạng mục & Bộ phận: only this section expands to full screen. */}
        <div
          role={isWorkItemsFullscreen ? 'dialog' : undefined}
          aria-modal={isWorkItemsFullscreen ? true : undefined}
          aria-labelledby={isWorkItemsFullscreen ? 'work-items-fullscreen-title' : undefined}
          className={`bg-white dark:bg-slate-900 ${
            isWorkItemsFullscreen
              ? 'fixed inset-0 z-[100] overflow-y-auto rounded-none border-0 p-4 sm:p-8 shadow-none'
              : 'relative'
          }`}
        >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="opm-section-kicker">01 / PROJECT PORTFOLIO</p>
            <h2 id="work-items-fullscreen-title" className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Danh mục giai đoạn &amp; bộ phận
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {phases.length} giai đoạn · {leafTasks.length} đầu mục · Chọn một nhóm để xem timeline tương ứng
            </p>
          </div>
          {isWorkItemsFullscreen && (
            <button
              type="button"
              onClick={() => setIsWorkItemsFullscreen(false)}
              aria-expanded={isWorkItemsFullscreen}
              aria-label="Thu nhỏ Hạng mục & Bộ phận"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
            >
              <Minimize2 className="h-4 w-4" />
              Thu nhỏ
            </button>
          )}
        </div>
        <div className={`grid gap-3 ${
          isWorkItemsFullscreen
            ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-2.5'
        }`}>
          <button
            type="button"
            onClick={() => onPhaseFilterChange('ALL')}
            className={`text-left rounded-lg border transition-all ${isWorkItemsFullscreen ? 'p-5 min-h-[132px]' : 'p-3'} ${
              phaseFilter === 'ALL'
                ? 'bg-slate-50 dark:bg-slate-800/80 border-blue-500/80 ring-1 ring-blue-500/20'
                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Tiến độ tổng thể</p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {overallProgress}%
              </span>
              <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                {leafTasks.length} đầu mục
              </span>
            </div>
          </button>

          {phases.map((ph) => {
            const childCount = leafTasks.filter((c) => c.parentId === ph.id).length;
            const active = phaseFilter === ph.id;
            return (
              <div
                key={ph.id}
                className={`rounded-lg border transition-all flex flex-col justify-between ${isWorkItemsFullscreen ? 'p-5 min-h-[180px] gap-4' : 'p-3 gap-1.5'} ${
                  active
                    ? 'bg-blue-50/40 dark:bg-blue-950/30 border-blue-500/80 ring-1 ring-blue-500/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPhaseFilterChange(phaseFilter === ph.id ? 'ALL' : ph.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className={isWorkItemsFullscreen ? 'text-base font-semibold text-blue-600 dark:text-blue-400 whitespace-normal break-words' : 'text-xs font-semibold text-blue-600 dark:text-blue-400 truncate'}>
                      {ph.title}
                    </p>
                    <p className={isWorkItemsFullscreen ? 'mt-1 text-sm text-slate-500 dark:text-slate-400 whitespace-normal break-words' : 'text-[11px] text-slate-500 dark:text-slate-400 truncate'}>
                      {ph.department || 'Tracking'}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className={isWorkItemsFullscreen ? 'text-base font-bold font-mono-tabular text-slate-900 dark:text-slate-100' : 'text-xs font-bold font-mono-tabular text-slate-900 dark:text-slate-100'}>
                      {ph.progress}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectTask(ph)}
                      aria-label={`Chỉnh sửa giai đoạn ${ph.title}`}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className={`${isWorkItemsFullscreen ? 'h-2.5' : 'h-1.5'} w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden`}>
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all"
                    style={{ width: `${ph.progress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <p className={isWorkItemsFullscreen ? 'text-xs text-slate-500 dark:text-slate-400 whitespace-normal break-words font-mono-tabular' : 'text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular'}>
                    {childCount} hạng mục · {ph.assignee || 'Chưa giao'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onAddTask(false, ph.id)}
                    aria-label={`Thêm đầu mục vào ${ph.title}`}
                    title={`Thêm đầu mục nhỏ thuộc ${ph.title}`}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    Đầu mục
                  </button>
                </div>
              </div>
            );
          })}

          {phases.length === 0 && (
            <button
              type="button"
              onClick={() => onAddTask(true)}
              className={`rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-left hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition-colors flex flex-col justify-center gap-1 ${isWorkItemsFullscreen ? 'p-5 min-h-[180px]' : 'p-3'}`}
            >
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                + Thêm Giai đoạn / Bộ phận
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Tạo nhóm theo dõi tiến độ thực tế
              </span>
            </button>
          )}
        </div>
        </div>
      </div>

      {/* 2. Sleek Unified Control & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs divide-y divide-slate-100 dark:divide-slate-800/80">
        {/* Top Control Row */}
        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-0.5 bg-slate-100/90 dark:bg-slate-800 p-1 rounded-lg">
            {(
              [
                { key: 'ALL', label: 'Tất cả', count: statusCounts.all },
                { key: 'open', label: 'Open', count: statusCounts.open },
                { key: 'ongoing', label: 'On-going', count: statusCounts.ongoing },
                { key: 'monitoring', label: 'Monitoring', count: statusCounts.monitoring },
                { key: 'completed', label: 'Completed', count: statusCounts.completed },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="font-mono-tabular text-[11px] opacity-70">{tab.count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100/90 dark:bg-slate-800 p-1 rounded-lg">
              {(
                [
                  { id: 'both', label: 'Gantt + Bảng' },
                  { id: 'gantt', label: 'Gantt' },
                  { id: 'table', label: 'Bảng Action' },
                ] as const
              ).map((vm) => (
                <button
                  key={vm.id}
                  type="button"
                  onClick={() => setViewMode(vm.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                    viewMode === vm.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {vm.label}
                </button>
              ))}
            </div>

            {viewMode !== 'table' && (
              <>
                <button
                  type="button"
                  onClick={handleJumpToToday}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <Crosshair className="w-3.5 h-3.5 text-red-500" />
                  Hôm nay
                </button>

                <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setDayWidth((w) => Math.max(18, w - 6))}
                    aria-label="Thu nhỏ biểu đồ Gantt"
                    className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 border-r border-slate-200 dark:border-slate-700"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                    {dayWidth >= 28 ? 'Ngày' : 'Tuần'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDayWidth((w) => Math.min(48, w + 6))}
                    aria-label="Phóng to biểu đồ Gantt"
                    className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 border-l border-slate-200 dark:border-slate-700"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={onResetData}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0"
              title="Xóa dữ liệu workspace hiện tại sau khi xác nhận"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset data
            </button>

            <button
              type="button"
              onClick={onDownloadExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Excel
            </button>

            <button
              type="button"
              onClick={() => {
                const selectedPhase = phases.find((p) => p.id === phaseFilter);
                onAddTask(false, selectedPhase?.id);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              {(() => {
                const selectedPhase = phases.find((p) => p.id === phaseFilter);
                return selectedPhase ? `Thêm đầu mục · ${selectedPhase.title}` : 'Thêm đầu mục';
              })()}
            </button>
          </div>
        </div>
        {!isWorkItemsFullscreen && (
          <div className="flex justify-end px-3.5 py-2 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsWorkItemsFullscreen(true)}
              aria-expanded={false}
              aria-label="Mở rộng Hạng mục & Bộ phận toàn màn hình"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
            >
              <Maximize2 className="h-4 w-4" />
              Mở rộng toàn màn hình
            </button>
          </div>
        )}

        {/* Bottom Filter Row */}
        <div className="px-3.5 py-2 flex flex-wrap items-center gap-2 bg-slate-50/40 dark:bg-slate-950/30 rounded-b-xl">
          <label htmlFor="gantt-search" className="sr-only">
            Tìm mã, công việc, người phụ trách
          </label>
          <input
            id="gantt-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã, công việc, người phụ trách..."
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg w-60 focus:outline-none focus:border-blue-600"
          />

          <label htmlFor="gantt-dept-filter" className="sr-only">
            Lọc theo bộ phận hoặc giai đoạn
          </label>
          <select
            id="gantt-dept-filter"
            value={phaseFilter}
            onChange={(e) => onPhaseFilterChange(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Tất cả bộ phận</option>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.wbs}. {p.title}
              </option>
            ))}
            {departments.map((d) => (
              <option key={`dept:${d}`} value={d}>
                Bộ phận: {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyCheckpoints((v) => !v)}
            aria-pressed={onlyCheckpoints}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              onlyCheckpoints
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Diamond className="w-3 h-3 text-amber-600 dark:text-amber-400 fill-amber-200 dark:fill-amber-900" />
            Chỉ mốc CP
          </button>

          {phases.length > 0 && viewMode !== 'table' && (
            <button
              type="button"
              onClick={toggleAllPhases}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              Thu gọn / Mở rộng
            </button>
          )}
        </div>
      </div>

      {/* Urgent CP Alert Inline Strip */}
      {urgentAlerts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs text-amber-950 dark:text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold whitespace-nowrap">
              Smart Checkpoint ({urgentAlerts.length}):
            </span>
            <span className="truncate text-amber-900 dark:text-amber-300">
              {urgentAlerts
                .slice(0, 3)
                .map((a) =>
                  `${a.task.title} · ${a.riskReason || (a.daysUntilCp < 0 ? `trễ ${Math.abs(a.daysUntilCp)} ngày` : a.daysUntilCp === 0 ? 'đến hạn hôm nay' : `còn ${a.daysUntilCp} ngày`)}`
                )
                .join(' · ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCpAlertModal}
              className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-950/60 whitespace-nowrap"
            >
              Cảnh báo toàn màn hình
            </button>
            <button
              type="button"
              onClick={() => onSelectTask(urgentAlerts[0].task)}
              className="px-2.5 py-1 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 whitespace-nowrap"
            >
              Xem hạng mục rủi ro cao
            </button>
            {Boolean(urgentAlerts[0].task.checkpointDate || urgentAlerts[0].task.isCheckpoint) && !urgentAlerts[0].task.checkpointChecked && (
              <button
                type="button"
                onClick={() => onToggleCheckpointChecked(urgentAlerts[0].task.id)}
                className="px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 whitespace-nowrap"
              >
                Đã check CP
              </button>
            )}
            <button
              type="button"
              onClick={onJumpToCalendar}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Lịch CP
            </button>
          </div>
        </div>
      )}

      {/* Empty Workspace State (Zero Fake Data) */}
      {tasks.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs flex flex-col items-center justify-center p-12 text-center space-y-4">
          <div className="space-y-1.5 max-w-md">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Chưa có hạng mục nào trong dự án — 100% số liệu hiển thị theo thực tế
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bắt đầu bằng cách thêm Giai đoạn / Bộ phận, thêm Đầu mục công việc, nhập bảng tính từ Google Sheets, hoặc đồng bộ sự kiện từ Google Calendar thành Checkpoint.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onAddTask(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <FolderPlus className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              Thêm Giai đoạn
            </button>
            <button
              type="button"
              onClick={() => onAddTask(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm đầu mục / CP
            </button>
            <button
              type="button"
              onClick={onJumpToSheets}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Nhập từ Google Sheets
            </button>
            <button
              type="button"
              onClick={onJumpToCalendar}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Đồng bộ Google Calendar
            </button>
          </div>
        </div>
      ) : visibleTasks.length === 0 && filteredLeafTasks.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs flex flex-col items-center justify-center p-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Chưa có hạng mục nào khớp với bộ lọc hiện tại
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Điều chỉnh bộ lọc hoặc thêm đầu mục mới để theo dõi trên biểu đồ Gantt.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              onPhaseFilterChange('ALL');
              setStatusFilter('ALL');
              setOnlyCheckpoints(false);
            }}
            className="mt-4 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg"
          >
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        <>
          {(viewMode === 'both' || viewMode === 'gantt') && (
        <section className="opm-editorial-section-heading opm-editorial-section-heading--timeline">
          <div>
            <p className="opm-section-kicker">02 / DELIVERY TIMELINE</p>
            <h2>Timeline theo từng giai đoạn</h2>
            <p>Đối chiếu kế hoạch, tiến độ thực tế, quan hệ phụ thuộc và các mốc kiểm soát trên cùng trục thời gian.</p>
          </div>
          <span className="opm-section-index">WBS · GANTT</span>
        </section>
      )}

      {/* 3. Split-Pane Gantt Chart + Bottom Color Legend */}
          {(viewMode === 'both' || viewMode === 'gantt') && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden flex flex-col">
              <div className="flex min-h-[320px] max-h-[540px] overflow-hidden">
                {/* Left WBS & Department Column */}
                <div className="w-full lg:w-[44%] xl:w-[40%] border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0 shrink-0 overflow-x-auto">
                  <div className="min-w-[380px] flex flex-col flex-1 min-h-0">
                    <div className="h-[50px] grid grid-cols-[minmax(200px,1fr)_64px_92px] items-center bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 select-none shrink-0">
                      <div className="px-3 border-r border-slate-200 dark:border-slate-800 h-full flex items-center whitespace-nowrap">
                        Hạng mục &amp; Bộ phận
                      </div>
                      <div className="px-2 text-right border-r border-slate-200 dark:border-slate-800 h-full flex items-center justify-end whitespace-nowrap">
                        Tiến độ
                      </div>
                      <div className="px-2 text-center h-full flex items-center justify-center">
                        Status
                      </div>
                    </div>

                    <div
                      ref={leftScrollRef}
                      onScroll={() => handleSyncScroll('left')}
                      className="flex-1 overflow-y-auto overflow-x-hidden"
                    >
                      {visibleTasks.map((task) => {
                        const rowStatusKey = task.isPhase
                          ? phaseStatusMap.get(task.id) || getWorkStatusKey(task)
                          : getWorkStatusKey(task);
                        const rowStatus = WORK_STATUS_META[rowStatusKey];
                        const parentTitle = task.parentId
                          ? phaseMap.get(task.parentId)?.title || ''
                          : '';
                        const deptOrParent = task.department || parentTitle;

                        return (
                          <div
                            key={task.id}
                            data-testid="wbs-row"
                            draggable
                            onDragStart={(event) => {
                              setDraggedTaskId(task.id);
                              event.dataTransfer.effectAllowed = 'move';
                              event.dataTransfer.setData('text/plain', task.id);
                            }}
                            onDragOver={(event) => {
                              if (draggedTaskId) {
                                event.preventDefault();
                                event.dataTransfer.dropEffect = 'move';
                              }
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              const sourceId = event.dataTransfer.getData('text/plain') || draggedTaskId;
                              if (sourceId) onReorderTasks(sourceId, task.id);
                              setDraggedTaskId(null);
                            }}
                            onDragEnd={() => setDraggedTaskId(null)}
                            style={{ height: ROW_HEIGHT }}
                            className={`grid grid-cols-[minmax(200px,1fr)_64px_92px] items-center border-b border-slate-100 dark:border-slate-800 text-xs transition-colors cursor-grab active:cursor-grabbing ${
                              draggedTaskId === task.id ? 'opacity-40' : ''
                            } ${
                              task.isPhase
                                ? 'bg-slate-50/90 dark:bg-slate-800/50 font-semibold text-slate-900 dark:text-slate-100'
                                : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <div className="px-2.5 h-full flex items-center gap-2 border-r border-slate-100 dark:border-slate-800 min-w-0">
                              {task.isPhase ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedPhases((prev) => ({
                                      ...prev,
                                      [task.id]: !prev[task.id],
                                    }))
                                  }
                                  aria-label={`${
                                    collapsedPhases[task.id] ? 'Mở rộng' : 'Thu gọn'
                                  } giai đoạn ${task.title}`}
                                  className="p-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded shrink-0"
                                >
                                  {collapsedPhases[task.id] ? (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span className="w-4 shrink-0 flex items-center justify-center">
                                  {task.isCheckpoint && (
                                    <Diamond
                                      className={`w-3 h-3 ${
                                        task.checkpointChecked
                                          ? 'text-emerald-600 fill-emerald-100 dark:fill-emerald-950'
                                          : 'text-amber-500 fill-amber-100 dark:fill-amber-950'
                                      }`}
                                    />
                                  )}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:underline"
                                title={`${task.taskCode ? `${task.taskCode} · ` : ''}${task.title}`}
                              >
                                {task.isPhase ? (
                                  <div className="truncate text-slate-900 dark:text-slate-100">
                                    {task.title}
                                    {task.department ? (
                                      <span className="font-normal text-slate-500 dark:text-slate-400">
                                        {' '}
                                        · {task.department}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : (
                                  <div className="leading-tight">
                                    <div className="flex items-center gap-1.5 truncate">
                                      <select
                                        aria-label={`Mức ưu tiên ${task.title}`}
                                        title="Mức ưu tiên P0–P3"
                                        value={task.priority || 'P2'}
                                        onChange={(event) => onChangeTaskPriority(task.id, event.target.value as TaskPriority)}
                                        onClick={(event) => event.stopPropagation()}
                                        onMouseDown={(event) => event.stopPropagation()}
                                        className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-bold bg-white dark:bg-slate-900 ${task.priority === 'P0' ? 'border-red-300 text-red-700 dark:text-red-300' : task.priority === 'P1' ? 'border-orange-300 text-orange-700 dark:text-orange-300' : task.priority === 'P3' ? 'border-slate-300 text-slate-600 dark:text-slate-300' : 'border-blue-200 text-blue-700 dark:text-blue-300'}`}
                                      >
                                        <option value="P0">P0</option>
                                        <option value="P1">P1</option>
                                        <option value="P2">P2</option>
                                        <option value="P3">P3</option>
                                      </select>
                                      {task.taskCode && (
                                        <span className="font-mono-tabular text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                          {task.taskCode}
                                        </span>
                                      )}
                                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                        {task.title}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                                      {deptOrParent ? `${deptOrParent} · ` : ''}
                                      {task.assignee} ·{' '}
                                      <span
                                        className={
                                          task.isCheckpoint && !task.checkpointChecked
                                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                            : ''
                                        }
                                      >
                                        {formatCompactDdMm(task.plannedStart)}–
                                        {formatCompactDdMm(task.plannedFinish)}
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </button>
                              {task.isPhase && (
                                <button
                                  type="button"
                                  onClick={() => onAddTask(false, task.id)}
                                  aria-label={`Thêm đầu mục con vào ${task.title}`}
                                  title={`Thêm đầu mục nhỏ thuộc ${task.title}`}
                                  className="p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <div className="px-2 h-full flex items-center justify-end border-r border-slate-100 dark:border-slate-800 font-mono-tabular text-[11px]">
                              {task.isPhase ? (
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {task.progress}%
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next =
                                      task.progress >= 100
                                        ? 0
                                        : Math.min(100, task.progress + 25);
                                    onQuickProgressChange(task.id, next);
                                  }}
                                  title="Nhấp để tăng nhanh tiến độ (+25%)"
                                  aria-label={`Cập nhật tiến độ ${task.title}, hiện tại ${task.progress}%`}
                                  className="font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 px-1 py-0.5 rounded hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                >
                                  {task.progress}%
                                </button>
                              )}
                            </div>

                            <div className="px-1 h-full flex items-center justify-center">
                              <select
                                aria-label={`Chỉnh sửa Status: ${task.title}`}
                                title="Chỉnh sửa trạng thái"
                                value={task.agileStatus}
                                onChange={(event) => onChangeTaskStatus(task.id, event.target.value as AgileStatus)}
                                className={`w-full max-w-full rounded-md border px-1 py-1 text-[9px] sm:text-[10px] leading-none font-semibold bg-white dark:bg-slate-900 ${rowStatus.className}`}
                              >
                                <option value="backlog">Open</option>
                                <option value="in_progress">On-going</option>
                                <option value="cp_review">CP Review</option>
                                <option value="delayed">Monitoring</option>
                                <option value="done">Completed</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Gantt Chart Canvas */}
                <div className="hidden lg:flex flex-1 flex-col min-w-0 min-h-0 bg-white dark:bg-slate-900 overflow-hidden">
                  <div
                    ref={rightScrollRef}
                    onScroll={() => handleSyncScroll('right')}
                    data-testid="gantt-timeline-canvas"
                    className="flex-1 overflow-auto relative"
                  >
                    <div style={{ width: timelineWidth }} className="relative min-h-full">
                      {/* Sticky Calendar Header */}
                      <div className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 h-[50px] flex flex-col select-none">
                        <div className="flex h-[20px] border-b border-slate-200 dark:border-slate-800">
                          {weekHeaders.map((wg) => (
                            <div
                              key={wg.startIndex}
                              style={{ width: wg.span * dayWidth }}
                              className="px-2 text-[10px] font-semibold text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 flex items-center truncate font-mono-tabular"
                            >
                              {wg.label}
                            </div>
                          ))}
                        </div>
                        <div className="flex h-[30px]">
                          {daysList.map((day) => {
                            const isToday = day.iso === referenceDateIso;
                            return (
                              <div
                                key={day.iso}
                                style={{ width: dayWidth }}
                                className={`flex flex-col items-center justify-center leading-none font-mono-tabular border-r border-slate-100 dark:border-slate-800 shrink-0 ${
                                  isToday
                                    ? 'bg-red-600 text-white'
                                    : day.isWeekend
                                      ? 'bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500'
                                      : 'text-slate-600 dark:text-slate-300'
                                }`}
                                title={day.iso}
                              >
                                <span
                                  className={`text-[9px] font-semibold ${
                                    isToday ? 'text-red-100' : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  {isToday ? 'Nay' : DAY_LETTERS[day.dow]}
                                </span>
                                <span className="text-[10px] font-bold mt-0.5">
                                  {String(day.dayNum).padStart(2, '0')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Gantt Grid + Bars + Today Dashed Line */}
                      <div
                        className="relative"
                        style={{ width: timelineWidth, height: timelineHeight }}
                      >
                        <div className="absolute inset-0 flex pointer-events-none">
                          {daysList.map((day) => (
                            <div
                              key={day.iso}
                              style={{ width: dayWidth }}
                              className={`h-full border-r border-slate-100 dark:border-slate-800/80 shrink-0 ${
                                day.isWeekend ? 'bg-slate-50/80 dark:bg-slate-950/35' : ''
                              }`}
                            />
                          ))}
                        </div>

                        {visibleTasks.map((t, i) => (
                          <div
                            key={t.id}
                            style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT }}
                            className="absolute left-0 right-0 border-b border-slate-100 dark:border-slate-800/80 pointer-events-none"
                          />
                        ))}

                        {/* Red Dashed Today Marker Line */}
                        {todayOffsetDays >= 0 && todayOffsetDays <= totalDays && (
                          <div
                            aria-hidden="true"
                            style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                            className="absolute top-0 bottom-0 border-l-2 border-dashed border-red-500 z-10 pointer-events-none"
                          />
                        )}

                        {/* Dependency Connector Lines */}
                        <svg
                          width={timelineWidth}
                          height={timelineHeight}
                          className="absolute inset-0 pointer-events-none z-10"
                        >
                          <defs>
                            <marker
                              id="gantt-arrow"
                              markerWidth="6"
                              markerHeight="6"
                              refX="5"
                              refY="3"
                              orient="auto"
                            >
                              <path d="M0,0 L6,3 L0,6 Z" fill="#94A3B8" />
                            </marker>
                          </defs>
                          {visibleTasks.map((task) => {
                            if (!task.predecessorIds || task.predecessorIds.length === 0) return null;
                            const targetRow = rowIndexMap.get(task.id);
                            if (targetRow === undefined) return null;

                            return task.predecessorIds.map((predId) => {
                              const pred = visibleTasks.find((p) => p.id === predId);
                              const predRow = rowIndexMap.get(predId);
                              if (!pred || predRow === undefined) return null;

                              const predEndX =
                                (diffDays(startIso, pred.plannedFinish) + 1) * dayWidth -
                                (pred.isCheckpoint ? dayWidth / 2 - 7 : 0);
                              const predExitX = pred.isCheckpoint
                                ? predEndX - 7
                                : Math.max(0, predEndX - 8);
                              const predExitY = predRow * ROW_HEIGHT + ROW_HEIGHT / 2 + 9;

                              const targetStartX =
                                diffDays(startIso, task.plannedStart) * dayWidth +
                                (task.isCheckpoint ? dayWidth / 2 - 9 : 0);
                              const targetY = targetRow * ROW_HEIGHT + ROW_HEIGHT / 2;

                              const pathD =
                                targetStartX >= predExitX + 6
                                  ? `M ${predExitX} ${predExitY} L ${predExitX} ${targetY} L ${targetStartX - 2} ${targetY}`
                                  : `M ${predExitX} ${predExitY} L ${predExitX} ${
                                      predExitY + (targetY > predExitY ? 8 : -8)
                                    } L ${targetStartX - 10} ${
                                      predExitY + (targetY > predExitY ? 8 : -8)
                                    } L ${targetStartX - 10} ${targetY} L ${targetStartX - 2} ${targetY}`;

                              return (
                                <path
                                  key={`${predId}-${task.id}`}
                                  d={pathD}
                                  fill="none"
                                  stroke="#94A3B8"
                                  strokeWidth="1.25"
                                  markerEnd="url(#gantt-arrow)"
                                />
                              );
                            });
                          })}
                        </svg>

                        {/* Task, Phase Bars & CP Diamonds */}
                        {visibleTasks.map((task, rowIdx) => {
                          const startOffset = diffDays(startIso, task.plannedStart);
                          const durationDays = Math.max(
                            1,
                            diffDays(task.plannedStart, task.plannedFinish) + 1
                          );
                          const leftPx = startOffset * dayWidth;
                          const widthPx = Math.max(dayWidth * 0.85, durationDays * dayWidth);
                          const topPx = rowIdx * ROW_HEIGHT;
                          const risk = risks[task.id];
                          const colors = getSemanticBarColors(task);

                          if (task.isPhase) {
                            return (
                              <div
                                key={task.id}
                                style={{ top: topPx, height: ROW_HEIGHT, left: leftPx }}
                                className="absolute flex items-center z-20"
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectTask(task)}
                                  className="group flex items-center gap-2 focus-visible:outline-none"
                                >
                                  <div
                                    style={{ width: widthPx }}
                                    className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 relative overflow-visible"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-100 absolute -left-1 -top-[1px]"
                                    />
                                    <div
                                      style={{ width: `${task.progress}%` }}
                                      className="h-full bg-slate-800 dark:bg-blue-400 rounded-full"
                                    />
                                  </div>
                                  <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                    {task.progress}%
                                  </span>
                                </button>
                              </div>
                            );
                          }

                          const cpDate = task.checkpointDate || task.plannedFinish;
                          const isSingleDayCp =
                            task.isCheckpoint && task.plannedStart === cpDate && durationDays === 1;
                          const inlineText = task.isCheckpoint
                            ? task.cpLabel || task.title
                            : task.cpLabel || '';

                          if (isSingleDayCp) {
                            const centerPx = leftPx + dayWidth / 2;
                            return (
                              <div
                                key={task.id}
                                style={{ top: topPx, height: ROW_HEIGHT, left: centerPx - 9 }}
                                className="absolute flex items-center z-20"
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectTask(task)}
                                  aria-label={`Checkpoint ${task.title}, ngày ${formatShortDateVi(cpDate)}`}
                                  className="group flex items-center gap-2 focus-visible:outline-none"
                                >
                                  <span
                                    className="w-[14px] h-[14px] rotate-45 border-2 block transition-transform group-hover:scale-110"
                                    style={{
                                      backgroundColor: task.checkpointChecked
                                        ? '#16A34A'
                                        : colors.diamond,
                                      borderColor: task.checkpointChecked
                                        ? '#15803D'
                                        : colors.diamond,
                                    }}
                                  />
                                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap bg-white/90 dark:bg-slate-900/90 px-1 rounded">
                                    {inlineText} · {formatCompactDdMm(cpDate)}
                                  </span>
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={task.id}
                              style={{ top: topPx, height: ROW_HEIGHT, left: leftPx }}
                              className="absolute flex items-center z-20"
                            >
                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                className="group flex items-center gap-2 focus-visible:outline-none"
                              >
                                <div
                                  style={{
                                    width: widthPx,
                                    backgroundColor: colors.track,
                                    borderColor: colors.border,
                                  }}
                                  className={`h-[20px] rounded-[4px] border relative overflow-visible transition-shadow group-hover:ring-2 group-hover:ring-blue-500/40 ${
                                    risk && risk.missProbability >= 0.55
                                      ? 'ring-1 ring-red-500'
                                      : ''
                                  }`}
                                >
                                  <div
                                    style={{
                                      width: `${task.progress}%`,
                                      backgroundColor: colors.bar,
                                    }}
                                    className="h-full rounded-l-[3px]"
                                  />
                                  {task.isCheckpoint && (
                                    <span
                                      aria-hidden="true"
                                      className="w-2.5 h-2.5 rotate-45 bg-amber-500 border border-white dark:border-slate-900 absolute right-1 top-1/2 -translate-y-1/2"
                                    />
                                  )}
                                </div>
                                {inlineText && (
                                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {inlineText}
                                  </span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Color Legend Bar */}
              <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 inline-block" />
                    Hoàn thành
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-blue-600 inline-block" />
                    Đang thực hiện
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-amber-500 inline-block" />
                    Gần mốc CP (≤ {alertWindowDays} ngày)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-red-600 inline-block" />
                    Trì hoãn / Vướng mắc ({statusCounts.delayed})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Diamond className="w-3 h-3 text-amber-500 fill-amber-500 inline-block" />
                    Mốc CP (Control Point)
                  </span>
                </div>
                <span className="text-slate-400 dark:text-slate-500">
                  Nhấp vào thanh tiến độ hoặc dòng công việc để cập nhật
                </span>
              </div>
            </div>
          )}

          <section className="opm-checkpoint-editorial">
            <div className="opm-editorial-section-heading">
              <div>
                <p className="opm-section-kicker">03 / CHECKPOINT CONTROL</p>
                <h2>Checkpoint Watchlist</h2>
                <p>Các mốc cần chuẩn bị, xác nhận hoặc xử lý rủi ro trước khi đến hạn.</p>
              </div>
              <button type="button" onClick={onJumpToCalendar} className="opm-editorial-text-link">
                Mở lịch checkpoint <CalendarClock className="w-3.5 h-3.5" />
              </button>
            </div>
            {cpAlerts.length > 0 ? (
              <div className="opm-checkpoint-grid">
                {cpAlerts.slice(0, 6).map((alert) => {
                  const cpDate = alert.task.checkpointDate || alert.task.plannedFinish;
                  const phaseName = alert.task.parentId ? phaseMap.get(alert.task.parentId)?.title : '';
                  const tone = alert.urgency === 'overdue' ? 'overdue' : alert.urgency === 'critical' ? 'critical' : alert.urgency === 'warning' ? 'warning' : 'upcoming';
                  const dueLabel = alert.daysUntilCp < 0 ? `Trễ ${Math.abs(alert.daysUntilCp)} ngày` : alert.daysUntilCp === 0 ? 'Đến hạn hôm nay' : `Còn ${alert.daysUntilCp} ngày`;
                  return (
                    <article key={alert.task.id} className={`opm-checkpoint-card opm-checkpoint-card--${tone}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="opm-checkpoint-status">{alert.urgency === 'overdue' ? 'QUÁ HẠN' : alert.urgency === 'critical' ? 'ƯU TIÊN CAO' : alert.urgency === 'warning' ? 'CẦN CHUẨN BỊ' : 'SẮP TỚI'}</span>
                        <span className="opm-checkpoint-date">{formatShortDateVi(cpDate)}</span>
                      </div>
                      <button type="button" onClick={() => onSelectTask(alert.task)} className="opm-checkpoint-title">{alert.task.title}</button>
                      <p className="opm-checkpoint-meta">{phaseName ? `${phaseName} · ` : ''}{alert.task.assignee || 'Chưa phân công'}</p>
                      <div className="flex items-center justify-between gap-3 mt-3">
                        <span className="opm-checkpoint-due">{dueLabel}</span>
                        <button type="button" onClick={() => onSelectTask(alert.task)} className="opm-checkpoint-open">Chi tiết <span>↗</span></button>
                      </div>
                      {alert.riskReason && <p className="opm-checkpoint-reason">{alert.riskReason}</p>}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="opm-checkpoint-empty">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <div><strong>Không có checkpoint cần xử lý trong ngưỡng hiện tại.</strong><p>Ngưỡng theo dõi đang đặt ở {alertWindowDays} ngày. Các mốc xa hơn vẫn được giữ trong timeline.</p></div>
              </div>
            )}
          </section>

          {/* 4. Action & Status Tracking Table ("Bảng Tình trạng & Action từng đầu mục") */}
          {(viewMode === 'both' || viewMode === 'table') && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                    Bảng Tình trạng &amp; Action từng đầu mục
                  </h2>
                  <span className="text-slate-500 dark:text-slate-400">
                    · Cập nhật manual · Lịch sử action · Đối soát checkpoint
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    {filteredLeafTasks.length} đầu mục
                  </span>
                  <button
                    type="button"
                    onClick={onJumpToSheets}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Đồng bộ Sheets
                  </button>
                  <button
                    type="button"
                    onClick={onExportCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Xuất CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold uppercase tracking-wide">
                      <th className="py-2.5 px-3 w-36">Status</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Issues / Đầu mục</th>
                      <th className="py-2.5 px-3 min-w-[240px]">Action / Tình trạng mới nhất</th>
                      <th className="py-2.5 px-3 w-40">Check Point</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Google Sheet đính kèm</th>
                      <th className="py-2.5 px-3 w-24 text-right">Tiến độ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLeafTasks.map((task) => {
                      const cpDate = task.checkpointDate || (task.isCheckpoint ? task.plannedFinish : '');
                      const latestAction = task.actionHistory?.[0] || '';
                      const parentTitle = task.parentId
                        ? phaseMap.get(task.parentId)?.title || ''
                        : '';
                      const deptLabel = task.department || parentTitle;
                      const risk = risks[task.id];
                      const isEditingSheet = editingSheetTaskId === task.id;

                      const statusColorClass =
                        task.agileStatus === 'done'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : task.agileStatus === 'delayed'
                            ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                            : task.agileStatus === 'cp_review'
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                              : task.agileStatus === 'in_progress'
                                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';

                      return (
                        <tr
                          key={task.id}
                          data-testid="action-table-row"
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Trạng thái đầu mục ${task.title}`}
                              value={task.agileStatus}
                              onChange={(e) =>
                                onChangeTaskStatus(task.id, e.target.value as AgileStatus)
                              }
                              className={`w-full px-2 py-1.5 text-[11px] font-medium border rounded-lg ${statusColorClass}`}
                            >
                              <option value="backlog">Chưa bắt đầu</option>
                              <option value="in_progress">Đang thực hiện</option>
                              <option value="cp_review">Chờ duyệt CP</option>
                              <option value="delayed">Trì hoãn</option>
                              <option value="done">Hoàn thành</option>
                            </select>
                          </td>

                          <td className="py-2.5 px-3 space-y-0.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {task.isCheckpoint && (
                                <Diamond className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                              )}
                              <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                                {task.taskCode || task.wbs}
                              </span>
                              {deptLabel && <span>· {deptLabel}</span>}
                              {risk && risk.missProbability >= 0.35 && (
                                <button
                                  type="button"
                                  onClick={onJumpToDashboard}
                                  className={`font-mono-tabular text-[10px] font-semibold hover:underline ${
                                    risk.missProbability >= 0.55
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                  title="Xem chi tiết phân tích rủi ro AI ở tab Tổng quan"
                                >
                                  · AI {Math.round(risk.missProbability * 100)}%
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left block"
                            >
                              {task.title}
                            </button>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {task.assignee}
                            </p>
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                className="text-left flex-1 min-w-0 group"
                              >
                                {latestAction ? (
                                  <span className="font-medium text-blue-600 dark:text-blue-400 group-hover:underline break-words">
                                    {latestAction}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500 italic">
                                    Chưa có action — nhấp để cập nhật
                                  </span>
                                )}
                                {task.actionHistory && task.actionHistory.length > 1 && (
                                  <span className="block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                                    +{task.actionHistory.length - 1} cập nhật trước đó
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                aria-label={`Thêm cập nhật action cho ${task.title}`}
                                className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded shrink-0"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            {cpDate ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onToggleCheckpointChecked(task.id)}
                                    title={
                                      task.checkpointChecked
                                        ? 'Đã check CP (nhấp để bỏ check)'
                                        : 'Nhấp để xác nhận đã check CP'
                                    }
                                    className={`inline-flex items-center gap-1 font-mono-tabular font-semibold hover:underline ${
                                      task.checkpointChecked
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    {formatMmDd(cpDate)}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={onJumpToCalendar}
                                    title={
                                      task.googleCalendarEventId
                                        ? 'Đã đồng bộ Google Calendar · Mở Lịch CP'
                                        : 'Mở Lịch CP để đặt nhắc Google Calendar'
                                    }
                                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                                  >
                                    {task.googleCalendarEventId ? 'Lịch ✓' : 'Lịch →'}
                                  </button>
                                </div>
                                {task.cpLabel && (
                                  <span className="text-[11px] text-amber-700 dark:text-amber-300 block truncate max-w-[150px]">
                                    {task.cpLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            {isEditingSheet ? (
                              <div className="space-y-1.5 min-w-[210px] bg-slate-50 dark:bg-slate-950/70 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                                <input
                                  type="url"
                                  value={sheetUrlDraft}
                                  onChange={(e) => {
                                    setSheetUrlDraft(e.target.value);
                                    if (sheetDraftError) setSheetDraftError('');
                                  }}
                                  placeholder="https://docs.google.com/spreadsheets/..."
                                  aria-label={`Link Google Sheet cho ${task.title}`}
                                  className="w-full px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                                />
                                <input
                                  type="text"
                                  value={sheetLabelDraft}
                                  onChange={(e) => setSheetLabelDraft(e.target.value)}
                                  placeholder="Tên hiển thị (VD: BOM / Issue)"
                                  aria-label={`Tên hiển thị Sheet cho ${task.title}`}
                                  className="w-full px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:border-emerald-600"
                                />
                                {sheetDraftError && (
                                  <p className="text-[10px] text-red-600 dark:text-red-400">
                                    {sheetDraftError}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                                  {linkedProjectSheetUrl && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSheetUrlDraft(linkedProjectSheetUrl);
                                        if (!sheetLabelDraft) {
                                          setSheetLabelDraft(linkedSheetName || 'Sheet dự án');
                                        }
                                      }}
                                      className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                                    >
                                      Gắn Sheet dự án
                                    </button>
                                  )}
                                  <div className="flex items-center gap-1 ml-auto">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingSheetTaskId(null);
                                        setSheetDraftError('');
                                      }}
                                      className="px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded"
                                    >
                                      Hủy
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => saveInlineSheetEditor(task.id)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                                    >
                                      <Check className="w-3 h-3" />
                                      Lưu
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : task.googleSheetUrl ? (
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={task.googleSheetUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors max-w-[165px]"
                                  title={task.googleSheetUrl}
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate font-medium">
                                    {task.googleSheetLabel || 'Google Sheet'}
                                  </span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => openInlineSheetEditor(task)}
                                  aria-label={`Sửa link Google Sheet của ${task.title}`}
                                  title="Chỉnh sửa link Google Sheet"
                                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAttachTaskSheet(task.id, '', '')}
                                  aria-label={`Gỡ link Google Sheet của ${task.title}`}
                                  title="Gỡ link Google Sheet"
                                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-testid="attach-sheet-btn"
                                onClick={() => openInlineSheetEditor(task)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-dashed border-slate-300 dark:border-slate-700 rounded-md hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition-colors whitespace-nowrap"
                              >
                                <Plus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                Đính kèm Sheet
                              </button>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                              {task.progress}%
                            </span>
                            <div className="h-1.5 w-16 ml-auto mt-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  task.progress >= 100
                                    ? 'bg-emerald-600'
                                    : task.agileStatus === 'delayed'
                                      ? 'bg-red-600'
                                      : 'bg-blue-600'
                                }`}
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </Localized>
  );
}
