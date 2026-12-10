import { useEffect, useState } from 'react';
import { Localized } from '../utils/i18n';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BellPlus,
  Calendar as CalendarIcon,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type {
  AutoReport,
  ProjectConfig,
  RealProjectReport,
  RiskAssessment,
  TimelineMetrics,
  TimelineTask,
} from '../utils/timeline';
import { formatShortDateVi } from '../utils/timeline';
import type {
  DriveFileItem,
  GoogleCalendarEventItem,
  SheetMetadata,
} from '../services/workspaceApi';
import {
  getSpreadsheetMetadata,
  listDriveRecentFiles,
  listDriveSpreadsheets,
  readSheetValues,
} from '../services/workspaceApi';

interface ReportsAndSheetsViewProps {
  project: ProjectConfig;
  tasks: TimelineTask[];
  risks: Record<string, RiskAssessment>;
  metrics: TimelineMetrics;
  realReport: RealProjectReport;
  reports: AutoReport[];
  user: User | null;
  accessToken: string | null;
  calendarEvents: GoogleCalendarEventItem[];
  loadingCalendar: boolean;
  isGeneratingReport: boolean;
  reportError: string | null;
  onGoogleLogin: () => void;
  onGenerateReport: () => void;
  onDownloadExcel: () => void;
  onImportFromSheet: (spreadsheetId: string, sheetTitle: string, tabName: string) => void;
  onPushToSheet: (spreadsheetId: string, sheetTitle: string, tabName: string) => void;
  onSyncReportTabToSheet: (spreadsheetId: string, sheetTitle: string, reportTabName: string) => void;
  onCreateNewLinkedSheet: (title: string) => void;
  onRefreshCalendar: () => void;
  onSyncAllCheckpointsToCalendar: () => void;
  onToggleCheckpointChecked: (taskId: string) => void;
  onSelectTask: (task: TimelineTask) => void;
  onJumpToGantt: () => void;
  onJumpToCalendar: () => void;
}

export function ReportsAndSheetsView({
  project,
  tasks,
  risks,
  metrics,
  realReport,
  reports,
  user,
  accessToken,
  calendarEvents,
  loadingCalendar,
  isGeneratingReport,
  reportError,
  onGoogleLogin,
  onGenerateReport,
  onDownloadExcel,
  onImportFromSheet,
  onPushToSheet,
  onSyncReportTabToSheet,
  onCreateNewLinkedSheet,
  onRefreshCalendar,
  onSyncAllCheckpointsToCalendar,
  onToggleCheckpointChecked,
  onSelectTask,
  onJumpToGantt,
  onJumpToCalendar,
}: ReportsAndSheetsViewProps) {
  const [driveSearch, setDriveSearch] = useState('');
  const [spreadsheets, setSpreadsheets] = useState<DriveFileItem[]>([]);
  const [recentDriveFiles, setRecentDriveFiles] = useState<DriveFileItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const [manualSheetId, setManualSheetId] = useState(project.linkedSheetId || '');
  const [activeSheetMeta, setActiveSheetMeta] = useState<SheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [sheetPreviewRows, setSheetPreviewRows] = useState<string[][]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [newSheetTitle, setNewSheetTitle] = useState(`${project.name} - OPM Tracking`);

  useEffect(() => {
    setNewSheetTitle(`${project.name} - OPM Tracking`);
  }, [project.name]);

  const fetchDriveFiles = async (queryText = '') => {
    if (!accessToken) return;
    setLoadingDrive(true);
    setDriveError(null);
    try {
      const [sheets, recent] = await Promise.all([
        listDriveSpreadsheets(accessToken, queryText),
        listDriveRecentFiles(accessToken),
      ]);
      setSpreadsheets(sheets);
      setRecentDriveFiles(recent);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Không tải được tệp từ Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  useEffect(() => {
    if (accessToken) {
      void fetchDriveFiles();
    }
  }, [accessToken]);

  const loadTabPreview = async (spreadsheetId: string, tabName: string) => {
    if (!accessToken || !spreadsheetId || !tabName) return;
    setLoadingPreview(true);
    try {
      const rows = await readSheetValues(accessToken, spreadsheetId, tabName, 'A1:M8');
      setSheetPreviewRows(rows);
    } catch {
      setSheetPreviewRows([]);
    } finally {
      setLoadingPreview(false);
    }
  };

  const inspectSpreadsheet = async (rawIdOrUrl: string) => {
    if (!accessToken || !rawIdOrUrl.trim()) return;
    setDriveError(null);
    const match = /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/.exec(rawIdOrUrl);
    const id = match ? match[1] : rawIdOrUrl.trim();
    try {
      const meta = await getSpreadsheetMetadata(accessToken, id);
      const firstTab = meta.sheets[0] || '';
      setActiveSheetMeta(meta);
      setManualSheetId(meta.spreadsheetId);
      setSelectedTab(firstTab);
      if (firstTab) {
        void loadTabPreview(meta.spreadsheetId, firstTab);
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Không đọc được thông tin Google Sheet.');
    }
  };

  useEffect(() => {
    if (accessToken && activeSheetMeta && selectedTab) {
      void loadTabPreview(activeSheetMeta.spreadsheetId, selectedTab);
    }
  }, [selectedTab]);

  const checkpointTasks = tasks.filter(
    (t) => !t.isPhase && (t.isCheckpoint || Boolean(t.checkpointDate))
  );
  const taskAttachedSheets = tasks.filter((t) => !t.isPhase && Boolean(t.googleSheetUrl));
  const unsyncedCpCount = realReport.checkpointsTotal - realReport.checkpointsSyncedCalendar;
  const latestReport = reports[0];

  return (
    <Localized>
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Báo cáo số liệu thực tế, Excel &amp; Đồng bộ Google Workspace
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tổng hợp 100% từ dữ liệu công việc thực tế, đồng bộ Google Sheets, Drive &amp; Google Calendar của tài khoản
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onDownloadExcel}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Tải Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={onGenerateReport}
            disabled={isGeneratingReport || tasks.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-55 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {isGeneratingReport ? 'Đang tạo nhận xét AI...' : 'Tạo nhận xét AI'}
          </button>
        </div>
      </div>

      {/* Google Account & Workspace Sync Hub */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Trung tâm đồng bộ tài khoản Google (Sheets · Drive · Calendar)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user && accessToken
                ? `Đang kết nối: ${user.displayName ? `${user.displayName} (${user.email})` : user.email}`
                : user
                  ? `Đã đăng nhập ${user.email} — vui lòng kết nối lại để lấy phiên truy cập Sheets & Calendar`
                  : 'Kết nối tài khoản Google để đồng bộ trực tiếp bảng tính, thư mục Drive và lịch Checkpoint'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {accessToken ? (
              <>
                <button
                  type="button"
                  onClick={onRefreshCalendar}
                  disabled={loadingCalendar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-55"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCalendar ? 'animate-spin' : ''}`} />
                  Làm mới Calendar
                </button>
                <button
                  type="button"
                  disabled={unsyncedCpCount <= 0}
                  onClick={onSyncAllCheckpointsToCalendar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white disabled:opacity-45"
                >
                  <BellPlus className="w-3.5 h-3.5" />
                  Đồng bộ {unsyncedCpCount} CP lên Calendar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onGoogleLogin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                <LogIn className="w-3.5 h-3.5" />
                {user ? 'Kết nối lại Google Workspace' : 'Kết nối Google Account'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-slate-500 dark:text-slate-400">Google Sheets liên kết</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
              {project.linkedSheetName || 'Chưa liên kết Google Sheet'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
              {project.lastSyncedAt
                ? `Đồng bộ: ${project.lastSyncedAt.slice(0, 16).replace('T', ' ')}`
                : 'Chưa phát sinh lần đồng bộ nào'}
            </p>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-slate-500 dark:text-slate-400">Google Drive (Sheets)</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1 font-mono-tabular">
              {accessToken ? `${spreadsheets.length} bảng tính tìm thấy` : 'Chờ kết nối Google'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Cho phép chọn tab, xem trước dòng và đồng bộ 2 chiều
            </p>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-slate-500 dark:text-slate-400">Google Calendar (Tháng này)</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1 font-mono-tabular">
              {accessToken ? `${calendarEvents.length} sự kiện trên lịch` : 'Chờ kết nối Google'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
              Đã đồng bộ lịch: {realReport.checkpointsSyncedCalendar}/{realReport.checkpointsTotal} Checkpoint
            </p>
          </div>
        </div>
      </div>

      {/* Section 1: Real-Data Executive Report */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Báo cáo số liệu thực tế — {project.name} ({project.activeSprint})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            Ngày chốt: {realReport.referenceDateIso}
          </span>
        </div>

        {/* 4 Real KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tiến độ thực tế</p>
            <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {metrics.overallProgress}%
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular mt-1">
              {metrics.completedTasks} / {metrics.totalTasks} hạng mục hoàn tất
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-xs text-slate-500 dark:text-slate-400">Story Points thực tế</p>
            <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {metrics.completedStoryPoints} / {metrics.totalStoryPoints}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
              Đang chạy: {realReport.statusCounts.in_progress} · Trì hoãn: {realReport.statusCounts.delayed} · Chưa BĐ: {realReport.statusCounts.backlog}
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-xs text-slate-500 dark:text-slate-400">Hạng mục quá hạn</p>
            <p
              className={`text-2xl font-semibold font-mono-tabular mt-1 ${
                realReport.overdueTasksCount > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {realReport.overdueTasksCount}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
              Chờ duyệt CP: {realReport.statusCounts.cp_review} · Rủi ro AI cao: {metrics.highRiskTasks}
            </p>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md">
            <p className="text-xs text-slate-500 dark:text-slate-400">Checkpoint &amp; Google Calendar</p>
            <p className="text-2xl font-semibold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
              {realReport.checkpointsChecked} / {realReport.checkpointsTotal}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular mt-1">
              Đã đồng bộ Calendar: {realReport.checkpointsSyncedCalendar} / {realReport.checkpointsTotal}
            </p>
          </div>
        </div>

        {/* Phase Breakdown Table */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
            1. Chi tiết theo Giai đoạn (WBS thực tế)
          </h3>
          {realReport.phaseBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md">
              Chưa có giai đoạn nào trong dự án. Thêm Giai đoạn tại Gantt &amp; WBS hoặc nhập từ Google Sheet để hệ thống tổng hợp số liệu thực tế.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-2 px-3">WBS</th>
                    <th className="py-2 px-3">Giai đoạn</th>
                    <th className="py-2 px-3">Thời gian kế hoạch</th>
                    <th className="py-2 px-3 text-right">Hạng mục</th>
                    <th className="py-2 px-3 text-right">Story Points</th>
                    <th className="py-2 px-3 text-right">Tiến độ</th>
                    <th className="py-2 px-3 text-right">Quá hạn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {realReport.phaseBreakdown.map((ph) => (
                    <tr key={ph.phaseId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2 px-3 font-mono-tabular text-slate-500 dark:text-slate-400">{ph.wbs}</td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{ph.title}</td>
                      <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                        {formatShortDateVi(ph.plannedStart)} – {formatShortDateVi(ph.plannedFinish)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                        {ph.completedCount}/{ph.taskCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">{ph.storyPoints}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {ph.progress}%
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-semibold ${
                          ph.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {ph.overdueCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Assignee & Checkpoint Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
              2. Khối lượng theo Người phụ trách
            </h3>
            {realReport.assigneeBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md">
                Chưa có hạng mục nào được phân công.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                      <th className="py-2 px-3">Phụ trách</th>
                      <th className="py-2 px-3 text-right">Hoàn thành</th>
                      <th className="py-2 px-3 text-right">Pts</th>
                      <th className="py-2 px-3 text-right">Tiến độ TB</th>
                      <th className="py-2 px-3 text-right">CP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {realReport.assigneeBreakdown.map((a) => (
                      <tr key={a.assignee} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{a.assignee}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                          {a.completedCount}/{a.taskCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">{a.storyPoints}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                          {a.avgProgress}%
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-700 dark:text-slate-300">{a.checkpointCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                3. Đối soát Checkpoint &amp; Google Calendar
              </h3>
              <button
                type="button"
                onClick={onJumpToCalendar}
                className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Mở Lịch CP →
              </button>
            </div>
            {checkpointTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md">
                Chưa có Checkpoint nào. Bạn có thể tạo Checkpoint hoặc nhập sự kiện từ tab Lịch CP.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold sticky top-0">
                      <th className="py-2 px-3">Checkpoint</th>
                      <th className="py-2 px-3">Ngày CP</th>
                      <th className="py-2 px-3">Kiểm tra</th>
                      <th className="py-2 px-3">Google Calendar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {checkpointTasks.map((cp) => (
                      <tr key={cp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onSelectTask(cp)}
                            className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left"
                          >
                            {cp.wbs}. {cp.title}
                          </button>
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatShortDateVi(cp.checkpointDate || cp.plannedFinish)}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => onToggleCheckpointChecked(cp.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                              cp.checkpointChecked
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {cp.checkpointChecked ? 'Đã check' : 'Chưa check'}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-[11px]">
                          {cp.googleCalendarEventId ? (
                            <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                              <CalendarIcon className="w-3 h-3" />
                              Đã đồng bộ
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">Chưa lên lịch</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Optional AI Executive Summary */}
        {(reportError || latestReport) && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {reportError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{reportError}</span>
              </div>
            )}
            {latestReport && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{latestReport.title}</span>
                  <span className="font-mono-tabular">
                    {latestReport.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {latestReport.executiveSummary}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Google Sheets & Google Drive Integration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Liên kết &amp; Đồng bộ Google Sheets
              </h2>
            </div>
            {project.linkedSheetId && (
              <span className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400 truncate max-w-[180px]">
                {project.linkedSheetName || project.linkedSheetId}
              </span>
            )}
          </div>

          {!accessToken ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kết nối tài khoản Google để tạo bảng tính 3 tab (Timeline_WBS, BaoCao_ThucTe, Lich_Checkpoint_Calendar), xem trước dữ liệu và đồng bộ 2 chiều.
              </p>
              <button
                type="button"
                onClick={onGoogleLogin}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                <LogIn className="w-3.5 h-3.5" />
                {user ? 'Kết nối lại Google Sheets' : 'Kết nối Google Sheets'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {driveError && (
                <p className="text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded p-2.5">
                  {driveError}
                </p>
              )}

              {/* Create new Google Sheet */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-2.5">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Tạo Google Sheet mới (3 tab: Timeline_WBS, BaoCao_ThucTe, Lich_Checkpoint_Calendar)
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    aria-label="Tên Google Sheet mới"
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => onCreateNewLinkedSheet(newSheetTitle)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tạo &amp; Liên kết
                  </button>
                </div>
              </div>

              {/* Link existing Sheet by URL / ID */}
              <div className="space-y-2">
                <label htmlFor="sheet-url-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Hoặc dán URL / ID Google Sheet có sẵn
                </label>
                <div className="flex gap-2">
                  <input
                    id="sheet-url-input"
                    type="text"
                    value={manualSheetId}
                    onChange={(e) => setManualSheetId(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={() => void inspectSpreadsheet(manualSheetId)}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap shrink-0"
                  >
                    Kiểm tra Sheet
                  </button>
                </div>
              </div>

              {activeSheetMeta && (
                <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-md space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{activeSheetMeta.title}</span>
                    {activeSheetMeta.spreadsheetUrl && (
                      <a
                        href={activeSheetMeta.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Mở Sheet
                      </a>
                    )}
                  </div>

                  <div>
                    <label htmlFor="sheet-tab-select" className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      Chọn tab trong bảng tính
                    </label>
                    <select
                      id="sheet-tab-select"
                      value={selectedTab}
                      onChange={(e) => setSelectedTab(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {activeSheetMeta.sheets.map((tab) => (
                        <option key={tab} value={tab}>
                          {tab}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Live Tab Preview */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Xem trước dữ liệu thật trên tab &ldquo;{selectedTab}&rdquo;
                    </p>
                    {loadingPreview ? (
                      <p className="text-[11px] text-slate-400">Đang đọc dữ liệu từ Google Sheets...</p>
                    ) : sheetPreviewRows.length === 0 ? (
                      <p className="text-[11px] text-slate-400">Tab hiện chưa có dữ liệu.</p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded max-h-40">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <tbody>
                            {sheetPreviewRows.slice(0, 6).map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className={
                                  rIdx === 0
                                    ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700'
                                    : 'border-b border-slate-100 dark:border-slate-800 last:border-b-0'
                                }
                              >
                                {row.slice(0, 6).map((cell, cIdx) => (
                                  <td key={cIdx} className="py-1 px-2 truncate max-w-[120px] text-slate-700 dark:text-slate-300">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onImportFromSheet(
                          activeSheetMeta.spreadsheetId,
                          activeSheetMeta.title,
                          selectedTab
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Nhập dữ liệu từ Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onPushToSheet(
                          activeSheetMeta.spreadsheetId,
                          activeSheetMeta.title,
                          selectedTab
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      <ArrowUpFromLine className="w-3.5 h-3.5" />
                      Ghi Timeline lên tab
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSyncReportTabToSheet(
                          activeSheetMeta.spreadsheetId,
                          activeSheetMeta.title,
                          'BaoCao_ThucTe'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Xuất tab BaoCao_ThucTe
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Google Drive Browser */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chọn bảng tính từ Google Drive
              </h2>
            </div>
          </div>

          {!accessToken ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Khi kết nối Google, danh sách bảng tính và tài liệu dự án thật trên Google Drive của tài khoản sẽ hiển thị tại đây.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="search"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  placeholder="Tìm Google Sheet trên Drive..."
                  aria-label="Tìm Google Sheet trên Google Drive"
                  className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md"
                />
                <button
                  type="button"
                  onClick={() => void fetchDriveFiles(driveSearch)}
                  disabled={loadingDrive}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Search className="w-3.5 h-3.5" />
                  Tìm
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-md">
                {spreadsheets.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 p-4 text-center">
                    {loadingDrive ? 'Đang tải danh sách Drive...' : 'Không tìm thấy Google Sheet nào.'}
                  </p>
                ) : (
                  spreadsheets.map((file) => (
                    <div
                      key={file.id}
                      className="p-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{file.name}</p>
                        <p className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
                          {file.modifiedTime ? file.modifiedTime.slice(0, 10) : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void inspectSpreadsheet(file.id)}
                        className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 rounded hover:bg-blue-100 dark:hover:bg-blue-900/50 shrink-0"
                      >
                        Chọn
                      </button>
                    </div>
                  ))
                )}
              </div>

              {recentDriveFiles.length > 0 && (
                <div className="pt-2">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                    Tệp Drive gần đây ({recentDriveFiles.length})
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {recentDriveFiles.slice(0, 5).map((f) => (
                      <a
                        key={f.id}
                        href={f.webViewLink || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline truncate max-w-[180px]"
                      >
                        {f.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Per-Task Attached Google Sheets Directory */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Link Google Sheet đính kèm theo từng đầu mục ({taskAttachedSheets.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onJumpToGantt}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Chỉnh sửa tại Bảng Tình trạng &amp; Action →
          </button>
        </div>

        {taskAttachedSheets.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            Chưa có đầu mục nào đính kèm link Google Sheet riêng. Bạn có thể bấm &ldquo;+ Đính kèm Sheet&rdquo; ngay trong Bảng Tình trạng &amp; Action từng đầu mục.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-2 px-3">Mã / WBS</th>
                  <th className="py-2 px-3">Đầu mục công việc</th>
                  <th className="py-2 px-3">Phụ trách</th>
                  <th className="py-2 px-3">Google Sheet đính kèm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {taskAttachedSheets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                      {t.taskCode || t.wbs}
                    </td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectTask(t)}
                        className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left"
                      >
                        {t.title}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{t.assignee}</td>
                    <td className="py-2 px-3">
                      <a
                        href={t.googleSheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        {t.googleSheetLabel || 'Google Sheet'}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
    </Localized>
  );
}
