import type {
  ProjectConfig,
  RealProjectReport,
  RiskAssessment,
  TimelineMetrics,
  TimelineTask,
} from './timeline';
import { computeRealProjectReport, getCheckpointAlerts } from './timeline';

export async function exportProjectToExcel(
  project: ProjectConfig,
  tasks: TimelineTask[],
  risks: Record<string, RiskAssessment>,
  metrics: TimelineMetrics,
  referenceDateIso: string,
  latestReportSummary?: string,
  realReportOverride?: RealProjectReport,
  calendarEventsCount = 0
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const realReport = realReportOverride ?? computeRealProjectReport(tasks, referenceDateIso);

  // Sheet 1: WBS & Gantt Timeline
  const timelineRows = tasks.map((t) => {
    const risk = risks[t.id];
    return {
      WBS: t.wbs,
      'Tên hạng mục': t.title,
      Loại: t.isPhase ? 'Giai đoạn (Phase)' : t.isCheckpoint ? 'Checkpoint (CP)' : 'Task',
      'Ngày bắt đầu': t.plannedStart,
      'Ngày kết thúc': t.plannedFinish,
      'Tiến độ (%)': t.progress,
      'Ngày Checkpoint': t.checkpointDate || '',
      'Đã check CP': t.checkpointDate ? (t.checkpointChecked ? 'Đã check' : 'Chưa check') : '',
      'Google Calendar Event ID': t.googleCalendarEventId || '',
      'Phụ trách': t.assignee,
      Sprint: t.sprint,
      'Trạng thái Agile': t.agileStatus,
      Priority: t.priority || 'P2',
      'Story Points': t.storyPoints,
      'Google Sheet URL': t.googleSheetUrl || '',
      'Tên Google Sheet': t.googleSheetLabel || '',
      'Xác suất trễ AI (%)': risk ? Math.round(risk.missProbability * 100) : '',
      'Mức rủi ro AI': risk ? risk.severityLabel : '',
      'Khuyến nghị AI': risk ? risk.recommendedAction : '',
    };
  });
  const wsTimeline = XLSX.utils.json_to_sheet(
    timelineRows.length > 0
      ? timelineRows
      : [{ Thông_báo: 'Chưa có hạng mục nào trong dự án OPM Tracking.' }]
  );
  wsTimeline['!cols'] = [
    { wch: 8 },
    { wch: 32 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
    { wch: 20 },
    { wch: 12 },
    { wch: 15 },
    { wch: 13 },
    { wch: 42 },
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 24 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTimeline, 'Timeline_WBS');

  // Sheet 2: Checkpoint Alerts & Calendar Sync Matrix
  const alerts = getCheckpointAlerts(tasks, referenceDateIso, project.checkpointAlertDays);
  const cpRows = alerts.map((a) => ({
    WBS: a.task.wbs,
    'Checkpoint / Hạng mục': a.task.title,
    'Ngày Checkpoint': a.task.checkpointDate || a.task.plannedFinish,
    'Số ngày còn lại': a.daysUntilCp,
    'Mức độ cảnh báo': a.urgency,
    'Trạng thái kiểm tra': a.needsCheck ? 'Cần check ngay' : 'Đã check',
    'Đồng bộ Google Calendar': a.task.googleCalendarEventId ? 'Đã đồng bộ' : 'Chưa đồng bộ',
    'Tiến độ (%)': a.task.progress,
    'Người phụ trách': a.task.assignee,
    'Xác suất trễ AI (%)': risks[a.task.id] ? Math.round(risks[a.task.id].missProbability * 100) : '',
  }));
  const wsCp = XLSX.utils.json_to_sheet(
    cpRows.length > 0
      ? cpRows
      : [{ Thông_báo: 'Không có checkpoint nào sắp đến hạn trong cửa sổ cảnh báo.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsCp, 'Checkpoint_Alerts');

  // Sheet 3: Real Summary Report + Phase Breakdown
  const summaryRows: Record<string, string | number>[] = [
    { 'Chỉ số': 'Hệ thống', 'Giá trị': 'OPM Tracking' },
    { 'Chỉ số': 'Tên dự án', 'Giá trị': project.name },
    { 'Chỉ số': 'Sprint hiện tại', 'Giá trị': project.activeSprint },
    { 'Chỉ số': 'Ngày xuất báo cáo', 'Giá trị': referenceDateIso },
    { 'Chỉ số': 'Tiến độ tổng thể thực tế (%)', 'Giá trị': `${metrics.overallProgress}%` },
    { 'Chỉ số': 'Hạng mục hoàn thành', 'Giá trị': `${metrics.completedTasks}/${metrics.totalTasks}` },
    { 'Chỉ số': 'Story Points hoàn thành', 'Giá trị': `${metrics.completedStoryPoints}/${metrics.totalStoryPoints}` },
    { 'Chỉ số': 'Hạng mục quá hạn', 'Giá trị': realReport.overdueTasksCount },
    {
      'Chỉ số': 'Checkpoint đã check / Tổng CP',
      'Giá trị': `${realReport.checkpointsChecked}/${realReport.checkpointsTotal}`,
    },
    {
      'Chỉ số': 'Checkpoint đã đồng bộ Google Calendar',
      'Giá trị': `${realReport.checkpointsSyncedCalendar}/${realReport.checkpointsTotal}`,
    },
    { 'Chỉ số': 'Sự kiện Google Calendar trong tháng', 'Giá trị': calendarEventsCount },
    { 'Chỉ số': 'Hạng mục rủi ro cao (AI)', 'Giá trị': metrics.highRiskTasks },
    { 'Chỉ số': 'Google Sheet liên kết', 'Giá trị': project.linkedSheetName || 'Chưa liên kết' },
    { 'Chỉ số': 'Nhận xét AI gần nhất', 'Giá trị': latestReportSummary || 'Chưa tạo nhận xét AI' },
  ];

  for (const ph of realReport.phaseBreakdown) {
    summaryRows.push({
      'Chỉ số': `Giai đoạn ${ph.wbs}. ${ph.title}`,
      'Giá trị': `${ph.progress}% (${ph.completedCount}/${ph.taskCount} task, ${ph.storyPoints} pts, quá hạn: ${ph.overdueCount})`,
    });
  }

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 74 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary_Report');

  const safeName =
    project.name
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'opm_tracking';
  XLSX.writeFile(wb, `${safeName}_${referenceDateIso}.xlsx`);
}
