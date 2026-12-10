import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calendarEventsToCheckpointTasks,
  checkpointsToSheetRows,
  computeParentPhaseRollups,
  computeRealProjectReport,
  computeTimelineBounds,
  computeTimelineMetrics,
  createEmptyProject,
  diffDays,
  getCheckpointAlerts,
  normalizeGoogleSheetUrl,
  parseSheetRowsToTasks,
  pushActionHistory,
  reportToSheetRows,
  tasksToCsvString,
  tasksToSheetRows,
  type TimelineTask,
} from './timeline';

function buildFixtureTasks(): TimelineTask[] {
  const base = [
    {
      id: 'phase-1',
      projectId: 'p1',
      ownerId: 'u1',
      wbs: '1',
      title: 'Phase 1',
      phaseColor: 'cyan' as const,
      parentId: '',
      isPhase: true,
      isCheckpoint: false,
      checkpointDate: '',
      checkpointChecked: false,
      plannedStart: '2026-12-01',
      plannedFinish: '2026-12-10',
      progress: 0,
      assignee: 'Team',
      sprint: 'Sprint 1',
      agileStatus: 'in_progress' as const,
      storyPoints: 10,
      predecessorIds: [],
      orderIndex: 0,
    },
    {
      id: 'task-1-1',
      projectId: 'p1',
      ownerId: 'u1',
      wbs: '1.1',
      title: 'Research',
      phaseColor: 'cyan' as const,
      parentId: 'phase-1',
      isPhase: false,
      isCheckpoint: false,
      checkpointDate: '',
      checkpointChecked: false,
      plannedStart: '2026-12-01',
      plannedFinish: '2026-12-03',
      progress: 100,
      assignee: 'An',
      sprint: 'Sprint 1',
      agileStatus: 'done' as const,
      storyPoints: 3,
      predecessorIds: [],
      orderIndex: 1,
    },
    {
      id: 'task-1-2',
      projectId: 'p1',
      ownerId: 'u1',
      wbs: '1.2',
      title: 'API Integration',
      phaseColor: 'cyan' as const,
      parentId: 'phase-1',
      isPhase: false,
      isCheckpoint: false,
      checkpointDate: '',
      checkpointChecked: false,
      plannedStart: '2026-12-04',
      plannedFinish: '2026-12-07',
      progress: 40,
      assignee: 'Binh',
      sprint: 'Sprint 1',
      agileStatus: 'in_progress' as const,
      storyPoints: 5,
      predecessorIds: ['task-1-1'],
      orderIndex: 2,
    },
    {
      id: 'cp-1',
      projectId: 'p1',
      ownerId: 'u1',
      wbs: '1.3',
      title: 'CP1: Sign-off',
      phaseColor: 'cyan' as const,
      parentId: 'phase-1',
      isPhase: false,
      isCheckpoint: true,
      checkpointDate: '2026-12-10',
      checkpointChecked: false,
      plannedStart: '2026-12-10',
      plannedFinish: '2026-12-10',
      progress: 20,
      assignee: 'An',
      sprint: 'Sprint 1',
      agileStatus: 'cp_review' as const,
      storyPoints: 2,
      predecessorIds: ['task-1-2'],
      googleCalendarEventId: 'gcal_evt_1',
      orderIndex: 3,
    },
    {
      id: 'cp-2',
      projectId: 'p1',
      ownerId: 'u1',
      wbs: '1.4',
      title: 'CP2: Release Review',
      phaseColor: 'cyan' as const,
      parentId: 'phase-1',
      isPhase: false,
      isCheckpoint: true,
      checkpointDate: '2026-12-13',
      checkpointChecked: false,
      plannedStart: '2026-12-13',
      plannedFinish: '2026-12-13',
      progress: 0,
      assignee: 'Binh',
      sprint: 'Sprint 1',
      agileStatus: 'backlog' as const,
      storyPoints: 3,
      predecessorIds: ['cp-1'],
      orderIndex: 4,
    },
  ];
  return computeParentPhaseRollups(base);
}

test('diffDays computes exact UTC day delta', () => {
  assert.equal(diffDays('2026-12-09', '2026-12-14'), 5);
  assert.equal(diffDays('2026-12-09', '2026-12-07'), -2);
});

test('createEmptyProject initializes zero fake tasks', () => {
  const empty = createEmptyProject('u1', 'OPM Tracking Workspace');
  assert.equal(empty.project.name, 'OPM Tracking Workspace');
  assert.equal(empty.tasks.length, 0);
  const metrics = computeTimelineMetrics(empty.tasks, {}, '2026-12-09', 5);
  assert.equal(metrics.overallProgress, 0);
  assert.equal(metrics.totalTasks, 0);
});

test('computeParentPhaseRollups derives phase dates and weighted progress from children', () => {
  const tasks = buildFixtureTasks();
  const updated = tasks.map((t) => (t.id === 'task-1-2' ? { ...t, progress: 100 } : t));
  const rolled = computeParentPhaseRollups(updated);
  const phase1 = rolled.find((t) => t.id === 'phase-1');
  assert.ok(phase1);
  assert.equal(phase1.plannedStart, '2026-12-01');
  assert.equal(phase1.plannedFinish, '2026-12-13');
  assert.ok(phase1.progress > 60);
});

test('getCheckpointAlerts flags upcoming unchecked checkpoints within window', () => {
  const tasks = buildFixtureTasks();
  const alerts = getCheckpointAlerts(tasks, '2026-12-09', 5);
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].task.id, 'cp-1');
  assert.equal(alerts[0].daysUntilCp, 1);
  assert.equal(alerts[0].urgency, 'critical');
  assert.equal(alerts[1].task.id, 'cp-2');
  assert.equal(alerts[1].daysUntilCp, 4);
  assert.equal(alerts[1].urgency, 'warning');
});

test('computeRealProjectReport aggregates overdue, phase, assignee, and Calendar sync metrics', () => {
  const tasks = buildFixtureTasks();
  const report = computeRealProjectReport(tasks, '2026-12-09');
  assert.equal(report.overdueTasksCount, 1); // task-1-2 finished 2026-12-07 < 2026-12-09 at 40%
  assert.equal(report.checkpointsTotal, 2);
  assert.equal(report.checkpointsSyncedCalendar, 1);
  assert.equal(report.phaseBreakdown.length, 1);
  assert.equal(report.phaseBreakdown[0].completedCount, 1);
  assert.equal(report.assigneeBreakdown.length, 2);

  const metrics = computeTimelineMetrics(tasks, {}, '2026-12-09', 5);
  const sheetReport = reportToSheetRows(
    createEmptyProject().project,
    metrics,
    report,
    4
  );
  assert.ok(sheetReport.some((r) => r[0] === 'Hạng mục quá hạn' && r[1] === '1'));
  const cpSheet = checkpointsToSheetRows(tasks, '2026-12-09', 5);
  assert.equal(cpSheet.length, 3);
});

test('calendarEventsToCheckpointTasks imports non-duplicate Google Calendar events', () => {
  const existing = buildFixtureTasks();
  const imported = calendarEventsToCheckpointTasks(
    [
      { id: 'gcal_evt_1', summary: '[CP Check] Duplicate', start: '2026-12-10' },
      { id: 'gcal_evt_new', summary: 'Sprint Demo with Client', start: '2026-12-18' },
    ],
    existing,
    'p1',
    'u1',
    'Ben',
    'Sprint 1'
  );
  assert.equal(imported.length, 1);
  assert.equal(imported[0].title, 'Sprint Demo with Client');
  assert.equal(imported[0].googleCalendarEventId, 'gcal_evt_new');
  assert.equal(imported[0].isCheckpoint, true);
});

test('tasksToSheetRows and parseSheetRowsToTasks round-trip WBS structure', () => {
  const tasks = buildFixtureTasks();
  const rows = tasksToSheetRows(tasks, {});
  assert.equal(rows.length, tasks.length + 1);
  const parsed = parseSheetRowsToTasks(rows, 'p1', 'u1', '2026-12-09');
  assert.equal(parsed.length, tasks.length);
  assert.equal(parsed[0].isPhase, true);
  assert.equal(parsed[3].isCheckpoint, true);
  assert.equal(parsed[3].checkpointDate, '2026-12-10');
});

test('pushActionHistory prepends newest formatted update and ignores blanks', () => {
  const h1 = pushActionHistory(undefined, 'Finding MLB location', '2026-12-09');
  assert.deepEqual(h1, ['12/09: Finding MLB location']);
  const h2 = pushActionHistory(h1, 'Confirmed location with SMT', '2026-12-10');
  assert.equal(h2[0], '12/10: Confirmed location with SMT');
  assert.equal(h2[1], '12/09: Finding MLB location');
  const h3 = pushActionHistory(h2, '   ', '2026-12-11');
  assert.equal(h3.length, 2);
});

test('tasksToCsvString and delayed status reporting work accurately', () => {
  const tasks = buildFixtureTasks().map((t) =>
    t.id === 'task-1-2'
      ? {
          ...t,
          taskCode: 'Lock',
          department: 'SMT',
          cpLabel: 'Finding MLB location',
          actionHistory: ['12/09: Finding MLB location'],
          googleSheetUrl: 'https://docs.google.com/spreadsheets/d/abc123/edit',
          googleSheetLabel: 'SMT Issue Sheet',
          agileStatus: 'delayed' as const,
        }
      : t
  );
  const report = computeRealProjectReport(tasks, '2026-12-09');
  assert.equal(report.statusCounts.delayed, 1);

  const csv = tasksToCsvString(tasks);
  assert.ok(csv.includes('Trì hoãn'));
  assert.ok(csv.includes('Lock'));
  assert.ok(csv.includes('Finding MLB location'));
  assert.ok(csv.includes('12/09: Finding MLB location'));
  assert.ok(csv.includes('https://docs.google.com/spreadsheets/d/abc123/edit'));
  assert.ok(csv.includes('SMT Issue Sheet'));

  const parsed = parseSheetRowsToTasks(tasksToSheetRows(tasks, {}), 'p1', 'u1', '2026-12-09');
  const lockTask = parsed.find((t) => t.taskCode === 'Lock');
  assert.ok(lockTask);
  assert.equal(lockTask.department, 'SMT');
  assert.equal(lockTask.cpLabel, 'Finding MLB location');
  assert.equal(lockTask.actionHistory?.[0], '12/09: Finding MLB location');
  assert.equal(lockTask.googleSheetUrl, 'https://docs.google.com/spreadsheets/d/abc123/edit');
  assert.equal(lockTask.googleSheetLabel, 'SMT Issue Sheet');

  const bounds = computeTimelineBounds(tasks, '2026-12-09');
  assert.ok(bounds.totalDays >= 30);
  assert.equal(diffDays(bounds.startIso, bounds.endIso) + 1, bounds.totalDays);
});

test('normalizeGoogleSheetUrl validates https URLs and rejects unsafe schemes', () => {
  const validSheet = normalizeGoogleSheetUrl('docs.google.com/spreadsheets/d/xyz999/edit#gid=0');
  assert.equal(validSheet.valid, true);
  assert.equal(validSheet.url, 'https://docs.google.com/spreadsheets/d/xyz999/edit#gid=0');
  assert.equal(validSheet.defaultLabel, 'Google Sheet');

  const blank = normalizeGoogleSheetUrl('   ');
  assert.equal(blank.valid, true);
  assert.equal(blank.url, '');

  const unsafe = normalizeGoogleSheetUrl('javascript:alert(1)');
  assert.equal(unsafe.valid, false);

  const httpInsecure = normalizeGoogleSheetUrl('http://docs.google.com/spreadsheets/d/1');
  assert.equal(httpInsecure.valid, false);
});
