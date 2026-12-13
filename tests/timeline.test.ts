import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatIsoDate,
  getCheckpointAlerts,
  parseIsoDate,
  parseSheetRowsToTasks,
  tasksToCsvString,
  tasksToSheetRows,
  type TimelineTask,
} from '../src/utils/timeline';

function makeTask(overrides: Partial<TimelineTask> = {}): TimelineTask {
  return {
    id: 'task_1',
    projectId: 'project_1',
    ownerId: 'owner_1',
    wbs: '1.1',
    title: 'Replace MLB',
    phaseColor: 'cyan',
    parentId: 'phase_1',
    isPhase: false,
    isCheckpoint: false,
    checkpointDate: '',
    checkpointChecked: false,
    plannedStart: '2026-12-01',
    plannedFinish: '2026-12-20',
    progress: 20,
    assignee: 'Ben',
    sprint: 'Sprint 1',
    agileStatus: 'in_progress',
    priority: 'P2',
    storyPoints: 3,
    predecessorIds: [],
    orderIndex: 0,
    ...overrides,
  };
}

test('parseIsoDate handles valid leap days without local timezone drift', () => {
  assert.equal(formatIsoDate(parseIsoDate('2024-02-29')), '2024-02-29');
});

test('parseIsoDate does not normalize impossible dates into another month', () => {
  const parsed = parseIsoDate('2026-02-30');
  const now = new Date();
  assert.equal(formatIsoDate(parsed), formatIsoDate(new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()
  ))));
});

test('completed non-checkpoint work is not reported as overdue', () => {
  const alerts = getCheckpointAlerts([
    makeTask({ progress: 100, agileStatus: 'done', plannedFinish: '2026-12-01' }),
  ], '2026-12-11', 5);
  assert.equal(alerts.length, 0);
});

test('an incomplete overdue task is surfaced with a transparent risk reason', () => {
  const alerts = getCheckpointAlerts([
    makeTask({ plannedFinish: '2026-12-10', progress: 20 }),
  ], '2026-12-11', 5);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].urgency, 'overdue');
  assert.match(alerts[0].riskReason || '', /quá hạn/i);
  assert.ok((alerts[0].riskScore || 0) >= 55);
});

test('an unchecked checkpoint remains visible after task completion', () => {
  const alerts = getCheckpointAlerts([
    makeTask({
      progress: 100,
      agileStatus: 'done',
      isCheckpoint: true,
      checkpointDate: '2026-12-12',
    }),
  ], '2026-12-11', 5);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].needsCheck, true);
});

test('an overdue checkpoint is classified as overdue even when planned finish is later', () => {
  const alerts = getCheckpointAlerts([
    makeTask({
      isCheckpoint: true,
      checkpointDate: '2026-12-10',
      plannedFinish: '2026-12-20',
      progress: 60,
    }),
  ], '2026-12-11', 7);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].urgency, 'overdue');
  assert.match(alerts[0].riskReason || '', /Checkpoint đã quá hạn/i);
  assert.ok((alerts[0].riskScore || 0) >= 65);
});

test('overdue and critical checkpoint alerts are sorted before warnings', () => {
  const alerts = getCheckpointAlerts([
    makeTask({ id: 'warning', checkpointDate: '2026-12-15', plannedFinish: '2026-12-20' }),
    makeTask({ id: 'overdue', checkpointDate: '2026-12-10', plannedFinish: '2026-12-20' }),
  ], '2026-12-11', 7);
  assert.equal(alerts[0].task.id, 'overdue');
});

test('an overdue checkpoint is classified as overdue even when planned finish is later', () => {
  const alerts = getCheckpointAlerts([
    makeTask({
      isCheckpoint: true,
      checkpointDate: '2026-12-10',
      plannedFinish: '2026-12-20',
      progress: 60,
    }),
  ], '2026-12-11', 7);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].urgency, 'overdue');
  assert.match(alerts[0].riskReason || '', /Checkpoint đã quá hạn/i);
  assert.ok((alerts[0].riskScore || 0) >= 65);
});

test('overdue checkpoint alerts are sorted ahead of upcoming warnings', () => {
  const alerts = getCheckpointAlerts([
    makeTask({ id: 'warning', checkpointDate: '2026-12-15', plannedFinish: '2026-12-20', progress: 50 }),
    makeTask({ id: 'overdue', checkpointDate: '2026-12-10', plannedFinish: '2026-12-20', progress: 60 }),
  ], '2026-12-11', 7);
  assert.equal(alerts[0].task.id, 'overdue');
});

test('priority survives Google Sheets export and import while old rows default to P2', () => {
  const task = makeTask({ priority: 'P0' });
  const rows = tasksToSheetRows([task], {});
  assert.equal(rows[0][rows[0].length - 1], 'Priority');
  assert.equal(rows[1][rows[1].length - 1], 'P0');

  const imported = parseSheetRowsToTasks(rows, 'project_1', 'owner_1', '2026-12-11');
  assert.equal(imported[0].priority, 'P0');

  const legacyRows = rows.map((row) => row.slice(0, -1));
  const legacyImported = parseSheetRowsToTasks(legacyRows, 'project_1', 'owner_1', '2026-12-11');
  assert.equal(legacyImported[0].priority, 'P2');
});

test('priority is included in CSV exports', () => {
  const csv = tasksToCsvString([makeTask({ priority: 'P1' })]);
  assert.match(csv, /Priority/);
  assert.match(csv, /P1/);
});

test('CSV export neutralizes spreadsheet formula payloads', () => {
  for (const title of ['=1+1', '+SUM(A1:A2)', '-1+2', '@SUM(A1:A2)']) {
    const csv = tasksToCsvString([makeTask({ title })]);
    assert.ok(csv.includes(`'${title}`), `expected formula marker for ${title}`);
  }
});
