import { useEffect, useState } from 'react';
import { Localized } from '../utils/i18n';
import {
  ArrowUp,
  Calendar,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AgileStatus, PhaseColor, TaskPriority, TimelineTask } from '../utils/timeline';
import { formatMmDd, normalizeGoogleSheetUrl, pushActionHistory } from '../utils/timeline';

interface TaskModalDrawerProps {
  task: TimelineTask | null;
  allTasks: TimelineTask[];
  isNew: boolean;
  referenceDateIso: string;
  hasWorkspaceToken: boolean;
  linkedProjectSheetUrl?: string;
  linkedProjectSheetName?: string;
  onClose: () => void;
  onSave: (updated: TimelineTask, isNew: boolean) => void;
  onDelete: (task: TimelineTask) => void;
  onQuickCreatePhase?: (input: {
    title: string;
    department: string;
    assignee: string;
  }) => Promise<TimelineTask>;
  onSyncCalendar: (task: TimelineTask) => void;
  onSyncGoogleTask: (task: TimelineTask) => void;
}

export function TaskModalDrawer({
  task,
  allTasks,
  isNew,
  referenceDateIso,
  hasWorkspaceToken,
  linkedProjectSheetUrl,
  linkedProjectSheetName,
  onClose,
  onSave,
  onDelete,
  onQuickCreatePhase,
  onSyncCalendar,
  onSyncGoogleTask,
}: TaskModalDrawerProps) {
  const [draft, setDraft] = useState<TimelineTask | null>(task);
  const [newActionInput, setNewActionInput] = useState('');
  const [editingAllHistory, setEditingAllHistory] = useState(false);
  const [historyTextarea, setHistoryTextarea] = useState('');
  const [showQuickPhaseForm, setShowQuickPhaseForm] = useState(false);
  const [quickPhaseTitle, setQuickPhaseTitle] = useState('');
  const [quickPhaseDept, setQuickPhaseDept] = useState('');
  const [quickPhaseAssignee, setQuickPhaseAssignee] = useState('');
  const [creatingPhase, setCreatingPhase] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(task);
    setNewActionInput('');
    setEditingAllHistory(false);
    setHistoryTextarea((task?.actionHistory || []).join('\n'));
    setShowQuickPhaseForm(false);
    setQuickPhaseTitle('');
    setQuickPhaseDept('');
    setQuickPhaseAssignee('');
    setError('');
  }, [task]);

  if (!draft) return null;

  const phases = allTasks.filter((t) => t.isPhase && t.id !== draft.id);
  const selectedParentPhase = phases.find((p) => p.id === draft.parentId);
  const potentialPredecessors = allTasks.filter(
    (t) => !t.isPhase && t.id !== draft.id
  );
  const todayMmDd = formatMmDd(referenceDateIso);

  const handleCreateAndLinkPhase = async () => {
    if (!onQuickCreatePhase) return;
    if (!quickPhaseTitle.trim()) {
      setError('Vui lòng nhập tên Mục to mới trước khi liên kết.');
      return;
    }
    setCreatingPhase(true);
    setError('');
    try {
      const created = await onQuickCreatePhase({
        title: quickPhaseTitle.trim(),
        department: quickPhaseDept.trim() || quickPhaseTitle.trim(),
        assignee: quickPhaseAssignee.trim() || draft.assignee || 'Chưa giao',
      });
      setDraft((curr) =>
        curr
          ? {
              ...curr,
              parentId: created.id,
              phaseColor: created.phaseColor,
              department: created.department || created.title,
              assignee:
                !curr.assignee || curr.assignee === 'Chưa giao'
                  ? created.assignee
                  : curr.assignee,
            }
          : curr
      );
      setShowQuickPhaseForm(false);
      setQuickPhaseTitle('');
      setQuickPhaseDept('');
      setQuickPhaseAssignee('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo Mục to mới.');
    } finally {
      setCreatingPhase(false);
    }
  };

  const handlePushActionTop = () => {
    if (!newActionInput.trim()) return;
    const nextHistory = pushActionHistory(draft.actionHistory, newActionInput, referenceDateIso);
    setDraft({ ...draft, actionHistory: nextHistory });
    setHistoryTextarea(nextHistory.join('\n'));
    setNewActionInput('');
  };

  const handleApplyHistoryEdit = () => {
    const lines = historyTextarea
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 30);
    setDraft({ ...draft, actionHistory: lines });
    setEditingAllHistory(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError('Tên đầu mục công việc không được để trống.');
      return;
    }
    if (draft.plannedFinish < draft.plannedStart) {
      setError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }

    let finalHistory = draft.actionHistory || [];
    if (editingAllHistory) {
      finalHistory = historyTextarea
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 30);
    } else if (newActionInput.trim()) {
      finalHistory = pushActionHistory(finalHistory, newActionInput, referenceDateIso);
    }

    const normalizedProgress = Math.min(100, Math.max(0, Math.round(draft.progress)));
    const nextStatus: AgileStatus =
      normalizedProgress >= 100
        ? 'done'
        : normalizedProgress > 0 && (draft.agileStatus === 'backlog' || draft.agileStatus === 'done')
          ? 'in_progress'
          : normalizedProgress === 0 && draft.agileStatus === 'done'
            ? 'backlog'
            : draft.agileStatus;

    const sheetUrlCheck = normalizeGoogleSheetUrl(draft.googleSheetUrl || '');
    if (!sheetUrlCheck.valid) {
      setError(sheetUrlCheck.error || 'Link Google Sheet không hợp lệ.');
      return;
    }

    onSave(
      {
        ...draft,
        title: draft.title.trim(),
        taskCode: draft.taskCode?.trim() || undefined,
        department: draft.department?.trim() || undefined,
        cpLabel: draft.cpLabel?.trim() || undefined,
        actionHistory: finalHistory.length > 0 ? finalHistory : undefined,
        googleSheetUrl: sheetUrlCheck.url || undefined,
        googleSheetLabel: sheetUrlCheck.url
          ? draft.googleSheetLabel?.trim().slice(0, 80) || sheetUrlCheck.defaultLabel
          : undefined,
        progress: normalizedProgress,
        agileStatus: nextStatus,
        checkpointDate: draft.isCheckpoint
          ? draft.checkpointDate || draft.plannedFinish
          : draft.checkpointDate,
      },
      isNew
    );
  };

  return (
    <Localized>
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              WBS {draft.wbs}
              {draft.taskCode ? ` · ${draft.taskCode}` : ''} ·{' '}
              {draft.isPhase
                ? 'Mục to (Nhóm tiến độ / Bộ phận)'
                : selectedParentPhase
                  ? `Mục nhỏ · Thuộc: ${selectedParentPhase.title}`
                  : draft.isCheckpoint
                    ? 'Mục nhỏ · Mốc Checkpoint (CP)'
                    : 'Mục nhỏ · Đầu mục công việc'}
            </p>
            <h2 id="task-drawer-title" className="text-base font-semibold mt-0.5">
              {isNew
                ? draft.isPhase
                  ? 'Thêm Mục to mới'
                  : 'Thêm Đầu mục nhỏ mới'
                : `Cập nhật ${draft.isPhase ? 'Mục to' : 'Đầu mục'}${draft.taskCode ? ` · ${draft.taskCode}` : ''}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chi tiết hạng mục"
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Hierarchy Level Switcher: Mục nhỏ vs Mục to */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cấp độ &amp; Phân loại
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'task', label: 'Mục nhỏ · Công việc' },
                  { id: 'checkpoint', label: 'Mục nhỏ · Mốc CP' },
                  { id: 'phase', label: 'Mục to · Nhóm' },
                ] as const
              ).map((item) => {
                const currentType = draft.isPhase
                  ? 'phase'
                  : draft.isCheckpoint
                    ? 'checkpoint'
                    : 'task';
                const active = currentType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const nextPhase = item.id === 'phase';
                      const defaultParent = !nextPhase && !draft.parentId ? phases[0] : undefined;
                      setDraft({
                        ...draft,
                        isPhase: nextPhase,
                        isCheckpoint: item.id === 'checkpoint',
                        parentId: nextPhase ? '' : draft.parentId || defaultParent?.id || '',
                        department: nextPhase
                          ? draft.department
                          : draft.department || defaultParent?.department || defaultParent?.title,
                        checkpointDate:
                          item.id === 'checkpoint'
                            ? draft.checkpointDate || draft.plannedFinish
                            : draft.checkpointDate,
                      });
                    }}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Parent-Child Linkage Section (When adding/editing Mục nhỏ) */}
          {!draft.isPhase && (
            <div className="p-3.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/25 border border-blue-200/80 dark:border-blue-900/60 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="task-parent-select"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200"
                >
                  <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Liên kết thuộc Mục to (Nhóm tiến độ / Bộ phận)
                </label>
                {onQuickCreatePhase && (
                  <button
                    type="button"
                    onClick={() => setShowQuickPhaseForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    {showQuickPhaseForm ? 'Đóng tạo nhanh' : '+ Tạo Mục to mới'}
                  </button>
                )}
              </div>

              <select
                id="task-parent-select"
                value={draft.parentId}
                onChange={(e) => {
                  const p = phases.find((ph) => ph.id === e.target.value);
                  const prevParent = phases.find((ph) => ph.id === draft.parentId);
                  const shouldInheritAssignee =
                    !draft.assignee ||
                    draft.assignee === 'Chưa giao' ||
                    (prevParent && draft.assignee === prevParent.assignee);
                  setDraft({
                    ...draft,
                    parentId: e.target.value,
                    phaseColor: p ? p.phaseColor : draft.phaseColor,
                    department: p ? p.department || p.title : draft.department,
                    assignee: p && shouldInheritAssignee ? p.assignee : draft.assignee,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-blue-200 dark:border-blue-800 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="">
                  {phases.length === 0
                    ? 'Chưa có Mục to — hãy bấm "+ Tạo Mục to mới" ở trên'
                    : 'Đầu mục độc lập (không gắn Mục to)'}
                </option>
                {phases.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.wbs}. {ph.title}
                    {ph.department ? ` (${ph.department})` : ''}
                    {ph.assignee ? ` · ${ph.assignee}` : ''}
                  </option>
                ))}
              </select>

              {selectedParentPhase && (
                <p className="text-[11px] text-blue-800 dark:text-blue-300">
                  Tiến độ của <strong>{selectedParentPhase.title}</strong> sẽ tự động cộng dồn từ đầu mục này.
                </p>
              )}

              {showQuickPhaseForm && onQuickCreatePhase && (
                <div className="pt-2.5 mt-2 border-t border-blue-200/70 dark:border-blue-800/70 space-y-2">
                  <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Tạo nhanh Mục to và liên kết ngay:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickPhaseTitle}
                      onChange={(e) => setQuickPhaseTitle(e.target.value)}
                      placeholder="Tên Mục to (VD: SMT)"
                      aria-label="Tên Mục to mới"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      value={quickPhaseDept}
                      onChange={(e) => setQuickPhaseDept(e.target.value)}
                      placeholder="Nhãn phụ (VD: Tracking)"
                      aria-label="Bộ phận Mục to mới"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      value={quickPhaseAssignee}
                      onChange={(e) => setQuickPhaseAssignee(e.target.value)}
                      placeholder="OPM phụ trách"
                      aria-label="Người phụ trách Mục to mới"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={creatingPhase}
                    onClick={() => void handleCreateAndLinkPhase()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingPhase ? 'Đang tạo...' : 'Tạo & liên kết Mục to'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Row 1: Task Code + Title */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!draft.isPhase && (
              <div>
                <label htmlFor="task-code-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mã đầu mục
                </label>
                <input
                  id="task-code-input"
                  type="text"
                  value={draft.taskCode || ''}
                  onChange={(e) => setDraft({ ...draft, taskCode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                  placeholder="VD: Lock, PRQ#20"
                />
              </div>
            )}

            <div className={draft.isPhase ? 'sm:col-span-3' : 'sm:col-span-2'}>
              <label htmlFor="task-title-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {draft.isPhase ? 'Tên Mục to (Nhóm / Giai đoạn) *' : 'Tên đầu mục công việc *'}
              </label>
              <input
                id="task-title-input"
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                placeholder={
                  draft.isPhase
                    ? 'Ví dụ: SMT, CG/BG, FATP, Packing'
                    : 'Ví dụ: Modern Crash / Display verification'
                }
              />
            </div>
          </div>

          {/* Row 2: Department / Color + Assignee */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="task-department-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {draft.isPhase ? 'Mô tả / Nhãn phụ (Tracking)' : 'Bộ phận phụ trách'}
              </label>
              <input
                id="task-department-input"
                type="text"
                value={draft.department || ''}
                onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                placeholder={draft.isPhase ? 'VD: Tracking' : 'VD: SMT, FATP, OPM Clara'}
              />
            </div>

            <div>
              <label htmlFor="task-assignee-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Người phụ trách (OPM / PIC)
              </label>
              <input
                id="task-assignee-input"
                type="text"
                value={draft.assignee}
                onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                placeholder="VD: OPM Clara"
              />
            </div>
          </div>

          {draft.isPhase && (
            <div>
              <label htmlFor="task-color-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Màu nhóm Mục to
              </label>
              <select
                id="task-color-select"
                value={draft.phaseColor}
                onChange={(e) => setDraft({ ...draft, phaseColor: e.target.value as PhaseColor })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="cyan">Cyan</option>
                <option value="emerald">Xanh lá</option>
                <option value="slate">Xám trung tính</option>
                <option value="orange">Cam</option>
                <option value="indigo">Chàm</option>
              </select>
            </div>
          )}

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="task-start-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngày bắt đầu
              </label>
              <input
                id="task-start-input"
                type="date"
                value={draft.plannedStart}
                onChange={(e) => setDraft({ ...draft, plannedStart: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="task-finish-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngày kết thúc / Hạn CP
              </label>
              <input
                id="task-finish-input"
                type="date"
                value={draft.plannedFinish}
                onChange={(e) => setDraft({ ...draft, plannedFinish: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {!draft.isPhase && (
            <>
              {/* Progress Slider + Numeric Input + Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="task-progress-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tiến độ hoàn thành ({draft.progress}%)
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      id="task-progress-input"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draft.progress}
                      onChange={(e) => {
                        const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                        const nextStatus: AgileStatus =
                          val >= 100
                            ? 'done'
                            : val > 0 && (draft.agileStatus === 'backlog' || draft.agileStatus === 'done')
                              ? 'in_progress'
                              : val === 0 && draft.agileStatus === 'done'
                                ? 'backlog'
                                : draft.agileStatus;
                        setDraft({ ...draft, progress: val, agileStatus: nextStatus });
                      }}
                      className="flex-1 accent-blue-600"
                    />
                    <input
                      id="task-progress-number"
                      aria-label="Nhập phần trăm tiến độ"
                      type="number"
                      min={0}
                      max={100}
                      value={draft.progress}
                      onChange={(e) => {
                        const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                        const nextStatus: AgileStatus =
                          val >= 100
                            ? 'done'
                            : val > 0 && (draft.agileStatus === 'backlog' || draft.agileStatus === 'done')
                              ? 'in_progress'
                              : val === 0 && draft.agileStatus === 'done'
                                ? 'backlog'
                                : draft.agileStatus;
                        setDraft({ ...draft, progress: val, agileStatus: nextStatus });
                      }}
                      className="w-16 px-2 py-1.5 text-sm text-center font-mono-tabular border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="task-status-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Trạng thái
                  </label>
                  <select
                    id="task-status-select"
                    value={draft.agileStatus}
                    onChange={(e) => setDraft({ ...draft, agileStatus: e.target.value as AgileStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600"
                  >
                    <option value="backlog">Chưa bắt đầu</option>
                    <option value="in_progress">Đang thực hiện</option>
                    <option value="cp_review">Chờ duyệt CP</option>
                    <option value="delayed">Trì hoãn / Vướng mắc</option>
                    <option value="done">Hoàn thành</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="task-priority-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Mức ưu tiên
                  </label>
                  <select
                    id="task-priority-select"
                    value={draft.priority || 'P2'}
                    onChange={(e) => setDraft({ ...draft, priority: e.target.value as TaskPriority })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600"
                  >
                    <option value="P0">P0 – Khẩn cấp</option>
                    <option value="P1">P1 – Cao</option>
                    <option value="P2">P2 – Bình thường</option>
                    <option value="P3">P3 – Thấp</option>
                  </select>
                </div>
              </div>

              {/* Control Point (CP) Box */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isCheckpoint}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        isCheckpoint: e.target.checked,
                        checkpointDate:
                          e.target.checked && !draft.checkpointDate
                            ? draft.plannedFinish
                            : draft.checkpointDate,
                      })
                    }
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  Đánh dấu là Mốc Kiểm Soát (CP) — Bật cảnh báo khi gần tới hạn
                </label>

                <div className="space-y-2.5">
                  <div>
                    <label htmlFor="task-cp-label" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nhãn mốc CP (hiển thị trên Timeline)
                    </label>
                    <input
                      id="task-cp-label"
                      type="text"
                      value={draft.cpLabel || ''}
                      onChange={(e) => setDraft({ ...draft, cpLabel: e.target.value })}
                      placeholder="VD: Finding MLB location / Check material ETA"
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-center">
                    <div>
                      <label htmlFor="task-cp-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Ngày Checkpoint
                      </label>
                      <input
                        id="task-cp-date"
                        type="date"
                        value={draft.checkpointDate}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            checkpointDate: e.target.value,
                            isCheckpoint: Boolean(e.target.value) || draft.isCheckpoint,
                          })
                        }
                        className="w-full px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.checkpointChecked}
                        onChange={(e) => setDraft({ ...draft, checkpointChecked: e.target.checked })}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      Đã check hạng mục CP
                    </label>
                  </div>
                </div>
              </div>

              {/* Action / Status Log (Newest pushed to top & highlighted) */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Tình trạng / Action mới nhất (đẩy lên trên cùng)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingAllHistory) {
                        handleApplyHistoryEdit();
                      } else {
                        setHistoryTextarea((draft.actionHistory || []).join('\n'));
                        setEditingAllHistory(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
                  >
                    <Pencil className="w-3 h-3" />
                    {editingAllHistory ? 'Áp dụng chỉnh sửa' : 'Sửa toàn bộ lịch sử'}
                  </button>
                </div>

                <div className="flex gap-2">
                  <div className="flex-1 flex items-center border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 overflow-hidden">
                    <span className="px-2.5 py-1.5 text-xs font-mono-tabular font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border-r border-slate-200 dark:border-slate-700 shrink-0">
                      {todayMmDd}:
                    </span>
                    <input
                      id="action-quick-input"
                      type="text"
                      value={newActionInput}
                      onChange={(e) => setNewActionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handlePushActionTop();
                        }
                      }}
                      placeholder="Nhập cập nhật mới nhất (sẽ tự động đẩy lên đầu dòng)"
                      aria-label="Nhập cập nhật tình trạng mới nhất"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-transparent focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handlePushActionTop}
                    disabled={!newActionInput.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    Đẩy lên đầu
                  </button>
                </div>

                {editingAllHistory ? (
                  <textarea
                    rows={4}
                    value={historyTextarea}
                    onChange={(e) => setHistoryTextarea(e.target.value)}
                    aria-label="Sửa toàn bộ lịch sử Action"
                    placeholder="Mỗi dòng là một cập nhật (dòng đầu tiên là mới nhất)"
                    className="w-full p-2.5 text-xs font-mono-tabular border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900"
                  />
                ) : (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md p-2.5 space-y-1.5 min-h-[54px]">
                    {!draft.actionHistory || draft.actionHistory.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        Chưa có cập nhật Action nào. Nhập ghi chú ở trên và bấm &ldquo;Đẩy lên đầu&rdquo;.
                      </p>
                    ) : (
                      draft.actionHistory.map((entry, idx) => (
                        <p
                          key={idx}
                          className={`text-xs leading-relaxed ${
                            idx === 0
                              ? 'font-semibold text-blue-700 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40 px-2 py-1 rounded'
                              : 'text-slate-600 dark:text-slate-400 px-2'
                          }`}
                        >
                          {entry}
                        </p>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Attached Google Sheet Link */}
              <div className="p-3.5 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Link Google Sheet đính kèm đầu mục
                  </span>
                  {linkedProjectSheetUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          googleSheetUrl: linkedProjectSheetUrl,
                          googleSheetLabel:
                            draft.googleSheetLabel || linkedProjectSheetName || 'Sheet dự án',
                        })
                      }
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap"
                    >
                      + Dùng Sheet dự án
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    id="task-sheet-url-input"
                    type="url"
                    value={draft.googleSheetUrl || ''}
                    onChange={(e) => setDraft({ ...draft, googleSheetUrl: e.target.value })}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    aria-label="URL Google Sheet đính kèm"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                  <input
                    id="task-sheet-label-input"
                    type="text"
                    value={draft.googleSheetLabel || ''}
                    onChange={(e) => setDraft({ ...draft, googleSheetLabel: e.target.value })}
                    placeholder="Tên hiển thị (VD: BOM Sheet)"
                    aria-label="Tên hiển thị Google Sheet"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {(() => {
                  const preview = normalizeGoogleSheetUrl(draft.googleSheetUrl || '');
                  if (!preview.valid || !preview.url) return null;
                  return (
                    <div className="flex items-center justify-between text-[11px]">
                      <a
                        href={preview.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300 hover:underline truncate max-w-[360px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        Mở {draft.googleSheetLabel || preview.defaultLabel} trong tab mới
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, googleSheetUrl: '', googleSheetLabel: '' })
                        }
                        className="text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                      >
                        Gỡ link
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Sprint, Points, Dependency */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="task-sprint-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sprint
                  </label>
                  <input
                    id="task-sprint-input"
                    type="text"
                    value={draft.sprint}
                    onChange={(e) => setDraft({ ...draft, sprint: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="task-points-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Story Points
                  </label>
                  <input
                    id="task-points-input"
                    type="number"
                    min={0}
                    max={100}
                    value={draft.storyPoints}
                    onChange={(e) => setDraft({ ...draft, storyPoints: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="task-pred-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tiền đề
                  </label>
                  <select
                    id="task-pred-select"
                    value={draft.predecessorIds[0] || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        predecessorIds: e.target.value ? [e.target.value] : [],
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600"
                  >
                    <option value="">Không có</option>
                    {potentialPredecessors.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.wbs} · {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {!isNew && !draft.isPhase && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Đồng bộ Google Workspace
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!hasWorkspaceToken}
                  onClick={() => onSyncCalendar(draft)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  Đặt lịch nhắc Calendar
                </button>
                <button
                  type="button"
                  disabled={!hasWorkspaceToken}
                  onClick={() => onSyncGoogleTask(draft)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                  Đẩy sang Google Tasks
                </button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            {!isNew ? (
              <button
                type="button"
                onClick={() => onDelete(draft)}
                aria-label={`Xóa hạng mục ${draft.title}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa đầu mục
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                Lưu cập nhật
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
    </Localized>
  );
}
