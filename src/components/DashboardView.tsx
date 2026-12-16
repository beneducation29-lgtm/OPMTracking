import { useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, Link2, RefreshCw, ShieldAlert } from 'lucide-react';
import { Localized } from '../utils/i18n';
import type {
  CheckpointAlert,
  RiskAssessment,
  TimelineMetrics,
  TimelineTask,
} from '../utils/timeline';
import { formatShortDateVi, getSlaSnapshot } from '../utils/timeline';

interface DashboardViewProps {
  referenceDateIso: string;
  projectTitle: string;
  activeSprint: string;
  tasks: TimelineTask[];
  risks: Record<string, RiskAssessment>;
  metrics: TimelineMetrics;
  cpAlerts: CheckpointAlert[];
  isPredictingRisks: boolean;
  aiError: string | null;
  onRunRiskPrediction: () => void;
  onSelectTask: (task: TimelineTask) => void;
  onToggleCheckpointChecked: (taskId: string) => void;
  onJumpToGantt: (phaseId?: string) => void;
  onJumpToCalendar: () => void;
  onJumpToSheets: () => void;
  onOpenCpAlertModal: () => void;
}

const ACTION_LABELS_VI: Record<string, string> = {
  reallocate_resources: 'Bổ sung nhân lực / Pair dev',
  split_sprint_scope: 'Tách bớt scope sang Sprint sau',
  escalate_dependency: 'Gỡ nghẽn hạng mục tiền đề',
  monitor_checkpoint: 'Theo dõi sát theo Daily Standup',
  fast_track_review: 'Kiểm tra & chốt CP sớm',
};

export function DashboardView({
  referenceDateIso,
  projectTitle,
  activeSprint,
  tasks,
  risks,
  metrics,
  cpAlerts,
  isPredictingRisks,
  aiError,
  onRunRiskPrediction,
  onSelectTask,
  onToggleCheckpointChecked,
  onJumpToGantt,
  onJumpToCalendar,
  onJumpToSheets,
  onOpenCpAlertModal,
}: DashboardViewProps) {
  const [expandedSlaDepartment, setExpandedSlaDepartment] = useState<string | null>(null);
  const phases = tasks.filter((t) => t.isPhase);
  const sla = getSlaSnapshot(tasks, referenceDateIso, 7);
  const assessedTasks = tasks
    .filter((t) => !t.isPhase && risks[t.id])
    .sort((a, b) => (risks[b.id]?.missProbability ?? 0) - (risks[a.id]?.missProbability ?? 0));
  const dependencyIssues: { task: TimelineTask; predecessor?: TimelineTask; kind: 'missing' | 'waiting' }[] = [];
  const taskIndex = new Map(tasks.filter((t) => !t.isPhase).map((t) => [t.id, t]));
  for (const task of tasks.filter((t) => !t.isPhase)) {
    for (const predecessorId of task.predecessorIds || []) {
      const predecessor = taskIndex.get(predecessorId);
      if (!predecessor) dependencyIssues.push({ task, kind: 'missing' });
      else if (predecessor.progress < 100 && predecessor.agileStatus !== 'done') {
        dependencyIssues.push({ task, predecessor, kind: 'waiting' });
      }
    }
  }

  return (
    <Localized>
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Tổng quan Tiến độ &amp; Dự đoán rủi ro AI
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {projectTitle} · {activeSprint} · Chỉ số đồng bộ trực tiếp từ WBS Timeline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToSheets}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Báo cáo &amp; Sheets
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRunRiskPrediction}
            disabled={isPredictingRisks}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPredictingRisks ? 'animate-spin' : ''}`} />
            {isPredictingRisks ? 'Đang phân tích Gemini Decisions...' : 'Chạy dự đoán rủi ro AI'}
          </button>
        </div>
      </div>

      {/* 4-Column Interactive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onJumpToGantt()}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs hover:border-blue-400/70 transition-colors"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tiến độ tổng thể</p>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {metrics.overallProgress}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
            {metrics.completedTasks} / {metrics.totalTasks} hạng mục hoàn tất
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToGantt()}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs hover:border-blue-400/70 transition-colors"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">Khối lượng Story Points</p>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {metrics.completedStoryPoints} / {metrics.totalStoryPoints} pts
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Nhấp để mở Timeline chi tiết
          </p>
        </button>

        <button
          type="button"
          onClick={onJumpToCalendar}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs hover:border-amber-400/70 transition-colors"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">Checkpoint cận hạn</p>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p
            className={`text-2xl font-semibold font-mono-tabular mt-1 ${
              metrics.overdueOrCriticalCp > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {metrics.upcomingCheckpoints} mốc
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {metrics.overdueOrCriticalCp} mốc khẩn cấp · Mở Lịch CP
          </p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rủi ro chậm tiến độ (AI)</p>
          <p
            className={`text-2xl font-semibold font-mono-tabular mt-1 ${
              metrics.highRiskTasks > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {metrics.highRiskTasks} hạng mục
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {assessedTasks.length > 0
              ? `Đã chấm ${assessedTasks.length} hạng mục bằng AI`
              : 'Nhấn chạy dự đoán để chấm điểm'}
          </p>
        </div>
      </div>

      {/* Current operational SLA: deadline snapshot for open work only. */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Theo dõi SLA &amp; hạn công việc</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Ảnh chụp deadline của hạng mục đang mở · Cửa sổ sắp đến hạn: 7 ngày</p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">{sla.activeTasks} hạng mục đang mở</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 p-3">
            <p className="text-xs text-red-700 dark:text-red-300">Quá hạn</p>
            <p className="text-2xl font-semibold font-mono-tabular text-red-700 dark:text-red-300 mt-1">{sla.overdueTasks}</p>
          </div>
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-3">
            <p className="text-xs text-amber-700 dark:text-amber-300">Đến hạn trong 7 ngày</p>
            <p className="text-2xl font-semibold font-mono-tabular text-amber-700 dark:text-amber-300 mt-1">{sla.dueSoonTasks}</p>
          </div>
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3">
            <p className="text-xs text-emerald-700 dark:text-emerald-300">Còn trong kế hoạch</p>
            <p className="text-2xl font-semibold font-mono-tabular text-emerald-700 dark:text-emerald-300 mt-1">{sla.onTrackTasks}</p>
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Tình hình theo bộ phận</h3>
          {sla.departments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có hạng mục đang mở để tính SLA.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sla.departments.map((item) => {
                const departmentTasks = tasks
                  .filter((task) =>
                    !task.isPhase &&
                    task.agileStatus !== 'done' &&
                    task.progress < 100 &&
                    Boolean(task.plannedFinish) &&
                    (task.department?.trim() || 'Chưa phân bộ phận') === item.department
                  )
                  .sort((a, b) => a.plannedFinish.localeCompare(b.plannedFinish));
                const isExpanded = expandedSlaDepartment === item.department;
                return (
                  <div key={item.department} className="py-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{item.department}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{item.activeTasks} hạng mục đang mở · {item.dueSoonTasks} sắp đến hạn</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {item.overdueTasks > 0 && <span className="text-xs font-semibold text-red-600 dark:text-red-400">{item.overdueTasks} quá hạn</span>}
                        <button
                          type="button"
                          onClick={() => setExpandedSlaDepartment(isExpanded ? null : item.department)}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {isExpanded ? 'Ẩn danh sách' : 'Xem danh sách'} ({departmentTasks.length})
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                        {departmentTasks.map((task) => {
                          const isOverdue = task.plannedFinish < referenceDateIso;
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                            >
                              <span className="flex flex-wrap items-center justify-between gap-2">
                                <span className="min-w-0 text-xs font-medium text-slate-800 dark:text-slate-200">{task.wbs}. {task.title}</span>
                                <span className={`text-[11px] font-semibold ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                  {isOverdue ? 'Quá hạn' : 'Hạn:'} {formatShortDateVi(task.plannedFinish)}
                                </span>
                              </span>
                              <span className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>Phụ trách: {task.assignee || 'Chưa phân công'}</span>
                                <span>Tiến độ: {task.progress}%</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">Chỉ số này dựa trên ngày kết thúc kế hoạch và trạng thái hiện tại; không giả định ngày hoàn thành thực tế khi dữ liệu đó chưa được ghi nhận.</p>
      </section>

      {/* Dependency health: expose broken links and work waiting on predecessors. */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sức khỏe liên kết công việc</h2>
          </div>
          <span className={`text-xs font-semibold ${dependencyIssues.length ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>
            {dependencyIssues.length ? `${dependencyIssues.length} liên kết cần rà soát` : 'Không phát hiện phụ thuộc bị nghẽn'}
          </span>
        </div>
        {dependencyIssues.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Các liên kết tiền đề hiện không có lỗi thiếu ID hoặc công việc đang chờ tiền đề chưa hoàn tất.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {dependencyIssues.slice(0, 6).map((issue, index) => (
              <div key={`${issue.task.id}-${issue.predecessor?.id || 'missing'}-${index}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {issue.kind === 'missing' ? 'Liên kết tiền đề không còn tồn tại' : 'Đang chờ công việc tiền đề hoàn tất'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {issue.predecessor ? `${issue.predecessor.wbs}. ${issue.predecessor.title} → ${issue.task.wbs}. ${issue.task.title}` : `${issue.task.wbs}. ${issue.task.title} · ID tiền đề: không tìm thấy`}
                  </p>
                </div>
                <button type="button" onClick={() => onSelectTask(issue.task)} className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">Mở công việc</button>
              </div>
            ))}
            {dependencyIssues.length > 6 && <p className="pt-2 text-xs text-slate-500 dark:text-slate-400">Còn {dependencyIssues.length - 6} liên kết khác cần rà soát.</p>}
          </div>
        )}
      </section>

      {aiError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg text-sm text-red-800 dark:text-red-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Không thể chạy phân tích AI</p>
            <p className="text-xs mt-0.5">{aiError}</p>
          </div>
        </div>
      )}

      {/* Main Split: Phase Progress & Checkpoint Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Phase Progress Summary */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tiến độ theo Giai đoạn</h2>
            <button
              type="button"
              onClick={() => onJumpToGantt()}
              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Mở Gantt →
            </button>
          </div>
          <div className="space-y-3.5">
            {phases.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chưa có giai đoạn nào. Hãy thêm giai đoạn ở tab Gantt &amp; WBS.
              </p>
            )}
            {phases.map((ph) => (
              <div key={ph.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => onJumpToGantt(ph.id)}
                    title="Nhấp để lọc giai đoạn này trên biểu đồ Gantt"
                    className="font-medium text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 truncate text-left"
                  >
                    {ph.wbs}. {ph.title}
                  </button>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0 ml-2">
                    {ph.progress}%
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all"
                    style={{ width: `${ph.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                  <span>
                    {formatShortDateVi(ph.plannedStart)} - {formatShortDateVi(ph.plannedFinish)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectTask(ph)}
                    className="text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 font-sans"
                  >
                    Sửa
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Checkpoint Check Queue */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Cảnh báo Checkpoint cần rà soát
            </h2>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                {cpAlerts.length} mục trong ngưỡng cảnh báo
              </span>
              {cpAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenCpAlertModal}
                  className="font-medium text-amber-700 dark:text-amber-400 hover:underline"
                >
                  Cảnh báo toàn màn hình
                </button>
              )}
              <button
                type="button"
                onClick={onJumpToCalendar}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Lịch CP →
              </button>
            </div>
          </div>

          {cpAlerts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Tất cả Checkpoint trong cửa sổ cảnh báo đều đã được kiểm tra hoặc an toàn.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {cpAlerts.map((alert) => (
                <div
                  key={alert.task.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          alert.urgency === 'overdue' || alert.urgency === 'critical'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {alert.daysUntilCp < 0
                          ? `Trễ ${Math.abs(alert.daysUntilCp)} ngày`
                          : alert.daysUntilCp === 0
                            ? 'Hôm nay'
                            : `Còn ${alert.daysUntilCp} ngày`}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        CP {formatShortDateVi(alert.task.checkpointDate || alert.task.plannedFinish)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{alert.task.assignee}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectTask(alert.task)}
                      className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 mt-0.5 text-left"
                    >
                      {alert.task.taskCode ? `${alert.task.taskCode} · ` : ''}
                      {alert.task.wbs}. {alert.task.title}
                    </button>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                      {alert.task.progress}%
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCheckpointChecked(alert.task.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                        alert.task.checkpointChecked
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {alert.task.checkpointChecked ? 'Đã check CP' : 'Xác nhận đã check'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Risk Prediction Matrix (Gemini Decision 1) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ma trận dự đoán rủi ro trễ hạn (Gemini Decision 1)
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Đánh giá xác suất trễ, thang điểm 0–3 và khuyến nghị hành động
          </span>
        </div>

        {assessedTasks.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Chưa có kết quả phân tích AI cho phiên làm việc này
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhấn &ldquo;Chạy dự đoán rủi ro AI&rdquo; để đánh giá toàn bộ hạng mục chưa hoàn thành.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-2.5 px-4">WBS</th>
                  <th className="py-2.5 px-4">Hạng mục</th>
                  <th className="py-2.5 px-4 text-right">Tiến độ</th>
                  <th className="py-2.5 px-4 text-right">Xác suất trễ</th>
                  <th className="py-2.5 px-4">Mức độ rủi ro</th>
                  <th className="py-2.5 px-4">Hành động đề xuất</th>
                  <th className="py-2.5 px-4 text-right">Độ tin cậy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {assessedTasks.map((task) => {
                  const r = risks[task.id];
                  const pct = Math.round(r.missProbability * 100);
                  return (
                    <tr key={task.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500 dark:text-slate-400">{task.wbs}</td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left"
                        >
                          {task.title}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                        {task.progress}%
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-tabular font-semibold ${
                          pct >= 55
                            ? 'text-red-600 dark:text-red-400'
                            : pct >= 35
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {pct}%
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {r.severityLabel} ({r.severityScore.toFixed(1)}/3)
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {ACTION_LABELS_VI[r.recommendedAction] || r.recommendedAction}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-500 dark:text-slate-400">
                        {Math.round(r.confidence * 100)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
    </Localized>
  );
}
