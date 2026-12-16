export type PhaseColor = 'cyan' | 'emerald' | 'slate' | 'orange' | 'indigo';
export type AgileStatus = 'backlog' | 'in_progress' | 'cp_review' | 'delayed' | 'done';
export type TaskPriority = 'P0' | 'P1' | 'P2' | 'P3';

export interface ProjectConfig {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  activeSprint: string;
  checkpointAlertDays: number;
  linkedSheetId: string;
  linkedSheetName: string;
  linkedSheetRange: string;
  lastSyncedAt: string;
}

export interface TimelineTask {
  id: string;
  projectId: string;
  ownerId: string;
  wbs: string;
  taskCode?: string;
  department?: string;
  title: string;
  phaseColor: PhaseColor;
  parentId: string;
  isPhase: boolean;
  isCheckpoint: boolean;
  checkpointDate: string;
  checkpointChecked: boolean;
  cpLabel?: string;
  actionHistory?: string[];
  plannedStart: string;
  plannedFinish: string;
  progress: number;
  assignee: string;
  sprint: string;
  agileStatus: AgileStatus;
  priority?: TaskPriority;
  storyPoints: number;
  predecessorIds: string[];
  googleTaskId?: string;
  googleCalendarEventId?: string;
  googleSheetUrl?: string;
  googleSheetLabel?: string;
  orderIndex: number;
}

export interface RiskAssessment {
  taskId: string;
  missProbability: number;
  severityScore: number;
  severityLabel: string;
  recommendedAction: string;
  confidence: number;
  evaluatedAt: string;
}

export interface AutoReport {
  id: string;
  projectId: string;
  title: string;
  executiveSummary: string;
  completionRate: number;
  atRiskCount: number;
  upcomingCpCount: number;
  createdAt: string;
}

export interface CheckpointAlert {
  task: TimelineTask;
  daysUntilCp: number;
  urgency: 'overdue' | 'critical' | 'warning' | 'upcoming';
  needsCheck: boolean;
  riskScore?: number;
  riskReason?: string;
}

export interface TimelineMetrics {
  totalTasks: number;
  completedTasks: number;
  overallProgress: number;
  totalStoryPoints: number;
  completedStoryPoints: number;
  upcomingCheckpoints: number;
  overdueOrCriticalCp: number;
  highRiskTasks: number;
}

export function parseIsoDate(iso: string): Date {
  const match = typeof iso === 'string'
    ? /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(iso.trim())
    : null;
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month, day));
    if (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month &&
      parsed.getUTCDate() === day
    ) return parsed;
  }

  // Invalid/missing dates should not silently become a stale hard-coded day.
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso).getTime();
  const b = parseIsoDate(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatShortDateVi(iso: string): string {
  if (!iso) return '';
  const d = parseIsoDate(iso);
  const day = d.getUTCDate();
  const month = d.getUTCMonth() + 1;
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function formatMmDd(iso: string): string {
  if (!iso) return '';
  const d = parseIsoDate(iso);
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${month}/${day}`;
}

export function pushActionHistory(
  existing: string[] | undefined,
  rawText: string,
  dateIso: string
): string[] {
  const trimmed = rawText.trim();
  const base = Array.isArray(existing) ? existing.filter((s) => s.trim().length > 0) : [];
  if (!trimmed) return base;
  const prefix = formatMmDd(dateIso);
  const entry = /^\d{2}\/\d{2}:/.test(trimmed) ? trimmed : `${prefix}: ${trimmed}`;
  return [entry.slice(0, 300), ...base].slice(0, 30);
}

export function normalizeGoogleSheetUrl(rawUrl: string): {
  valid: boolean;
  url: string;
  defaultLabel: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, url: '', defaultLabel: '' };
  }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  if (candidate.length > 500) {
    return {
      valid: false,
      url: '',
      defaultLabel: '',
      error: 'Đường dẫn quá dài (tối đa 500 ký tự).',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      url: '',
      defaultLabel: '',
      error: 'URL không hợp lệ. Vui lòng nhập link bắt đầu bằng https://...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      url: '',
      defaultLabel: '',
      error: 'Chỉ hỗ trợ liên kết an toàn https:// (VD: https://docs.google.com/spreadsheets/...).',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isGoogleSheet =
    host === 'docs.google.com' && parsed.pathname.toLowerCase().includes('/spreadsheets');
  const defaultLabel = isGoogleSheet ? 'Google Sheet' : host.replace(/^www\./, '');

  return {
    valid: true,
    url: parsed.toString(),
    defaultLabel,
  };
}

export function computeParentPhaseRollups(tasks: TimelineTask[]): TimelineTask[] {
  const byParent = new Map<string, TimelineTask[]>();
  for (const t of tasks) {
    if (!t.isPhase && t.parentId) {
      const list = byParent.get(t.parentId) ?? [];
      list.push(t);
      byParent.set(t.parentId, list);
    }
  }

  return tasks.map((task) => {
    if (!task.isPhase) return task;
    const children = byParent.get(task.id);
    if (!children || children.length === 0) return task;

    let minStart = children[0].plannedStart;
    let maxFinish = children[0].plannedFinish;
    let totalWeighted = 0;
    let totalWeight = 0;

    for (const child of children) {
      if (child.plannedStart < minStart) minStart = child.plannedStart;
      if (child.plannedFinish > maxFinish) maxFinish = child.plannedFinish;
      const weight = Math.max(1, child.storyPoints || 1);
      totalWeighted += child.progress * weight;
      totalWeight += weight;
    }

    const rolledProgress = Math.round(totalWeighted / Math.max(1, totalWeight));
    const rolledStatus: AgileStatus =
      rolledProgress >= 100
        ? 'done'
        : children.some((c) => c.agileStatus === 'delayed')
          ? 'delayed'
          : children.some((c) => c.agileStatus === 'cp_review')
            ? 'cp_review'
            : rolledProgress > 0
              ? 'in_progress'
              : 'backlog';

    return {
      ...task,
      plannedStart: minStart,
      plannedFinish: maxFinish,
      progress: rolledProgress,
      agileStatus: rolledStatus,
    };
  });
}

export interface SlaDepartmentSummary {
  department: string;
  activeTasks: number;
  overdueTasks: number;
  dueSoonTasks: number;
}

export interface SlaSnapshot {
  activeTasks: number;
  overdueTasks: number;
  dueSoonTasks: number;
  onTrackTasks: number;
  departments: SlaDepartmentSummary[];
}

/**
 * Snapshot of current open-work deadlines. This deliberately does not claim
 * historical completion SLA because actual completion timestamps are not
 * stored in the current task schema.
 */
export function getSlaSnapshot(
  tasks: TimelineTask[],
  referenceDateIso: string,
  dueSoonWindowDays = 7
): SlaSnapshot {
  const active = tasks.filter((task) =>
    !task.isPhase && task.agileStatus !== 'done' && task.progress < 100 && Boolean(task.plannedFinish)
  );
  const departments = new Map<string, SlaDepartmentSummary>();
  let overdueTasks = 0;
  let dueSoonTasks = 0;
  let onTrackTasks = 0;

  for (const task of active) {
    const daysRemaining = diffDays(referenceDateIso, task.plannedFinish);
    const department = task.department?.trim() || 'Chưa phân bộ phận';
    const summary = departments.get(department) || {
      department,
      activeTasks: 0,
      overdueTasks: 0,
      dueSoonTasks: 0,
    };
    summary.activeTasks += 1;
    if (daysRemaining < 0) {
      overdueTasks += 1;
      summary.overdueTasks += 1;
    } else if (daysRemaining <= dueSoonWindowDays) {
      dueSoonTasks += 1;
      summary.dueSoonTasks += 1;
    } else {
      onTrackTasks += 1;
    }
    departments.set(department, summary);
  }

  return {
    activeTasks: active.length,
    overdueTasks,
    dueSoonTasks,
    onTrackTasks,
    departments: [...departments.values()].sort((a, b) =>
      b.overdueTasks - a.overdueTasks ||
      b.dueSoonTasks - a.dueSoonTasks ||
      b.activeTasks - a.activeTasks ||
      a.department.localeCompare(b.department)
    ),
  };
}

export function getCheckpointAlerts(
  tasks: TimelineTask[],
  referenceDateIso: string,
  alertWindowDays: number
): CheckpointAlert[] {
  const alerts: CheckpointAlert[] = [];

  for (const task of tasks) {
    if (task.isPhase) continue;

    const cpDate = task.checkpointDate || (task.isCheckpoint ? task.plannedFinish : '');
    const isCompleted = task.agileStatus === 'done' || task.progress >= 100;
    if (isCompleted && (!cpDate || task.checkpointChecked)) continue;
    const finishDays = diffDays(referenceDateIso, task.plannedFinish);
    const cpDays = cpDate ? diffDays(referenceDateIso, cpDate) : Number.POSITIVE_INFINITY;

    // Estimate schedule health using elapsed-vs-planned progress. This is a
    // transparent heuristic, not an AI prediction or a guaranteed finish date.
    const totalDuration = Math.max(1, diffDays(task.plannedStart, task.plannedFinish));
    const elapsed = Math.max(0, Math.min(totalDuration, diffDays(task.plannedStart, referenceDateIso)));
    const expectedProgress = Math.round((elapsed / totalDuration) * 100);
    const progressGap = expectedProgress - Math.max(0, Math.min(100, task.progress));
    const remainingDays = Math.max(0, finishDays);
    const remainingProgress = 100 - Math.max(0, Math.min(100, task.progress));
    const requiredDailyPace = remainingDays > 0 ? remainingProgress / remainingDays : remainingProgress;
    const plannedDailyPace = 100 / totalDuration;
    const paceRatio = requiredDailyPace / Math.max(1, plannedDailyPace);
    const hasCheckpoint = Boolean(cpDate) && !task.checkpointChecked;
    const priority = task.priority || 'P2';
    const checkpointOverdue = hasCheckpoint && cpDays < 0;
    const finishOverdue = !isCompleted && finishDays < 0;
    const overdue = checkpointOverdue || (!hasCheckpoint && finishOverdue);
    const atRisk = !isCompleted && (
      finishOverdue ||
      (finishDays <= alertWindowDays && progressGap >= 15) ||
      (finishDays <= Math.max(3, alertWindowDays * 2) && progressGap >= 25) ||
      (finishDays >= 0 && paceRatio >= 1.5 && progressGap >= 10) ||
      (priority === 'P0' && finishDays <= alertWindowDays) ||
      (priority === 'P1' && finishDays <= Math.min(3, alertWindowDays))
    );

    if (!hasCheckpoint && !atRisk) continue;
    const daysUntil = cpDate ? cpDays : finishDays;
    if (daysUntil > alertWindowDays && !atRisk) continue;

    // A checkpoint deadline and the planned task finish are separate signals.
    // A late CP must be marked overdue even when the task's planned finish is later.
    // Priority changes escalation sensitivity, never the underlying due-date facts.
    // P0/P1 are surfaced earlier; P3 avoids unnecessary escalation when schedule health is good.
    const priorityWeight = priority === 'P0' ? 22 : priority === 'P1' ? 14 : priority === 'P2' ? 6 : 0;
    const riskScore = Math.max(0, Math.min(100, Math.round(
      (checkpointOverdue ? 65 : finishOverdue ? 50 : 0) +
      Math.max(0, progressGap) * 1.2 +
      Math.max(0, paceRatio - 1) * 18 +
      priorityWeight
    )));
    let urgency: CheckpointAlert['urgency'] = 'upcoming';
    if (overdue) urgency = 'overdue';
    else if (
      finishOverdue ||
      daysUntil <= 2 ||
      riskScore >= 65 ||
      (priority === 'P0' && daysUntil <= alertWindowDays) ||
      (priority === 'P1' && daysUntil <= Math.min(3, alertWindowDays))
    ) urgency = 'critical';
    else if (
      daysUntil <= Math.max(3, Math.ceil(alertWindowDays * 0.7)) ||
      atRisk ||
      (priority === 'P2' && daysUntil <= alertWindowDays)
    ) urgency = 'warning';

    const reasons: string[] = [];
    if (priority === 'P0' || priority === 'P1') reasons.push(`Ưu tiên ${priority} – cần escalation tương ứng`);
    if (checkpointOverdue) reasons.push('Checkpoint đã quá hạn');
    if (finishOverdue) reasons.push('Đã quá hạn hoàn thành kế hoạch');
    if (progressGap >= 15) reasons.push(`Tiến độ thấp hơn kế hoạch khoảng ${progressGap} điểm %`);
    if (paceRatio >= 1.5 && finishDays >= 0) reasons.push('Tốc độ cần đạt cao hơn đáng kể so với kế hoạch');
    if (hasCheckpoint && !checkpointOverdue && cpDays <= alertWindowDays) reasons.push(`Checkpoint còn ${cpDays} ngày`);

    alerts.push({
      task,
      daysUntilCp: daysUntil,
      urgency,
      needsCheck: hasCheckpoint || atRisk || (priority === 'P0' && daysUntil <= alertWindowDays) ||
        (priority === 'P1' && daysUntil <= Math.min(3, alertWindowDays)),
      riskScore,
      riskReason: reasons.join(' · ') || 'Checkpoint sắp đến hạn',
    });
  }

  const urgencyRank: Record<CheckpointAlert['urgency'], number> = {
    overdue: 0,
    critical: 1,
    warning: 2,
    upcoming: 3,
  };
  return alerts.sort((a, b) =>
    urgencyRank[a.urgency] - urgencyRank[b.urgency] ||
    (a.task.priority || 'P2').localeCompare(b.task.priority || 'P2') ||
    (b.riskScore || 0) - (a.riskScore || 0) ||
    a.daysUntilCp - b.daysUntilCp
  );
}

export function computeTimelineMetrics(
  tasks: TimelineTask[],
  risks: Record<string, RiskAssessment>,
  referenceDateIso: string,
  alertWindowDays: number
): TimelineMetrics {
  const leafTasks = tasks.filter((t) => !t.isPhase);
  const totalTasks = leafTasks.length;
  const completedTasks = leafTasks.filter((t) => t.progress >= 100 || t.agileStatus === 'done').length;

  let totalWeight = 0;
  let completedWeight = 0;
  let totalStoryPoints = 0;
  let completedStoryPoints = 0;

  for (const t of leafTasks) {
    const pts = Math.max(1, t.storyPoints || 1);
    totalWeight += pts;
    completedWeight += (t.progress / 100) * pts;
    totalStoryPoints += t.storyPoints || 0;
    if (t.progress >= 100 || t.agileStatus === 'done') {
      completedStoryPoints += t.storyPoints || 0;
    }
  }

  const overallProgress = totalTasks === 0 ? 0 : Math.round((completedWeight / Math.max(1, totalWeight)) * 100);
  const cpAlerts = getCheckpointAlerts(leafTasks, referenceDateIso, alertWindowDays);
  const overdueOrCriticalCp = cpAlerts.filter(
    (a) => a.needsCheck && (a.urgency === 'overdue' || a.urgency === 'critical')
  ).length;

  const highRiskTasks = leafTasks.filter((t) => {
    const r = risks[t.id];
    return r && (r.missProbability >= 0.55 || r.severityScore >= 1.8);
  }).length;

  return {
    totalTasks,
    completedTasks,
    overallProgress,
    totalStoryPoints,
    completedStoryPoints,
    upcomingCheckpoints: cpAlerts.length,
    overdueOrCriticalCp,
    highRiskTasks,
  };
}

export function computeTimelineBounds(
  tasks: TimelineTask[],
  referenceDateIso: string
): { startIso: string; endIso: string; totalDays: number } {
  if (tasks.length === 0) {
    const startIso = addDaysIso(referenceDateIso, -7);
    const endIso = addDaysIso(referenceDateIso, 28);
    return { startIso, endIso, totalDays: diffDays(startIso, endIso) + 1 };
  }

  let minStart = tasks[0].plannedStart;
  let maxFinish = tasks[0].plannedFinish;
  for (const t of tasks) {
    if (t.plannedStart < minStart) minStart = t.plannedStart;
    if (t.plannedFinish > maxFinish) maxFinish = t.plannedFinish;
  }

  const startIso = addDaysIso(minStart, -3);
  const rawEndIso = addDaysIso(maxFinish, 5);
  const totalDays = Math.max(30, diffDays(startIso, rawEndIso) + 1);
  const endIso = addDaysIso(startIso, totalDays - 1);
  return { startIso, endIso, totalDays };
}

export function generateWbsNumbers(tasks: TimelineTask[]): TimelineTask[] {
  let phaseIndex = 0;
  const childCounters = new Map<string, number>();

  return tasks.map((task, index) => {
    if (task.isPhase) {
      phaseIndex += 1;
      childCounters.set(task.id, 0);
      return {
        ...task,
        wbs: String(phaseIndex),
        orderIndex: index,
      };
    }

    const parentKey = task.parentId || '__root__';
    const nextChild = (childCounters.get(parentKey) ?? 0) + 1;
    childCounters.set(parentKey, nextChild);

    const parent = tasks.find((p) => p.id === task.parentId);
    const parentWbs = parent ? parent.wbs : String(Math.max(1, phaseIndex));
    const computedWbs = task.parentId ? `${parentWbs}.${nextChild}` : String(nextChild);

    return {
      ...task,
      wbs: computedWbs,
      orderIndex: index,
    };
  });
}

export const SHEET_HEADER_ROW = [
  'WBS',
  'Task Name',
  'Type',
  'Planned Start',
  'Planned Finish',
  'Progress %',
  'Checkpoint Date',
  'Checkpoint Checked',
  'Assignee',
  'Sprint',
  'Agile Status',
  'Story Points',
  'AI Risk %',
  'Task Code',
  'Department',
  'CP Label',
  'Latest Action',
  'Google Sheet URL',
  'Sheet Label',
  'Priority',
];

export function tasksToSheetRows(
  tasks: TimelineTask[],
  risks: Record<string, RiskAssessment>
): string[][] {
  const rows: string[][] = [SHEET_HEADER_ROW];
  for (const t of tasks) {
    const risk = risks[t.id];
    rows.push([
      t.wbs,
      t.title,
      t.isPhase ? 'Phase' : t.isCheckpoint ? 'Checkpoint' : 'Task',
      t.plannedStart,
      t.plannedFinish,
      String(t.progress),
      t.checkpointDate || '',
      t.checkpointChecked ? 'Yes' : 'No',
      t.assignee,
      t.sprint,
      t.agileStatus,
      String(t.storyPoints),
      risk ? `${Math.round(risk.missProbability * 100)}%` : '',
      t.taskCode || '',
      t.department || '',
      t.cpLabel || '',
      t.actionHistory?.[0] || '',
      t.googleSheetUrl || '',
      t.googleSheetLabel || '',
      t.priority || 'P2',
    ]);
  }
  return rows;
}

export function parseSheetRowsToTasks(
  rows: string[][],
  projectId: string,
  ownerId: string,
  fallbackDateIso = formatIsoDate(new Date())
): TimelineTask[] {
  if (!rows || rows.length <= 1) return [];
  const dataRows = rows.slice(1).filter((r) => r.some((cell) => cell && cell.trim().length > 0));
  const palette: PhaseColor[] = ['cyan', 'emerald', 'slate', 'orange', 'indigo'];
  let currentPhaseId = '';
  let currentColor: PhaseColor = 'cyan';
  let phaseCounter = 0;

  return dataRows.map((cols, idx) => {
    const wbs = (cols[0] ?? `${idx + 1}`).trim();
    const title = (cols[1] ?? `Hạng mục ${idx + 1}`).trim().slice(0, 160);
    const typeStr = (cols[2] ?? '').trim().toLowerCase();
    const isPhase = typeStr === 'phase' || (!wbs.includes('.') && typeStr !== 'checkpoint' && typeStr !== 'task');
    const isCheckpoint = typeStr === 'checkpoint' || Boolean((cols[6] ?? '').trim());
    const id = `sheet_task_${idx + 1}`;

    if (isPhase) {
      currentPhaseId = id;
      currentColor = palette[phaseCounter % palette.length];
      phaseCounter += 1;
    }

    const rawProgress = Number(String(cols[5] ?? '0').replace('%', '').trim());
    const progress = Number.isFinite(rawProgress) ? Math.min(100, Math.max(0, Math.round(rawProgress))) : 0;

    const rawStatus = (cols[10] ?? '').trim().toLowerCase();
    const agileStatus: AgileStatus =
      rawStatus === 'done' || progress >= 100
        ? 'done'
        : rawStatus === 'delayed'
          ? 'delayed'
          : rawStatus === 'cp_review'
            ? 'cp_review'
            : rawStatus === 'in_progress' || progress > 0
              ? 'in_progress'
              : 'backlog';

    const rawPts = Number(cols[11] ?? 3);
    const storyPoints = Number.isFinite(rawPts) ? Math.min(100, Math.max(0, rawPts)) : 3;

    const plannedStart = /^\d{4}-\d{2}-\d{2}$/.test((cols[3] ?? '').trim())
      ? cols[3].trim()
      : fallbackDateIso;
    const plannedFinish = /^\d{4}-\d{2}-\d{2}$/.test((cols[4] ?? '').trim())
      ? cols[4].trim()
      : addDaysIso(plannedStart, 3);
    const checkpointDate = /^\d{4}-\d{2}-\d{2}$/.test((cols[6] ?? '').trim())
      ? cols[6].trim()
      : isCheckpoint
        ? plannedFinish
        : '';
    const latestAction = (cols[16] ?? '').trim();
    const sheetUrlCheck = normalizeGoogleSheetUrl(cols[17] ?? '');
    const sheetLabel = (cols[18] ?? '').trim().slice(0, 80);
    const rawPriority = (cols[19] ?? '').trim().toUpperCase();
    const priority: TaskPriority = ['P0', 'P1', 'P2', 'P3'].includes(rawPriority)
      ? rawPriority as TaskPriority
      : 'P2';

    return {
      id,
      projectId,
      ownerId,
      wbs,
      taskCode: (cols[13] ?? '').trim().slice(0, 40) || undefined,
      department: (cols[14] ?? '').trim().slice(0, 80) || undefined,
      title,
      phaseColor: currentColor,
      parentId: isPhase ? '' : currentPhaseId,
      isPhase,
      isCheckpoint,
      checkpointDate,
      checkpointChecked: (cols[7] ?? '').trim().toLowerCase() === 'yes',
      cpLabel: (cols[15] ?? '').trim().slice(0, 160) || undefined,
      actionHistory: latestAction ? [latestAction.slice(0, 300)] : undefined,
      plannedStart,
      plannedFinish,
      progress,
      assignee: (cols[8] ?? 'Chưa giao').trim().slice(0, 80),
      sprint: (cols[9] ?? 'Sprint 1').trim().slice(0, 40),
      agileStatus,
      priority,
      storyPoints,
      predecessorIds: [],
      googleSheetUrl: sheetUrlCheck.valid && sheetUrlCheck.url ? sheetUrlCheck.url : undefined,
      googleSheetLabel: sheetUrlCheck.valid && sheetUrlCheck.url ? sheetLabel || undefined : undefined,
      orderIndex: idx,
    };
  });
}

export interface PhaseReportRow {
  phaseId: string;
  wbs: string;
  title: string;
  plannedStart: string;
  plannedFinish: string;
  taskCount: number;
  completedCount: number;
  storyPoints: number;
  progress: number;
  overdueCount: number;
}

export interface AssigneeReportRow {
  assignee: string;
  taskCount: number;
  completedCount: number;
  storyPoints: number;
  avgProgress: number;
  checkpointCount: number;
}

export interface RealProjectReport {
  referenceDateIso: string;
  overdueTasksCount: number;
  checkpointsTotal: number;
  checkpointsSyncedCalendar: number;
  checkpointsChecked: number;
  statusCounts: Record<AgileStatus, number>;
  phaseBreakdown: PhaseReportRow[];
  assigneeBreakdown: AssigneeReportRow[];
}

export function computeRealProjectReport(
  tasks: TimelineTask[],
  referenceDateIso: string
): RealProjectReport {
  const leafTasks = tasks.filter((t) => !t.isPhase);
  const phases = tasks.filter((t) => t.isPhase);

  const statusCounts: Record<AgileStatus, number> = {
    backlog: 0,
    in_progress: 0,
    cp_review: 0,
    delayed: 0,
    done: 0,
  };

  let overdueTasksCount = 0;
  let checkpointsTotal = 0;
  let checkpointsSyncedCalendar = 0;
  let checkpointsChecked = 0;

  const assigneeMap = new Map<
    string,
    {
      taskCount: number;
      completedCount: number;
      storyPoints: number;
      weightedProgress: number;
      weightSum: number;
      checkpointCount: number;
    }
  >();

  for (const t of leafTasks) {
    statusCounts[t.agileStatus] = (statusCounts[t.agileStatus] ?? 0) + 1;
    const isDone = t.progress >= 100 || t.agileStatus === 'done';
    if (!isDone && t.plannedFinish < referenceDateIso) {
      overdueTasksCount += 1;
    }
    if (t.isCheckpoint || t.checkpointDate) {
      checkpointsTotal += 1;
      if (t.googleCalendarEventId) checkpointsSyncedCalendar += 1;
      if (t.checkpointChecked) checkpointsChecked += 1;
    }

    const ownerName = (t.assignee || '').trim() || 'Chưa giao';
    const current = assigneeMap.get(ownerName) ?? {
      taskCount: 0,
      completedCount: 0,
      storyPoints: 0,
      weightedProgress: 0,
      weightSum: 0,
      checkpointCount: 0,
    };
    const w = Math.max(1, t.storyPoints || 1);
    current.taskCount += 1;
    if (isDone) current.completedCount += 1;
    current.storyPoints += t.storyPoints || 0;
    current.weightedProgress += t.progress * w;
    current.weightSum += w;
    if (t.isCheckpoint || t.checkpointDate) current.checkpointCount += 1;
    assigneeMap.set(ownerName, current);
  }

  const phaseBreakdown: PhaseReportRow[] = phases.map((ph) => {
    const children = leafTasks.filter((c) => c.parentId === ph.id);
    const completedCount = children.filter(
      (c) => c.progress >= 100 || c.agileStatus === 'done'
    ).length;
    const overdueCount = children.filter(
      (c) => c.progress < 100 && c.agileStatus !== 'done' && c.plannedFinish < referenceDateIso
    ).length;
    const storyPoints = children.reduce((sum, c) => sum + (c.storyPoints || 0), 0);

    return {
      phaseId: ph.id,
      wbs: ph.wbs,
      title: ph.title,
      plannedStart: ph.plannedStart,
      plannedFinish: ph.plannedFinish,
      taskCount: children.length,
      completedCount,
      storyPoints,
      progress: ph.progress,
      overdueCount,
    };
  });

  const assigneeBreakdown: AssigneeReportRow[] = Array.from(assigneeMap.entries())
    .map(([assignee, s]) => ({
      assignee,
      taskCount: s.taskCount,
      completedCount: s.completedCount,
      storyPoints: s.storyPoints,
      avgProgress: Math.round(s.weightedProgress / Math.max(1, s.weightSum)),
      checkpointCount: s.checkpointCount,
    }))
    .sort((a, b) => b.taskCount - a.taskCount);

  return {
    referenceDateIso,
    overdueTasksCount,
    checkpointsTotal,
    checkpointsSyncedCalendar,
    checkpointsChecked,
    statusCounts,
    phaseBreakdown,
    assigneeBreakdown,
  };
}

export function reportToSheetRows(
  project: ProjectConfig,
  metrics: TimelineMetrics,
  report: RealProjectReport,
  calendarEventsCount: number,
  latestAiSummary?: string
): string[][] {
  const rows: string[][] = [
    ['CHỈ SỐ THỰC TẾ DỰ ÁN', 'GIÁ TRỊ', 'GHI CHÚ'],
    ['Tên dự án', project.name, ''],
    ['Sprint hiện tại', project.activeSprint, ''],
    ['Ngày báo cáo', report.referenceDateIso, ''],
    ['Tiến độ tổng thể', `${metrics.overallProgress}%`, `${metrics.completedTasks}/${metrics.totalTasks} hạng mục hoàn thành`],
    ['Story Points hoàn thành', `${metrics.completedStoryPoints}/${metrics.totalStoryPoints}`, 'Tính theo các hạng mục thực tế'],
    ['Hạng mục quá hạn', String(report.overdueTasksCount), 'Chưa xong và quá hạn Planned Finish'],
    ['Tổng mốc Checkpoint', String(report.checkpointsTotal), `Đã check: ${report.checkpointsChecked} | Đã đồng bộ Calendar: ${report.checkpointsSyncedCalendar}`],
    ['Sự kiện Google Calendar trong tháng', String(calendarEventsCount), 'Đồng bộ trực tiếp từ tài khoản Google'],
    ['Hạng mục rủi ro cao (AI)', String(metrics.highRiskTasks), ''],
    ['Nhận xét AI gần nhất', latestAiSummary || 'Chưa tạo nhận xét AI', ''],
    [],
    ['WBS', 'GIAI ĐOẠN', 'BẮT ĐẦU', 'KẾT THÚC', 'SỐ TASK', 'HOÀN THÀNH', 'STORY POINTS', 'TIẾN ĐỘ (%)', 'QUÁ HẠN'],
  ];

  for (const ph of report.phaseBreakdown) {
    rows.push([
      ph.wbs,
      ph.title,
      ph.plannedStart,
      ph.plannedFinish,
      String(ph.taskCount),
      String(ph.completedCount),
      String(ph.storyPoints),
      `${ph.progress}%`,
      String(ph.overdueCount),
    ]);
  }

  rows.push([]);
  rows.push(['PHỤ TRÁCH', 'SỐ HẠNG MỤC', 'HOÀN THÀNH', 'STORY POINTS', 'TIẾN ĐỘ TB (%)', 'SỐ CHECKPOINT']);
  for (const a of report.assigneeBreakdown) {
    rows.push([
      a.assignee,
      String(a.taskCount),
      String(a.completedCount),
      String(a.storyPoints),
      `${a.avgProgress}%`,
      String(a.checkpointCount),
    ]);
  }

  return rows;
}

export function checkpointsToSheetRows(
  tasks: TimelineTask[],
  referenceDateIso: string,
  alertWindowDays: number
): string[][] {
  const rows: string[][] = [
    [
      'WBS',
      'HẠNG MỤC / CHECKPOINT',
      'NGÀY CHECKPOINT',
      'CÒN LẠI (NGÀY)',
      'TRẠNG THÁI CHECK',
      'TIẾN ĐỘ (%)',
      'PHỤ TRÁCH',
      'GOOGLE CALENDAR EVENT ID',
    ],
  ];

  const cpTasks = tasks.filter((t) => !t.isPhase && (t.isCheckpoint || Boolean(t.checkpointDate)));
  for (const t of cpTasks) {
    const cpDate = t.checkpointDate || t.plannedFinish;
    const daysLeft = diffDays(referenceDateIso, cpDate);
    const alertLabel =
      daysLeft < 0
        ? `Quá hạn ${Math.abs(daysLeft)} ngày`
        : daysLeft === 0
          ? 'Hôm nay'
          : daysLeft <= alertWindowDays
            ? `Còn ${daysLeft} ngày (Cận hạn)`
            : `Còn ${daysLeft} ngày`;
    rows.push([
      t.wbs,
      t.title,
      cpDate,
      alertLabel,
      t.checkpointChecked ? 'Đã check' : 'Chưa check',
      `${t.progress}%`,
      t.assignee,
      t.googleCalendarEventId || 'Chưa đồng bộ',
    ]);
  }

  return rows;
}

export function calendarEventsToCheckpointTasks(
  events: { id: string; summary: string; start: string; end?: string }[],
  existingTasks: TimelineTask[],
  projectId: string,
  ownerId: string,
  defaultAssignee: string,
  activeSprint: string
): TimelineTask[] {
  const linkedEventIds = new Set(
    existingTasks.map((t) => t.googleCalendarEventId).filter(Boolean)
  );
  const firstPhase = existingTasks.find((t) => t.isPhase);
  const created: TimelineTask[] = [];

  events.forEach((ev, idx) => {
    if (!ev.id || !ev.start || linkedEventIds.has(ev.id)) return;
    const cleanTitle = ev.summary.replace(/^\[CP Check\]\s*/i, '').trim() || 'Sự kiện Google Calendar';
    const startIso = ev.start.slice(0, 10);
    const finishIso = ev.end && ev.end >= startIso ? ev.end.slice(0, 10) : startIso;
    created.push({
      id: `cal_${Date.now()}_${idx}`,
      projectId,
      ownerId,
      wbs: 'CP',
      title: cleanTitle.slice(0, 160),
      phaseColor: firstPhase?.phaseColor || 'indigo',
      parentId: firstPhase?.id || '',
      isPhase: false,
      isCheckpoint: true,
      checkpointDate: startIso,
      checkpointChecked: false,
      plannedStart: startIso,
      plannedFinish: finishIso,
      progress: 0,
      assignee: (defaultAssignee || 'Chưa giao').slice(0, 80),
      sprint: activeSprint.slice(0, 40),
      agileStatus: 'cp_review',
      storyPoints: 2,
      predecessorIds: [],
      googleCalendarEventId: ev.id.slice(0, 160),
      orderIndex: existingTasks.length + created.length,
    });
  });

  return created;
}

export function createEmptyProject(
  ownerId = 'local-workspace',
  projectName = 'OPM Tracking Workspace'
): {
  project: ProjectConfig;
  tasks: TimelineTask[];
} {
  return {
    project: {
      id: 'opm-project-main',
      ownerId,
      name: projectName,
      description: 'Theo dõi tiến độ dự án thực tế, mốc Checkpoint và đồng bộ Google Workspace.',
      activeSprint: 'Sprint 1',
      checkpointAlertDays: 14,
      linkedSheetId: '',
      linkedSheetName: '',
      linkedSheetRange: 'A1:M100',
      lastSyncedAt: '',
    },
    tasks: [],
  };
}

export const STATUS_LABELS_VI: Record<AgileStatus, string> = {
  backlog: 'Chưa bắt đầu',
  in_progress: 'Đang thực hiện',
  cp_review: 'Chờ duyệt CP',
  delayed: 'Trì hoãn',
  done: 'Hoàn thành',
};

function escapeCsvCell(value: string): string {
  // Prevent spreadsheet formula injection when a CSV is opened in Excel/Sheets.
  const safeValue = /^[\\t\\r\\n ]*[=+@-]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

export function tasksToCsvString(tasks: TimelineTask[]): string {
  const header = [
    'Status',
    'WBS',
    'Mã đầu mục',
    'Bộ phận',
    'Đầu mục',
    'Phụ trách',
    'Action / Tình trạng mới nhất',
    'Ngày Checkpoint',
    'Nhãn CP',
    'Link Google Sheet',
    'Tên hiển thị Sheet',
    'Tiến độ (%)',
    'Priority',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const t of tasks) {
    if (t.isPhase) continue;
    const statusText = STATUS_LABELS_VI[t.agileStatus] || t.agileStatus;
    const cpDate = t.checkpointDate || (t.isCheckpoint ? t.plannedFinish : '');
    const latestAction = t.actionHistory?.[0] || '';
    lines.push(
      [
        statusText,
        t.wbs,
        t.taskCode || '',
        t.department || '',
        t.title,
        t.assignee,
        latestAction,
        cpDate,
        t.cpLabel || '',
        t.googleSheetUrl || '',
        t.googleSheetLabel || '',
        `${t.progress}%`,
        t.priority || 'P2',
      ]
        .map((v) => escapeCsvCell(String(v)))
        .join(',')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}

