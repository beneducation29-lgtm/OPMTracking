import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  CalendarClock,
  Check,
  FileSpreadsheet,
  GanttChartSquare,
  LogOut,
  Moon,
  Pencil,
  Sun,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
const factoryHero = new URL('./assets/images/welcome_factory_isometric_1796831774984.jpg', import.meta.url).href;
import { LanguageProvider, Localized, translateText, useLanguage } from './utils/i18n';
const GanttWorkspace = lazy(() => import('./components/GanttWorkspace').then((m) => ({ default: m.GanttWorkspace })));
const DashboardView = lazy(() => import('./components/DashboardView').then((m) => ({ default: m.DashboardView })));
const CheckpointCalendarView = lazy(() => import('./components/CheckpointCalendarView').then((m) => ({ default: m.CheckpointCalendarView })));
const ReportsAndSheetsView = lazy(() => import('./components/ReportsAndSheetsView').then((m) => ({ default: m.ReportsAndSheetsView })));
const TaskModalDrawer = lazy(() => import('./components/TaskModalDrawer').then((m) => ({ default: m.TaskModalDrawer })));
const CheckpointAlertModal = lazy(() => import('./components/CheckpointAlertModal').then((m) => ({ default: m.CheckpointAlertModal })));
const WelcomeScreen = lazy(() => import('./components/WelcomeScreen').then((m) => ({ default: m.WelcomeScreen })));
import {
  ConfirmActionModal,
  type ConfirmActionConfig,
} from './components/ConfirmActionModal';
import {
  calendarEventsToCheckpointTasks,
  checkpointsToSheetRows,
  computeParentPhaseRollups,
  computeRealProjectReport,
  computeTimelineMetrics,
  createEmptyProject,
  diffDays,
  formatIsoDate,
  generateWbsNumbers,
  getCheckpointAlerts,
  normalizeGoogleSheetUrl,
  parseIsoDate,
  parseSheetRowsToTasks,
  reportToSheetRows,
  tasksToCsvString,
  tasksToSheetRows,
  type AgileStatus,
  type AutoReport,
  type ProjectConfig,
  type RiskAssessment,
  type TimelineTask,
  type TaskPriority,
} from './utils/timeline';
import { exportProjectToExcel } from './utils/excelExport';
import {
  auth,
  clearProjectWorkspaceData,
  deleteTaskFromFirestore,
  loadProjectDetails,
  loadUserProjects,
  saveProjectAndTasksToFirestore,
  saveReportToFirestore,
  saveRiskAssessmentsToFirestore,
  saveSingleTaskToFirestore,
  signInWithGoogleWorkspace,
  signOutGoogle,
  subscribeAuth,
  testFirestoreConnection,
} from './services/firebase';
import {
  createCheckpointCalendarEvent,
  createGoogleTask,
  createLinkedSpreadsheet,
  deleteCheckpointCalendarEvent,
  ensureAndWriteSheetTab,
  listCalendarEvents,
  readSheetValues,
  toggleGoogleTaskCompletion,
  updateCheckpointCalendarEvent,
  writeSheetValues,
  type GoogleCalendarEventItem,
  type GoogleTaskItem,
} from './services/workspaceApi';

type ActiveTab = 'gantt' | 'dashboard' | 'calendar' | 'reports';

const LOCAL_STORAGE_KEY = 'opm_tracking_workspace_v1';
const THEME_STORAGE_KEY = 'opm_tracking_theme_v1';
const CP_ACK_STORAGE_KEY = 'opm_tracking_ack_cp_sig_v1';

async function readApiResponse<T>(response: Response, fallbackMessage: string): Promise<T> {
  const raw = await response.text();
  let payload: unknown;
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    const hint = raw.trim().startsWith('<')
      ? 'Máy chủ trả về trang HTML thay vì JSON. Có thể API route chưa được triển khai đúng.'
      : 'Máy chủ trả về dữ liệu không đúng định dạng JSON.';
    throw new Error(`${fallbackMessage} (HTTP ${response.status}). ${hint}`);
  }
  if (!response.ok) {
    const body = payload as { error?: string; message?: string };
    throw new Error(body.error || body.message || `${fallbackMessage} (HTTP ${response.status})`);
  }
  return payload as T;
}

function loadAcknowledgedCpSig(): string {
  try {
    return sessionStorage.getItem(CP_ACK_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthRange(iso: string): { startIso: string; endIso: string } {
  const dt = parseIsoDate(iso);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth();
  return {
    startIso: formatIsoDate(new Date(Date.UTC(y, m, 1))),
    endIso: formatIsoDate(new Date(Date.UTC(y, m + 1, 0))),
  };
}

function loadLocalFallbackState(): {
  project: ProjectConfig;
  tasks: TimelineTask[];
  risks: Record<string, RiskAssessment>;
  reports: AutoReport[];
} {
  // Workspace content is private account data. Never hydrate it from browser
  // storage before Firebase Authentication has confirmed the current user.
  const empty = createEmptyProject();
  return { ...empty, risks: {}, reports: [] };
}

function GoogleSignInButton({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="gsi-material-button"
    >
      <div className="gsi-material-button-state" />
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span className="gsi-material-button-contents">
          {loading ? 'Đang kết nối...' : 'Sign in with Google'}
        </span>
      </div>
    </button>
  );
}

function WorkspaceApp() {
  const { language, setLanguage } = useLanguage();
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => getTodayIso());

  useEffect(() => {
    const refreshReferenceDate = () => setReferenceDateIso(getTodayIso());
    const intervalId = window.setInterval(refreshReferenceDate, 60_000);
    window.addEventListener('focus', refreshReferenceDate);
    document.addEventListener('visibilitychange', refreshReferenceDate);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshReferenceDate);
      document.removeEventListener('visibilitychange', refreshReferenceDate);
    };
  }, []);
  const initial = useMemo(() => loadLocalFallbackState(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('gantt');
  const [project, setProject] = useState<ProjectConfig>(initial.project);
  const [tasks, setTasks] = useState<TimelineTask[]>(initial.tasks);
  const [risks, setRisks] = useState<Record<string, RiskAssessment>>(initial.risks);
  const [reports, setReports] = useState<AutoReport[]>(initial.reports);

  const [editingProjectMeta, setEditingProjectMeta] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState(initial.project.name);
  const [projectSprintDraft, setProjectSprintDraft] = useState(initial.project.activeSprint);

  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [calendarId, setCalendarId] = useState('primary');
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [calendarLastSyncedAt, setCalendarLastSyncedAt] = useState('');

  const [editingTask, setEditingTask] = useState<TimelineTask | null>(null);
  const [isNewTask, setIsNewTask] = useState(false);

  const [isPredictingRisks, setIsPredictingRisks] = useState(false);
  const [aiRiskError, setAiRiskError] = useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadInitialTheme());
  const [ganttPhaseFilter, setGanttPhaseFilter] = useState<string>('ALL');
  const [enteredWorkspace, setEnteredWorkspace] = useState<boolean>(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [showCpAlertModal, setShowCpAlertModal] = useState(false);
  const [acknowledgedCpSig, setAcknowledgedCpSig] = useState<string>(() => loadAcknowledgedCpSig());

  const [confirmConfig, setConfirmConfig] = useState<ConfirmActionConfig | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    setProjectNameDraft(project.name);
    setProjectSprintDraft(project.activeSprint);
  }, [project.name, project.activeSprint]);

  // Workspace records remain in Firestore only; browser storage is reserved
  // for non-sensitive preferences and notification acknowledgement metadata.
  const [isHydratingAccount, setIsHydratingAccount] = useState(false);

  const handleRefreshCalendar = useCallback(
    async (startIso?: string, endIso?: string, targetCalendarId = calendarId) => {
      if (!accessToken) return;
      const fallbackRange = getMonthRange(referenceDateIso);
      const minIso = startIso || fallbackRange.startIso;
      const maxIso = endIso || fallbackRange.endIso;
      setLoadingCalendar(true);
      setCalendarError(null);
      try {
        const items = await listCalendarEvents(
          accessToken,
          minIso,
          maxIso,
          targetCalendarId || 'primary'
        );
        setCalendarEvents(items);
        setCalendarLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setCalendarError(
          err instanceof Error ? err.message : 'Không tải được dữ liệu Google Calendar.'
        );
      } finally {
        setLoadingCalendar(false);
      }
    },
    [accessToken, calendarId, referenceDateIso]
  );

  // Automatically fetch current month Calendar events as soon as accessToken is available
  useEffect(() => {
    if (accessToken) {
      const range = getMonthRange(referenceDateIso);
      void handleRefreshCalendar(range.startIso, range.endIso, calendarId);
    } else {
      setCalendarEvents([]);
      setCalendarLastSyncedAt('');
      setCalendarError(null);
    }
  }, [accessToken, calendarId, referenceDateIso]);

  // Hydrate each Google account independently. Ignore stale async responses
  // when the active account changes while Firestore is still loading.
  useEffect(() => {
    void testFirestoreConnection();
    let authRevision = 0;

    const unsub = subscribeAuth(async (firebaseUser, token) => {
      const revision = ++authRevision;
      setIsAuthReady(true);
      setUser(firebaseUser);
      setAccessToken(token);

      if (!firebaseUser) {
        setIsHydratingAccount(false);
        setEnteredWorkspace(false);
        setProject(createEmptyProject().project);
        setTasks([]);
        setRisks({});
        setReports([]);
        return;
      }

      setIsHydratingAccount(true);
      setEnteredWorkspace(false);
      // Clear every previously rendered/offline value before checking access.
      setProject(createEmptyProject(firebaseUser.uid).project);
      setTasks([]);
      setRisks({});
      setReports([]);

      try {
        const userProjects = await loadUserProjects(firebaseUser.uid);
        if (revision !== authRevision) return;

        if (userProjects.length === 0) {
          // Firestore rules and the API independently enforce the exact
          // two-account allowlist. Create a fresh workspace under this UID only;
          // never copy, reuse, or display another account's records.
          const cleanBase = createEmptyProject(firebaseUser.uid, 'OPM Tracking Workspace');
          const isolatedProject: ProjectConfig = {
            ...cleanBase.project,
            id: `opm-${firebaseUser.uid}`,
            ownerId: firebaseUser.uid,
          };
          await saveProjectAndTasksToFirestore(
            firebaseUser.uid,
            isolatedProject,
            [],
            true
          );
          if (revision !== authRevision) return;

          setProject(isolatedProject);
          setTasks([]);
          setRisks({});
          setReports([]);
          setEnteredWorkspace(true);
          showToast('Đã tạo workspace riêng cho tài khoản Google được cấp quyền.');
          return;
        }

        const p = userProjects[0];
        const details = await loadProjectDetails(p.id);
        if (revision !== authRevision) return;

        setProject(p);
        setTasks(computeParentPhaseRollups(details.tasks));
        setRisks(details.risks);
        setReports(details.reports);
        setEnteredWorkspace(true);
      } catch (err) {
        if (revision === authRevision) {
          console.error('Không thể xác minh quyền hoặc đồng bộ workspace:', err);
          await signOutGoogle();
          setUser(null);
          setAccessToken(null);
          setEnteredWorkspace(false);
          setProject(createEmptyProject().project);
          setTasks([]);
          setRisks({});
          setReports([]);
          showToast('Không thể xác minh quyền truy cập. Workspace đã bị khóa; vui lòng thử lại.');
        }
      } finally {
        if (revision === authRevision) setIsHydratingAccount(false);
      }
    });

    return () => {
      authRevision += 1;
      unsub();
    };
  }, []);

  const cpAlerts = useMemo(
    () => getCheckpointAlerts(tasks, referenceDateIso, project.checkpointAlertDays),
    [tasks, referenceDateIso, project.checkpointAlertDays]
  );

  const urgentAlertSig = useMemo(
    () =>
      cpAlerts
        .filter((a) => a.needsCheck)
        .map((a) => `${a.task.id}:${a.task.checkpointDate || a.task.plannedFinish}:${a.urgency}:${a.daysUntilCp < 0 ? 'overdue' : [0, 1, 2, 3, 7, 14, 30].includes(a.daysUntilCp) ? `T${a.daysUntilCp}` : 'window'}:${a.riskScore || 0}:${a.task.progress}:${a.task.checkpointChecked ? 'checked' : 'open'}`)
        .sort()
        .join('|'),
    [cpAlerts]
  );

  useEffect(() => {
    if (!enteredWorkspace || !urgentAlertSig) return;
    if (!editingTask && urgentAlertSig !== acknowledgedCpSig) {
      setShowCpAlertModal(true);
    }
  }, [enteredWorkspace, urgentAlertSig, acknowledgedCpSig, editingTask]);

  const handleCloseCpAlertModal = () => {
    if (urgentAlertSig) {
      setAcknowledgedCpSig(urgentAlertSig);
      try {
        sessionStorage.setItem(CP_ACK_STORAGE_KEY, urgentAlertSig);
      } catch {
        // Ignore storage errors
      }
    }
    setShowCpAlertModal(false);
  };

  useEffect(() => {
    if (!enteredWorkspace || !notificationsEnabled || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const today = referenceDateIso;
    const ownerKey = user?.uid || 'offline';
    for (const task of tasks) {
      if (task.isPhase || task.checkpointChecked) continue;
      const cpDate = task.checkpointDate || (task.isCheckpoint ? task.plannedFinish : '');
      if (!cpDate) continue;
      const days = diffDays(today, cpDate);
      if (days > project.checkpointAlertDays) continue;
      const stage = days < 0 ? 'overdue' : days === 0 ? 'due' : [1, 2, 3, 7, 14, 30].includes(days) ? `t${days}` : '';
      if (!stage) continue;
      const dedupeKey = `opm_cp_notification_${ownerKey}_${task.id}_${today}_${stage}`;
      try { if (localStorage.getItem(dedupeKey)) continue; } catch { /* Notifications still work when storage is unavailable. */ }
      const title = translateText(days < 0 ? 'Checkpoint quá hạn' : days === 0 ? 'Checkpoint đến hạn hôm nay' : `Checkpoint còn ${days} ngày`, language);
      const body = language === 'en'
        ? 'Sign in to OPM Tracking to review the checkpoint details.'
        : language === 'zh'
          ? '登录 OPM Tracking 后查看检查点详情。'
          : 'Đăng nhập OPM Tracking để xem chi tiết checkpoint.';
      const notice = new Notification(title, { body, tag: dedupeKey });
      notice.onclick = () => {
        window.focus();
        setShowCpAlertModal(true);
        notice.close();
      };
      try { localStorage.setItem(dedupeKey, '1'); } catch { /* Avoid blocking the reminder when storage is unavailable. */ }
    }
  }, [enteredWorkspace, notificationsEnabled, tasks, referenceDateIso, project.checkpointAlertDays, user?.uid, language]);

  useEffect(() => {
    if (!enteredWorkspace || !notificationsEnabled || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const ownerKey = user?.uid || 'offline';
    for (const alert of cpAlerts) {
      if (!alert.riskReason || !alert.needsCheck || (alert.riskScore || 0) < 25) continue;
      const dedupeKey = `opm_schedule_risk_${ownerKey}_${alert.task.id}_${referenceDateIso}`;
      try { if (localStorage.getItem(dedupeKey)) continue; } catch { /* Notifications remain available without storage. */ }
      const notice = new Notification(
        alert.urgency === 'critical' || alert.urgency === 'overdue' ? 'Cảnh báo nguy cơ trễ nghiêm trọng' : 'Cảnh báo nguy cơ trễ tiến độ',
        { body: language === 'en'
            ? 'Sign in to OPM Tracking to review the schedule risk details.'
            : language === 'zh'
              ? '登录 OPM Tracking 后查看进度风险详情。'
              : 'Đăng nhập OPM Tracking để xem chi tiết nguy cơ trễ tiến độ.', tag: dedupeKey }
      );
      notice.onclick = () => {
        window.focus();
        setShowCpAlertModal(true);
        notice.close();
      };
      try { localStorage.setItem(dedupeKey, '1'); } catch { /* Ignore notification dedupe storage errors. */ }
    }
  }, [enteredWorkspace, notificationsEnabled, cpAlerts, referenceDateIso, user?.uid]);

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Trình duyệt này chưa hỗ trợ thông báo trên màn hình.');
      return;
    }
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    const enabled = permission === 'granted';
    setNotificationsEnabled(enabled);
    showToast(enabled ? 'Đã bật thông báo CP trên màn hình.' : 'Bạn chưa cấp quyền thông báo cho trình duyệt.');
  };

  const metrics = useMemo(
    () => computeTimelineMetrics(tasks, risks, referenceDateIso, project.checkpointAlertDays),
    [tasks, risks, referenceDateIso, project.checkpointAlertDays]
  );

  const realReport = useMemo(
    () => computeRealProjectReport(tasks, referenceDateIso),
    [tasks, referenceDateIso]
  );

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const res = await signInWithGoogleWorkspace();
      // The auth-state listener performs the authorization check and only
      // opens the workspace after an existing owned project is confirmed.
      setAccessToken(res.accessToken);
      setEnteredWorkspace(false);
      showToast('Đã xác thực Google. Đang kiểm tra quyền truy cập OPM...');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (user?.uid) {
      try { localStorage.removeItem(LOCAL_STORAGE_KEY + ':' + user.uid); } catch { /* Ignore browser storage errors. */ }
    }
    await signOutGoogle();
    setUser(null);
    setAccessToken(null);
    setCalendarEvents([]);
    setProject(createEmptyProject().project);
    setTasks([]);
    setRisks({});
    setReports([]);
    setEnteredWorkspace(false);
    showToast('Đã đăng xuất. Dữ liệu tài khoản đã được tách khỏi workspace offline.');
  };

  const handleResetWorkspaceData = () => {
    if (!user) {
      showToast('Vui lòng đăng nhập Google trước khi đặt lại dữ liệu.');
      return;
    }
    setConfirmConfig({
      title: 'Đặt lại dữ liệu workspace?',
      description: 'Thao tác này sẽ xóa các hạng mục Timeline, kết quả phân tích rủi ro AI và báo cáo đã lưu của workspace hiện tại trên tài khoản Google này. Tên dự án và cấu hình workspace được giữ lại. Sự kiện Google Calendar và bảng tính Google Sheets bên ngoài không bị xóa.',
      targetLabel: `${user.email || user.uid} · ${project.name}`,
      confirmText: 'Xóa dữ liệu workspace',
      isDestructive: true,
      onConfirm: async () => {
        await clearProjectWorkspaceData(user.uid, project.id);
        try { localStorage.removeItem(`${LOCAL_STORAGE_KEY}:${user.uid}`); } catch { /* Ignore storage errors */ }
        setTasks([]);
        setRisks({});
        setReports([]);
        setAiRiskError(null);
        setReportError(null);
        setProject((prev) => ({ ...prev, linkedSheetId: '', linkedSheetName: '', lastSyncedAt: '' }));
        setEditingTask(null);
        setShowCpAlertModal(false);
        showToast('Đã đặt lại dữ liệu workspace. Tài khoản và cấu hình dự án vẫn được giữ nguyên.');
      },
    });
  };

  const handleSaveProjectMeta = async () => {
    const cleanName = projectNameDraft.trim().slice(0, 120) || 'OPM Tracking Workspace';
    const cleanSprint = projectSprintDraft.trim().slice(0, 60) || 'Sprint 1';
    const nextProj: ProjectConfig = {
      ...project,
      name: cleanName,
      activeSprint: cleanSprint,
    };
    setProject(nextProj);
    setEditingProjectMeta(false);
    showToast(`Đã cập nhật dự án "${cleanName}" (${cleanSprint})`);
    if (user) {
      try {
        await saveProjectAndTasksToFirestore(user.uid, nextProj, [], false);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleOpenAddTask = (isPhase: boolean, parentPhaseId?: string) => {
    const targetParent = parentPhaseId
      ? tasks.find((t) => t.id === parentPhaseId && t.isPhase)
      : tasks.find((t) => t.isPhase);
    const id = `task_${Date.now()}`;
    const newItem: TimelineTask = {
      id,
      projectId: project.id,
      ownerId: user?.uid || project.ownerId,
      wbs: isPhase ? String(tasks.filter((t) => t.isPhase).length + 1) : '1.x',
      title: '',
      department: isPhase ? 'Tracking' : targetParent?.department || targetParent?.title || '',
      phaseColor: isPhase ? 'indigo' : targetParent?.phaseColor || 'cyan',
      parentId: isPhase ? '' : targetParent?.id || '',
      isPhase,
      isCheckpoint: false,
      checkpointDate: '',
      checkpointChecked: false,
      plannedStart: referenceDateIso,
      plannedFinish: referenceDateIso,
      progress: 0,
      assignee: isPhase
        ? user?.displayName || 'Chưa giao'
        : targetParent?.assignee || user?.displayName || 'Chưa giao',
      sprint: project.activeSprint,
      agileStatus: 'backlog',
      storyPoints: isPhase ? 0 : 3,
      predecessorIds: [],
      orderIndex: tasks.length,
    };
    setIsNewTask(true);
    setEditingTask(newItem);
  };

  const handleQuickCreatePhase = async ({
    title,
    department,
    assignee,
  }: {
    title: string;
    department: string;
    assignee: string;
  }): Promise<TimelineTask> => {
    const id = `phase_${Date.now()}`;
    const phaseCount = tasks.filter((t) => t.isPhase).length;
    const colors: TimelineTask['phaseColor'][] = ['cyan', 'indigo', 'emerald', 'orange', 'slate'];
    const newPhase: TimelineTask = {
      id,
      projectId: project.id,
      ownerId: user?.uid || project.ownerId,
      wbs: String(phaseCount + 1),
      title: title.trim(),
      department: department.trim() || 'Tracking',
      phaseColor: colors[phaseCount % colors.length],
      parentId: '',
      isPhase: true,
      isCheckpoint: false,
      checkpointDate: '',
      checkpointChecked: false,
      plannedStart: referenceDateIso,
      plannedFinish: referenceDateIso,
      progress: 0,
      assignee: assignee.trim() || user?.displayName || 'Chưa giao',
      sprint: project.activeSprint,
      agileStatus: 'backlog',
      storyPoints: 0,
      predecessorIds: [],
      orderIndex: tasks.length,
    };
    const normalized = computeParentPhaseRollups(generateWbsNumbers([...tasks, newPhase]));
    setTasks(normalized);
    const savedPhase = normalized.find((t) => t.id === id) || newPhase;
    if (user) {
      try {
        await saveSingleTaskToFirestore(user.uid, project.id, savedPhase, true);
      } catch (err) {
        console.error(err);
      }
    }
    showToast(`Đã tạo Mục to "${savedPhase.title}"`);
    return savedPhase;
  };

  const handleSaveTask = async (updated: TimelineTask, isNew: boolean) => {
    let nextTasks: TimelineTask[];
    if (isNew) {
      if (updated.parentId && !updated.isPhase) {
        const lastChildIdx = tasks.reduce(
          (acc, t, idx) => (t.id === updated.parentId || t.parentId === updated.parentId ? idx : acc),
          -1
        );
        const copy = [...tasks];
        copy.splice(lastChildIdx + 1, 0, updated);
        nextTasks = copy;
      } else {
        nextTasks = [...tasks, updated];
      }
    } else {
      nextTasks = tasks.map((t) => (t.id === updated.id ? updated : t));
    }

    const normalized = computeParentPhaseRollups(generateWbsNumbers(nextTasks));
    setTasks(normalized);
    setEditingTask(null);
    showToast(isNew ? `Đã thêm "${updated.title}"` : `Đã cập nhật "${updated.title}"`);

    if (user) {
      try {
        await saveSingleTaskToFirestore(
          user.uid,
          project.id,
          normalized.find((t) => t.id === updated.id) || updated,
          isNew
        );
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteTask = (task: TimelineTask) => {
    setConfirmConfig({
      title: 'Xóa hạng mục khỏi Timeline?',
      description: `Bạn sắp xóa "${task.title}" (WBS ${task.wbs}). Thao tác này sẽ cập nhật lại cây WBS và các phụ thuộc liên quan.`,
      targetLabel: `${task.wbs} · ${task.title}`,
      confirmText: 'Xóa hạng mục',
      isDestructive: true,
      onConfirm: async () => {
        const nextTasks = tasks
          .filter((t) => t.id !== task.id && t.parentId !== task.id)
          .map((t) => ({
            ...t,
            predecessorIds: t.predecessorIds.filter((pid) => pid !== task.id),
          }));
        setTasks(computeParentPhaseRollups(generateWbsNumbers(nextTasks)));
        setEditingTask(null);
        if (user) {
          await deleteTaskFromFirestore(project.id, task.id);
        }
        showToast(`Đã xóa "${task.title}"`);
      },
    });
  };

  const handleQuickProgressChange = async (taskId: string, progress: number) => {
    const nextTasks = computeParentPhaseRollups(
      tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              progress,
              agileStatus:
                progress >= 100
                  ? 'done'
                  : t.agileStatus === 'done'
                    ? 'in_progress'
                    : t.agileStatus,
            }
          : t
      )
    );
    setTasks(nextTasks);
    const changed = nextTasks.find((t) => t.id === taskId);
    if (user && changed) {
      await saveSingleTaskToFirestore(user.uid, project.id, changed, false);
    }
  };

  const handleToggleCheckpointChecked = async (taskId: string) => {
    const nextTasks = computeParentPhaseRollups(
      tasks.map((t) =>
        t.id === taskId ? { ...t, checkpointChecked: !t.checkpointChecked } : t
      )
    );
    setTasks(nextTasks);
    const changed = nextTasks.find((t) => t.id === taskId);
    if (changed) {
      showToast(
        changed.checkpointChecked
          ? `Đã xác nhận check CP "${changed.title}"`
          : `Đã bỏ đánh dấu check "${changed.title}"`
      );
      if (user) {
        await saveSingleTaskToFirestore(user.uid, project.id, changed, false);
      }
    }
  };

  const handleCheckAllUrgentCheckpoints = async () => {
    // Only actual checkpoints can be marked as checked. Schedule-risk alerts
    // require an action plan, not a false checkpoint acknowledgement.
    const urgentIds = new Set(
      cpAlerts
        .filter((a) => a.needsCheck && (a.task.isCheckpoint || Boolean(a.task.checkpointDate)))
        .map((a) => a.task.id)
    );
    if (urgentIds.size === 0) return;
    const nextTasks = computeParentPhaseRollups(
      tasks.map((t) => (urgentIds.has(t.id) ? { ...t, checkpointChecked: true } : t))
    );
    setTasks(nextTasks);
    setShowCpAlertModal(false);
    showToast(`Đã xác nhận kiểm tra ${urgentIds.size} mốc Checkpoint sắp đến hạn.`);
    if (user) {
      await saveProjectAndTasksToFirestore(user.uid, project, nextTasks, false);
    }
  };

  const handleChangeTaskPriority = async (taskId: string, priority: TaskPriority) => {
    const nextTasks = tasks.map((task) =>
      task.id === taskId ? { ...task, priority } : task
    );
    setTasks(nextTasks);
    const changed = nextTasks.find((task) => task.id === taskId);
    if (user && changed) {
      try {
        await saveSingleTaskToFirestore(user.uid, project.id, changed, false);
        showToast(`Đã cập nhật ưu tiên ${priority}.`);
      } catch (error) {
        console.error('Không thể lưu mức ưu tiên:', error);
        showToast('Không thể lưu mức ưu tiên. Vui lòng thử lại.');
      }
    }
  };

  const handleMoveAgileStatus = async (taskId: string, status: AgileStatus) => {
    const nextTasks = computeParentPhaseRollups(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        const progress =
          status === 'done'
            ? 100
            : status === 'backlog' && t.progress === 100
              ? 0
              : status === 'in_progress' && t.progress === 0
                ? 25
                : t.progress;
        return { ...t, agileStatus: status, progress };
      })
    );
    setTasks(nextTasks);
    const changed = nextTasks.find((t) => t.id === taskId);
    if (user && changed) {
      await saveSingleTaskToFirestore(user.uid, project.id, changed, false);
    }
  };

  const handleReorderTasks = async (sourceId: string, targetId: string) => {
    if (!user || sourceId === targetId) return;
    const sourceIndex = tasks.findIndex((task) => task.id === sourceId);
    const targetIndex = tasks.findIndex((task) => task.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    let reordered = [...tasks];
    const source = reordered[sourceIndex];
    if (source.isPhase) {
      const block = [source, ...reordered.filter((task) => task.parentId === source.id)];
      reordered = reordered.filter((task) => task.id !== source.id && task.parentId !== source.id);
      const nextTargetIndex = reordered.findIndex((task) => task.id === targetId);
      if (nextTargetIndex < 0) return;
      const target = reordered[nextTargetIndex];
      const targetPhaseId = target.isPhase ? target.id : target.parentId;
      const insertion = targetPhaseId
        ? reordered.findIndex((task) => task.id === targetPhaseId)
        : nextTargetIndex;
      reordered.splice(Math.max(0, insertion), 0, ...block);
    } else {
      reordered.splice(sourceIndex, 1);
      const nextTargetIndex = reordered.findIndex((task) => task.id === targetId);
      if (nextTargetIndex < 0) return;
      const target = reordered[nextTargetIndex];
      const parentId = target.isPhase ? target.id : target.parentId;
      reordered.splice(nextTargetIndex + 1, 0, { ...source, parentId: parentId || '' });
    }

    const indexed = reordered.map((task, index) => ({ ...task, orderIndex: index }));
    const normalized = computeParentPhaseRollups(generateWbsNumbers(indexed));
    setTasks(normalized);
    try {
      await saveProjectAndTasksToFirestore(user.uid, project, normalized, false);
      showToast('Đã cập nhật thứ tự ưu tiên tracking.');
    } catch (error) {
      console.error('Không thể lưu thứ tự tracking:', error);
      showToast('Không thể lưu thứ tự mới. Vui lòng thử lại.');
    }
  };

  const handleAttachTaskSheet = async (taskId: string, rawUrl: string, rawLabel?: string) => {
    const check = normalizeGoogleSheetUrl(rawUrl);
    if (!check.valid) {
      showToast(check.error || 'Link Google Sheet không hợp lệ.');
      return;
    }
    const cleanLabel = (rawLabel || '').trim().slice(0, 80);
    const nextTasks = computeParentPhaseRollups(
      tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              googleSheetUrl: check.url || undefined,
              googleSheetLabel: check.url ? cleanLabel || check.defaultLabel : undefined,
            }
          : t
      )
    );
    setTasks(nextTasks);
    const changed = nextTasks.find((t) => t.id === taskId);
    if (changed) {
      showToast(
        check.url
          ? `Đã đính kèm Google Sheet cho "${changed.title}"`
          : `Đã gỡ link Google Sheet của "${changed.title}"`
      );
      if (user) {
        await saveSingleTaskToFirestore(user.uid, project.id, changed, false);
      }
    }
  };

  const handleRunRiskPrediction = async () => {
    setIsPredictingRisks(true);
    setAiRiskError(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const res = await fetch('/api/ai/predict-risks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          projectName: project.name,
          referenceDate: referenceDateIso,
          tasks,
        }),
      });
      const data = await readApiResponse<{ assessments: RiskAssessment[] }>(
        res,
        'Không thể chạy dự đoán rủi ro AI.'
      );

      const nextRisks: Record<string, RiskAssessment> = { ...risks };
      for (const item of data.assessments as RiskAssessment[]) {
        nextRisks[item.taskId] = item;
      }
      setRisks(nextRisks);
      showToast(`AI đã chấm điểm rủi ro cho ${data.assessments.length} hạng mục.`);

      if (user && Array.isArray(data.assessments)) {
        await saveRiskAssessmentsToFirestore(user.uid, project.id, data.assessments);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối AI Decisions.';
      setAiRiskError(msg);
      showToast(msg);
    } finally {
      setIsPredictingRisks(false);
    }
  };

  const handleGenerateReport = async () => {
    setIsGeneratingReport(true);
    setReportError(null);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const res = await fetch('/api/ai/auto-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          project,
          tasks,
          riskAssessments: risks,
          metrics,
          referenceDate: referenceDateIso,
        }),
      });
      const data = await readApiResponse<{
        title: string;
        executiveSummary: string;
        createdAt?: string;
      }>(res, 'Không thể tạo báo cáo tự động.');

      const newReport: AutoReport = {
        id: `rep_${Date.now()}`,
        projectId: project.id,
        title: data.title,
        executiveSummary: data.executiveSummary,
        completionRate: metrics.overallProgress,
        atRiskCount: metrics.highRiskTasks,
        upcomingCpCount: metrics.upcomingCheckpoints,
        createdAt: data.createdAt || new Date().toISOString(),
      };
      setReports((prev) => [newReport, ...prev]);
      showToast('Đã tạo báo cáo nhận xét AI từ số liệu thực tế.');

      if (user) {
        await saveReportToFirestore(user.uid, project.id, newReport);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tạo báo cáo AI.';
      setReportError(msg);
      showToast(msg);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      await exportProjectToExcel(
        project,
        tasks,
        risks,
        metrics,
        referenceDateIso,
        reports[0]?.executiveSummary,
        realReport,
        calendarEvents.length
      );
      showToast('Đã tải xuống file Excel (.xlsx) với số liệu thực tế.');
    } catch (error) {
      console.error('Không thể xuất Excel:', error);
      showToast('Không thể xuất Excel. Vui lòng thử lại.');
    }
  };

  const handleExportCsv = () => {
    const csv = tasksToCsvString(tasks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `OPM_Tracking_Action_${referenceDateIso}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV bảng Tình trạng & Action.');
  };

  // --- Workspace Mutating Actions (ALL wrapped with ConfirmActionModal) ---
  const handleCreateCalendarReminder = (task: TimelineTask) => {
    if (!accessToken) return;
    const cpDate = task.checkpointDate || task.plannedFinish;
    setConfirmConfig({
      title: 'Tạo sự kiện nhắc Checkpoint trên Google Calendar?',
      description: `Ứng dụng sẽ tạo 1 sự kiện nhắc kiểm tra "${task.title}" vào ngày ${cpDate} (09:00–10:00, nhắc trước 24h & 60p) trên lịch "${calendarId}".`,
      targetLabel: `[CP Check] ${task.wbs} ${task.title} · Ngày ${cpDate}`,
      confirmText: 'Tạo sự kiện Calendar',
      onConfirm: async () => {
        const created = await createCheckpointCalendarEvent(
          accessToken,
          {
            title: `${task.wbs} ${task.title}`,
            description: `Kiểm tra Checkpoint (${project.name}). Phụ trách: ${task.assignee}. Tiến độ: ${task.progress}%.`,
            dateIso: cpDate,
          },
          calendarId
        );
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, googleCalendarEventId: created.id } : t
        );
        setTasks(nextTasks);
        if (user) {
          const updated = nextTasks.find((t) => t.id === task.id);
          if (updated) await saveSingleTaskToFirestore(user.uid, project.id, updated, false);
        }
        const range = getMonthRange(cpDate);
        void handleRefreshCalendar(range.startIso, range.endIso, calendarId);
        showToast(`Đã tạo nhắc lịch Google Calendar cho "${task.title}"`);
      },
    });
  };

  const handleUpdateCalendarReminder = (task: TimelineTask) => {
    if (!accessToken || !task.googleCalendarEventId) return;
    const cpDate = task.checkpointDate || task.plannedFinish;
    setConfirmConfig({
      title: 'Cập nhật sự kiện Checkpoint trên Google Calendar?',
      description: `Cập nhật lại tiêu đề, tiến độ (${task.progress}%) và ngày ${cpDate} cho sự kiện đã liên kết trên lịch "${calendarId}".`,
      targetLabel: `[CP Check] ${task.wbs} ${task.title} · Ngày ${cpDate}`,
      confirmText: 'Cập nhật Google Calendar',
      onConfirm: async () => {
        await updateCheckpointCalendarEvent(
          accessToken,
          task.googleCalendarEventId!,
          {
            title: `${task.wbs} ${task.title}`,
            description: `Kiểm tra Checkpoint (${project.name}). Phụ trách: ${task.assignee}. Tiến độ: ${task.progress}%. Trạng thái check: ${
              task.checkpointChecked ? 'Đã check' : 'Chưa check'
            }.`,
            dateIso: cpDate,
          },
          calendarId
        );
        const range = getMonthRange(cpDate);
        void handleRefreshCalendar(range.startIso, range.endIso, calendarId);
        showToast(`Đã cập nhật Google Calendar cho "${task.title}"`);
      },
    });
  };

  const handleDeleteCalendarReminder = (task: TimelineTask) => {
    if (!accessToken || !task.googleCalendarEventId) return;
    const cpDate = task.checkpointDate || task.plannedFinish;
    setConfirmConfig({
      title: 'Xóa sự kiện khỏi Google Calendar?',
      description: `Sự kiện nhắc Checkpoint "${task.title}" sẽ bị xóa khỏi Google Calendar "${calendarId}" (hạng mục trong OPM Tracking vẫn giữ nguyên).`,
      targetLabel: `${task.wbs} · ${task.title}`,
      confirmText: 'Xóa khỏi Calendar',
      isDestructive: true,
      onConfirm: async () => {
        await deleteCheckpointCalendarEvent(accessToken, task.googleCalendarEventId!, calendarId);
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, googleCalendarEventId: undefined } : t
        );
        setTasks(nextTasks);
        if (user) {
          const updated = nextTasks.find((t) => t.id === task.id);
          if (updated) await saveSingleTaskToFirestore(user.uid, project.id, updated, false);
        }
        const range = getMonthRange(cpDate);
        void handleRefreshCalendar(range.startIso, range.endIso, calendarId);
        showToast(`Đã gỡ lịch Google Calendar của "${task.title}"`);
      },
    });
  };

  const handleSyncAllCheckpointsToCalendar = () => {
    if (!accessToken) return;
    const unsynced = tasks.filter(
      (t) => !t.isPhase && (t.isCheckpoint || Boolean(t.checkpointDate)) && !t.googleCalendarEventId
    );
    if (unsynced.length === 0) {
      showToast('Tất cả Checkpoint đã được đồng bộ với Google Calendar.');
      return;
    }
    setConfirmConfig({
      title: `Đồng bộ ${unsynced.length} Checkpoint lên Google Calendar?`,
      description: `Ứng dụng sẽ lần lượt tạo ${unsynced.length} sự kiện nhắc Checkpoint trên lịch "${calendarId}" của tài khoản Google đang đăng nhập.`,
      targetLabel: unsynced
        .slice(0, 4)
        .map((c) => `${c.wbs} ${c.title}`)
        .join(', '),
      confirmText: `Đồng bộ ${unsynced.length} Checkpoint`,
      onConfirm: async () => {
        const updatedMap = new Map<string, string>();
        for (const cp of unsynced) {
          const cpDate = cp.checkpointDate || cp.plannedFinish;
          const created = await createCheckpointCalendarEvent(
            accessToken,
            {
              title: `${cp.wbs} ${cp.title}`,
              description: `Kiểm tra Checkpoint (${project.name}). Phụ trách: ${cp.assignee}. Tiến độ: ${cp.progress}%.`,
              dateIso: cpDate,
            },
            calendarId
          );
          updatedMap.set(cp.id, created.id);
        }
        const nextTasks = tasks.map((t) =>
          updatedMap.has(t.id) ? { ...t, googleCalendarEventId: updatedMap.get(t.id) } : t
        );
        setTasks(nextTasks);
        if (user) {
          await saveProjectAndTasksToFirestore(user.uid, project, nextTasks, false);
        }
        const range = getMonthRange(referenceDateIso);
        void handleRefreshCalendar(range.startIso, range.endIso, calendarId);
        showToast(`Đã đồng bộ ${unsynced.length} Checkpoint lên Google Calendar.`);
      },
    });
  };

  const handleImportCalendarEvents = async (eventsToImport: GoogleCalendarEventItem[]) => {
    const newCpTasks = calendarEventsToCheckpointTasks(
      eventsToImport,
      tasks,
      project.id,
      user?.uid || project.ownerId,
      user?.displayName || 'Chưa giao',
      project.activeSprint
    );
    if (newCpTasks.length === 0) {
      showToast('Các sự kiện được chọn đã tồn tại trong danh sách Checkpoint.');
      return;
    }
    const merged = computeParentPhaseRollups(generateWbsNumbers([...tasks, ...newCpTasks]));
    setTasks(merged);
    if (user) {
      await saveProjectAndTasksToFirestore(user.uid, project, merged, false);
    }
    showToast(`Đã nhập ${newCpTasks.length} sự kiện Google Calendar thành Checkpoint.`);
  };

  const handlePushToGoogleTasks = (task: TimelineTask, taskListId = '@default') => {
    if (!accessToken) return;
    setConfirmConfig({
      title: 'Tạo công việc mới trên Google Tasks?',
      description: `Ứng dụng sẽ thêm hạng mục "${task.title}" (hạn ${task.plannedFinish}) vào danh sách Google Tasks đã chọn.`,
      targetLabel: `${task.wbs} · ${task.title} (Hạn: ${task.plannedFinish})`,
      confirmText: 'Thêm vào Google Tasks',
      onConfirm: async () => {
        const created = await createGoogleTask(accessToken, taskListId, {
          title: `[${task.wbs}] ${task.title}`,
          notes: `Dự án: ${project.name} | Sprint: ${task.sprint} | Phụ trách: ${task.assignee}`,
          dueIso: task.checkpointDate || task.plannedFinish,
        });
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, googleTaskId: created.id } : t
        );
        setTasks(nextTasks);
        if (user) {
          const updated = nextTasks.find((t) => t.id === task.id);
          if (updated) await saveSingleTaskToFirestore(user.uid, project.id, updated, false);
        }
        showToast(`Đã đẩy "${task.title}" sang Google Tasks`);
      },
    });
  };

  const handleToggleGoogleTaskDone = (taskListId: string, googleTask: GoogleTaskItem) => {
    if (!accessToken) return;
    const willComplete = googleTask.status !== 'completed';
    setConfirmConfig({
      title: 'Cập nhật trạng thái trên Google Tasks?',
      description: `Bạn có chắc muốn đánh dấu "${googleTask.title}" là ${
        willComplete ? 'Hoàn thành' : 'Cần làm'
      } trên Google Tasks không?`,
      targetLabel: googleTask.title,
      confirmText: 'Cập nhật Google Task',
      onConfirm: async () => {
        await toggleGoogleTaskCompletion(accessToken, taskListId, googleTask.id, willComplete);
        showToast(`Đã cập nhật Google Task "${googleTask.title}"`);
      },
    });
  };

  const handleImportFromSheet = async (
    spreadsheetId: string,
    sheetTitle: string,
    tabName: string
  ) => {
    if (!accessToken) return;
    try {
      const rows = await readSheetValues(accessToken, spreadsheetId, tabName);
      const imported = parseSheetRowsToTasks(
        rows,
        project.id,
        user?.uid || project.ownerId,
        referenceDateIso
      );
      if (imported.length === 0) {
        showToast(`Tab "${tabName}" không có dòng dữ liệu hợp lệ.`);
        return;
      }
      const normalized = computeParentPhaseRollups(generateWbsNumbers(imported));
      setTasks(normalized);
      const nextProj: ProjectConfig = {
        ...project,
        linkedSheetId: spreadsheetId,
        linkedSheetName: `${sheetTitle} (${tabName})`,
        lastSyncedAt: new Date().toISOString(),
      };
      setProject(nextProj);
      if (user) {
        await saveProjectAndTasksToFirestore(user.uid, nextProj, normalized, false);
      }
      showToast(`Đã nhập ${normalized.length} hạng mục thực tế từ Google Sheet "${sheetTitle}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi đọc Google Sheet.');
    }
  };

  const handlePushToSheet = (spreadsheetId: string, sheetTitle: string, tabName: string) => {
    if (!accessToken) return;
    const rows = tasksToSheetRows(tasks, risks);
    setConfirmConfig({
      title: 'Ghi dữ liệu Timeline lên Google Sheet?',
      description: `Thao tác này sẽ cập nhật ${rows.length} dòng (WBS, tiến độ, ngày Checkpoint và điểm rủi ro AI) vào tab "${tabName}" của bảng tính "${sheetTitle}".`,
      targetLabel: `${sheetTitle} → ${tabName}!A1`,
      confirmText: 'Đồng bộ lên Sheet',
      onConfirm: async () => {
        await writeSheetValues(accessToken, spreadsheetId, tabName, rows);
        const nextProj: ProjectConfig = {
          ...project,
          linkedSheetId: spreadsheetId,
          linkedSheetName: `${sheetTitle} (${tabName})`,
          lastSyncedAt: new Date().toISOString(),
        };
        setProject(nextProj);
        if (user) {
          await saveProjectAndTasksToFirestore(user.uid, nextProj, tasks, false);
        }
        showToast(`Đã đồng bộ ${tasks.length} hạng mục lên "${sheetTitle}"`);
      },
    });
  };

  const handleSyncReportTabToSheet = (
    spreadsheetId: string,
    sheetTitle: string,
    reportTabName: string
  ) => {
    if (!accessToken) return;
    const reportRows = reportToSheetRows(
      project,
      metrics,
      realReport,
      calendarEvents.length,
      reports[0]?.executiveSummary
    );
    const cpRows = checkpointsToSheetRows(tasks, referenceDateIso, project.checkpointAlertDays);
    setConfirmConfig({
      title: 'Xuất Báo cáo thực tế & Lịch Checkpoint lên Google Sheet?',
      description: `Ứng dụng sẽ tạo/cập nhật tab "${reportTabName}" và "Lich_Checkpoint_Calendar" trên bảng tính "${sheetTitle}" với số liệu thực tế hiện tại.`,
      targetLabel: `${sheetTitle} → ${reportTabName} & Lich_Checkpoint_Calendar`,
      confirmText: 'Xuất báo cáo lên Sheet',
      onConfirm: async () => {
        await ensureAndWriteSheetTab(accessToken, spreadsheetId, reportTabName, reportRows);
        await ensureAndWriteSheetTab(
          accessToken,
          spreadsheetId,
          'Lich_Checkpoint_Calendar',
          cpRows
        );
        const nextProj: ProjectConfig = {
          ...project,
          linkedSheetId: spreadsheetId,
          linkedSheetName: `${sheetTitle} (${reportTabName})`,
          lastSyncedAt: new Date().toISOString(),
        };
        setProject(nextProj);
        if (user) {
          await saveProjectAndTasksToFirestore(user.uid, nextProj, [], false);
        }
        showToast(`Đã đồng bộ báo cáo thực tế & lịch CP lên "${sheetTitle}"`);
      },
    });
  };

  const handleCreateNewLinkedSheet = (title: string) => {
    if (!accessToken || !title.trim()) return;
    const timelineRows = tasksToSheetRows(tasks, risks);
    const reportRows = reportToSheetRows(
      project,
      metrics,
      realReport,
      calendarEvents.length,
      reports[0]?.executiveSummary
    );
    const cpRows = checkpointsToSheetRows(tasks, referenceDateIso, project.checkpointAlertDays);

    setConfirmConfig({
      title: 'Tạo Google Sheet 3 tab mới trên Google Drive?',
      description: `Ứng dụng sẽ tạo bảng tính "${title.trim()}" gồm 3 tab thực tế: Timeline_WBS (${timelineRows.length} dòng), BaoCao_ThucTe và Lich_Checkpoint_Calendar.`,
      targetLabel: title.trim(),
      confirmText: 'Tạo Google Sheet',
      onConfirm: async () => {
        const meta = await createLinkedSpreadsheet(accessToken, title.trim(), [
          { title: 'Timeline_WBS', rows: timelineRows },
          { title: 'BaoCao_ThucTe', rows: reportRows },
          { title: 'Lich_Checkpoint_Calendar', rows: cpRows },
        ]);
        const nextProj: ProjectConfig = {
          ...project,
          linkedSheetId: meta.spreadsheetId,
          linkedSheetName: `${meta.title} (Timeline_WBS)`,
          lastSyncedAt: new Date().toISOString(),
        };
        setProject(nextProj);
        if (user) {
          await saveProjectAndTasksToFirestore(user.uid, nextProj, tasks, false);
        }
        showToast(`Đã tạo và liên kết Google Sheet "${meta.title}"`);
      },
    });
  };

  const runConfirmedAction = async () => {
    if (!confirmConfig) return;
    setConfirmBusy(true);
    try {
      await confirmConfig.onConfirm();
      setConfirmConfig(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const navItems: { id: ActiveTab; label: string; icon: typeof GanttChartSquare }[] = [
    { id: 'gantt', label: 'Gantt & WBS', icon: GanttChartSquare },
    { id: 'dashboard', label: 'Tổng quan', icon: BarChart3 },
    { id: 'calendar', label: 'Lịch CP', icon: CalendarClock },
    { id: 'reports', label: 'Báo cáo & Sheets', icon: FileSpreadsheet },
  ];

  const urgentCpCount = cpAlerts.filter((a) => a.needsCheck).length;

  if (!isAuthReady || (user && isHydratingAccount)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 text-sm shadow-sm" role="status" aria-live="polite">
          Đang xác thực tài khoản và kiểm tra quyền truy cập workspace...
        </div>
      </div>
    );
  }

  if (!user || !enteredWorkspace) {
    return (
      <Localized>
      <>
        <WelcomeScreen
          loading={isLoggingIn}
          onGoogleLogin={() => void handleGoogleLogin()}
          theme={theme}
          onToggleTheme={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
        />
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-40 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-md shadow-lg max-w-sm"
          >
            {toastMessage}
          </div>
        )}
      </>
      </Localized>
    );
  }

  const linkedProjectSheetUrl = project.linkedSheetId
    ? `https://docs.google.com/spreadsheets/d/${project.linkedSheetId}/edit`
    : '';

  return (
    <Localized>
    <div className="min-h-screen h-screen flex flex-col bg-slate-50/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Bar (Strict 3-Zone Contract) */}
      <header className="h-14 bg-black/95 text-white backdrop-blur-sm border-b border-white/15 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-6 shrink-0">
        {/* Zone 1: Brand Title + Active Project */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-base font-extrabold font-display tracking-tight text-white whitespace-nowrap shrink-0 uppercase">
            OPM Tracking
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
            /
          </span>

          {editingProjectMeta ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <input
                type="text"
                value={projectNameDraft}
                onChange={(e) => setProjectNameDraft(e.target.value)}
                aria-label="Tên dự án"
                className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded w-40 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={projectSprintDraft}
                onChange={(e) => setProjectSprintDraft(e.target.value)}
                aria-label="Sprint hiện tại"
                className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded w-24 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleSaveProjectMeta()}
                aria-label="Lưu tên dự án"
                className="p-1 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingProjectMeta(false)}
                aria-label="Hủy sửa tên dự án"
                className="p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingProjectMeta(true)}
              title="Nhấp để đổi tên dự án & Sprint"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-white/70 hover:text-white truncate max-w-[230px]"
            >
              <span className="truncate">{project.name}</span>
              <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          )}
        </div>

        {/* Zone 2: Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-white text-white'
                    : 'border-transparent text-white/60 hover:text-white'
                }`}
              >
                {item.label}
                {item.id === 'calendar' && urgentCpCount > 0 && (
                  <span className="ml-1.5 font-mono-tabular text-xs text-amber-600 dark:text-amber-400 font-semibold">
                    ({urgentCpCount})
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account / Primary Action */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user && accessToken ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-white/70 hidden lg:inline max-w-[160px] truncate">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Đăng xuất Google"
                title="Đăng xuất Google"
                className="p-2 text-white/70 hover:text-white border border-white/25 hover:border-white/50 rounded-md"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <GoogleSignInButton loading={isLoggingIn} onClick={() => void handleGoogleLogin()} />
          )}
          <button
            type="button"
            onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/25 px-2.5 text-xs font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-blue-200" />}
            <span className="hidden sm:inline">{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
          </button>
          <select
            aria-label="Language / Ngôn ngữ / 语言"
            title="Language / Ngôn ngữ / 语言"
            value={language}
            onChange={(event) => setLanguage(event.target.value as 'vi' | 'en' | 'zh')}
            className="h-8 px-2 text-xs font-semibold bg-black border border-white/25 rounded-md text-white"
          >
            <option value="vi">VN</option>
            <option value="en">EN</option>
            <option value="zh">中文</option>
          </select>
        </div>
      </header>

      {/* Body Layout: Full-Width Main Viewport (no duplicate left sidebar rail) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Main Viewport */}
        <main className="flex-1 min-w-0 overflow-y-auto scroll-smooth bg-[#f7f7f5] dark:bg-slate-950 p-4 lg:p-6">
          <section className="opm-editorial-hero -mx-4 -mt-4 mb-10 lg:-mx-6 lg:-mt-6"
            style={{ backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.98) 0%,rgba(0,0,0,.9) 38%,rgba(0,0,0,.45) 72%,rgba(0,0,0,.2) 100%),linear-gradient(0deg,rgba(0,0,0,.65),transparent 45%),url(${factoryHero})` }}>
            <div className="opm-editorial-inner">
              <div className="opm-editorial-copy">
                <p className="opm-eyebrow"><span /> OPERATION PROJECT MANAGEMENT / LIVE WORKSPACE</p>
                <h1>Kiểm soát<br />mọi cột mốc.</h1>
                <p className="opm-hero-lead">Toàn cảnh dự án. Từng đầu mục công việc. Mọi checkpoint đều trong tầm kiểm soát.</p>
                <p className="opm-hero-description">Không gian điều hành tập trung cho OPM nhà máy: theo dõi tiến độ thực tế, phát hiện rủi ro sớm và chuẩn bị trước mỗi mốc quan trọng.</p>
                <div className="opm-hero-actions"><a href="#opm-workspace-content" className="opm-primary-link">Xem tiến độ dự án <span>↓</span></a><span className="opm-live-label"><i /> WORKSPACE ACTIVE</span></div>
                <div className="opm-hero-stats">
                  <div><strong>{metrics.totalTasks}</strong><span>ĐẦU MỤC</span></div>
                  <div><strong>{metrics.overallProgress}%</strong><span>TIẾN ĐỘ TỔNG</span></div>
                  <div><strong>{metrics.upcomingCheckpoints}</strong><span>CHECKPOINT</span></div>
                  <div><strong>{metrics.highRiskTasks + metrics.overdueOrCriticalCp}</strong><span>RỦI RO CẦN CHÚ Ý</span></div>
                </div>
              </div>
              <div className="opm-hero-foot"><span>OPM TRACKING · {project.name}</span><a href="#opm-workspace-content">CUỘN ĐỂ TIẾP TỤC ↓</a></div>
            </div>
          </section>
          <section id="opm-workspace-content" className="opm-content-intro">
            <div><p className="opm-section-kicker">PROJECT CONTROL / 01</p><h2>{activeTab === 'gantt' ? 'Từ tổng thể đến từng công việc.' : navItems.find((item) => item.id === activeTab)?.label}</h2><p>Theo dõi, cập nhật và kiểm soát tiến độ trên cùng một workspace.</p></div>
            <div className="opm-scroll-cue">SCROLL TO EXPLORE <span>↓</span></div>
          </section>
          <div className="opm-workspace-panel">
          {activeTab === 'gantt' && (
            <GanttWorkspace
              tasks={tasks}
              risks={risks}
              cpAlerts={cpAlerts}
              referenceDateIso={referenceDateIso}
              alertWindowDays={project.checkpointAlertDays}
              theme={theme}
              phaseFilter={ganttPhaseFilter}
              linkedSheetId={project.linkedSheetId}
              linkedSheetName={project.linkedSheetName}
              calendarConnected={Boolean(accessToken)}
              calendarEventsCount={calendarEvents.length}
              onPhaseFilterChange={setGanttPhaseFilter}
              onSelectTask={(t) => {
                setIsNewTask(false);
                setEditingTask(t);
              }}
              onQuickProgressChange={(id, p) => void handleQuickProgressChange(id, p)}
              onChangeTaskStatus={(id, status) => void handleMoveAgileStatus(id, status)}
              onChangeTaskPriority={(id, priority) => void handleChangeTaskPriority(id, priority)}
              onReorderTasks={(sourceId, targetId) => void handleReorderTasks(sourceId, targetId)}
              onToggleCheckpointChecked={(id) => void handleToggleCheckpointChecked(id)}
              onAttachTaskSheet={(id, url, label) => void handleAttachTaskSheet(id, url, label)}
              onAddTask={handleOpenAddTask}
              onAlertWindowChange={(days) =>
                setProject((prev) => ({ ...prev, checkpointAlertDays: days }))
              }
              onOpenCpAlertModal={() => setShowCpAlertModal(true)}
              onResetData={handleResetWorkspaceData}
              onDownloadExcel={handleDownloadExcel}
              onExportCsv={handleExportCsv}
              onJumpToCalendar={() => setActiveTab('calendar')}
              onJumpToSheets={() => setActiveTab('reports')}
              onJumpToDashboard={() => setActiveTab('dashboard')}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              referenceDateIso={referenceDateIso}
              projectTitle={project.name}
              activeSprint={project.activeSprint}
              tasks={tasks}
              risks={risks}
              metrics={metrics}
              cpAlerts={cpAlerts}
              isPredictingRisks={isPredictingRisks}
              aiError={aiRiskError}
              onRunRiskPrediction={() => void handleRunRiskPrediction()}
              onSelectTask={(t) => {
                setIsNewTask(false);
                setEditingTask(t);
              }}
              onToggleCheckpointChecked={(id) => void handleToggleCheckpointChecked(id)}
              onJumpToGantt={(phaseId) => {
                setGanttPhaseFilter(phaseId || 'ALL');
                setActiveTab('gantt');
              }}
              onJumpToCalendar={() => setActiveTab('calendar')}
              onJumpToSheets={() => setActiveTab('reports')}
              onOpenCpAlertModal={() => setShowCpAlertModal(true)}
            />
          )}

          {activeTab === 'calendar' && (
            <CheckpointCalendarView
              tasks={tasks}
              cpAlerts={cpAlerts}
              referenceDateIso={referenceDateIso}
              alertWindowDays={project.checkpointAlertDays}
              user={user}
              accessToken={accessToken}
              calendarId={calendarId}
              calendarEvents={calendarEvents}
              loadingCalendar={loadingCalendar}
              calendarError={calendarError}
              calendarLastSyncedAt={calendarLastSyncedAt}
              onAlertWindowChange={(days) =>
                setProject((prev) => ({ ...prev, checkpointAlertDays: days }))
              }
              onCalendarIdChange={(nextId) => setCalendarId(nextId)}
              onGoogleLogin={() => void handleGoogleLogin()}
              onRefreshCalendar={(s, e) => void handleRefreshCalendar(s, e, calendarId)}
              onSelectTask={(t) => {
                setIsNewTask(false);
                setEditingTask(t);
              }}
              onToggleCheckpointChecked={(id) => void handleToggleCheckpointChecked(id)}
              onCreateCalendarReminder={handleCreateCalendarReminder}
              onUpdateCalendarReminder={handleUpdateCalendarReminder}
              onDeleteCalendarReminder={handleDeleteCalendarReminder}
              onSyncAllCheckpointsToCalendar={handleSyncAllCheckpointsToCalendar}
              onImportCalendarEvents={(evs) => void handleImportCalendarEvents(evs)}
              onJumpToGantt={() => setActiveTab('gantt')}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsAndSheetsView
              project={project}
              tasks={tasks}
              risks={risks}
              metrics={metrics}
              realReport={realReport}
              reports={reports}
              user={user}
              accessToken={accessToken}
              calendarEvents={calendarEvents}
              loadingCalendar={loadingCalendar}
              isGeneratingReport={isGeneratingReport}
              reportError={reportError}
              onGoogleLogin={() => void handleGoogleLogin()}
              onGenerateReport={() => void handleGenerateReport()}
              onDownloadExcel={handleDownloadExcel}
              onImportFromSheet={(id, title, tab) => void handleImportFromSheet(id, title, tab)}
              onPushToSheet={handlePushToSheet}
              onSyncReportTabToSheet={handleSyncReportTabToSheet}
              onCreateNewLinkedSheet={handleCreateNewLinkedSheet}
              onRefreshCalendar={() => void handleRefreshCalendar(undefined, undefined, calendarId)}
              onSyncAllCheckpointsToCalendar={handleSyncAllCheckpointsToCalendar}
              onToggleCheckpointChecked={(id) => void handleToggleCheckpointChecked(id)}
              onSelectTask={(t) => {
                setIsNewTask(false);
                setEditingTask(t);
              }}
              onJumpToGantt={() => setActiveTab('gantt')}
              onJumpToCalendar={() => setActiveTab('calendar')}
            />
          )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        className="md:hidden bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-around py-1.5 shrink-0"
        aria-label="Điều hướng di động"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Task Detail Drawer */}
      <TaskModalDrawer
        task={editingTask}
        allTasks={tasks}
        isNew={isNewTask}
        referenceDateIso={referenceDateIso}
        hasWorkspaceToken={Boolean(accessToken)}
        linkedProjectSheetUrl={linkedProjectSheetUrl}
        linkedProjectSheetName={project.linkedSheetName}
        onClose={() => setEditingTask(null)}
        onSave={(updated, isNew) => void handleSaveTask(updated, isNew)}
        onDelete={handleDeleteTask}
        onQuickCreatePhase={handleQuickCreatePhase}
        onSyncCalendar={handleCreateCalendarReminder}
        onSyncGoogleTask={(t) => handlePushToGoogleTasks(t, '@default')}
      />

      {/* Full-Screen Checkpoint Alert Overlay */}
      <CheckpointAlertModal
        open={showCpAlertModal}
        projectName={project.name}
        referenceDateIso={referenceDateIso}
        alerts={cpAlerts}
        allTasks={tasks}
        alertWindowDays={project.checkpointAlertDays}
        hasWorkspaceToken={Boolean(accessToken)}
        onClose={handleCloseCpAlertModal}
        onToggleCheckpointChecked={(id) => void handleToggleCheckpointChecked(id)}
        onCheckAllUrgent={() => void handleCheckAllUrgentCheckpoints()}
        onSelectTask={(t) => {
          setIsNewTask(false);
          setEditingTask(t);
        }}
        onSyncCalendar={handleCreateCalendarReminder}
        onJumpToCalendar={() => setActiveTab('calendar')}
        onEnableNotifications={() => void handleEnableNotifications()}
        notificationsEnabled={notificationsEnabled}
      />

      {/* User Confirmation Dialog for Workspace/Delete Operations */}
      <ConfirmActionModal
        config={confirmConfig}
        busy={confirmBusy}
        onCancel={() => setConfirmConfig(null)}
        onProceed={() => void runConfirmedAction()}
      />

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-5 right-5 z-40 bg-slate-900 dark:bg-slate-800 text-white border border-transparent dark:border-slate-700 text-xs font-medium px-4 py-2.5 rounded-md shadow-lg max-w-sm"
        >
          {toastMessage}
        </div>
      )}
    </div>
    </Localized>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <Suspense fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500" role="status" aria-live="polite">
            Đang tải chức năng...
          </div>
        }>
          <WorkspaceApp />
        </Suspense>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
