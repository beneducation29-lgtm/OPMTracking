import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AutoReport,
  ProjectConfig,
  RiskAssessment,
  TaskPriority,
  TimelineTask,
} from '../utils/timeline';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks',
];

function normalizeTaskPriority(value: unknown): TaskPriority {
  return value === 'P0' || value === 'P1' || value === 'P2' || value === 'P3' ? value : 'P2';
}

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// In-memory access token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeAuth(
  onReady: (user: User | null, accessToken: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      onReady(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onReady(null, null);
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không lấy được token truy cập Google Workspace từ phiên đăng nhập.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogle(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export async function loadUserProjects(uid: string): Promise<ProjectConfig[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        ownerId: String(data.ownerId),
        name: String(data.name),
        description: String(data.description ?? ''),
        activeSprint: String(data.activeSprint ?? 'Sprint 24'),
        checkpointAlertDays: Number(data.checkpointAlertDays ?? 5),
        linkedSheetId: String(data.linkedSheetId ?? ''),
        linkedSheetName: String(data.linkedSheetName ?? ''),
        linkedSheetRange: String(data.linkedSheetRange ?? 'A1:M50'),
        lastSyncedAt: String(data.lastSyncedAt ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadProjectDetails(
  projectId: string
): Promise<{
  tasks: TimelineTask[];
  risks: Record<string, RiskAssessment>;
  reports: AutoReport[];
}> {
  const tasksPath = `projects/${projectId}/tasks`;
  const risksPath = `projects/${projectId}/riskAssessments`;
  const reportsPath = `projects/${projectId}/reports`;

  let tasks: TimelineTask[] = [];
  let risks: Record<string, RiskAssessment> = {};
  let reports: AutoReport[] = [];

  try {
    let taskCursor: QueryDocumentSnapshot | undefined;
    let tasksPage;
    do {
      const tasksQuery = taskCursor
        ? query(collection(db, tasksPath), orderBy('orderIndex', 'asc'), startAfter(taskCursor), limit(150))
        : query(collection(db, tasksPath), orderBy('orderIndex', 'asc'), limit(150));
      tasksPage = await getDocs(tasksQuery);
      tasks.push(...tasksPage.docs.map((d) => {
      const v = d.data();
      return {
        id: String(v.id),
        projectId: String(v.projectId),
        ownerId: String(v.ownerId),
        wbs: String(v.wbs),
        taskCode: v.taskCode ? String(v.taskCode) : undefined,
        department: v.department ? String(v.department) : undefined,
        title: String(v.title),
        phaseColor: v.phaseColor,
        parentId: String(v.parentId ?? ''),
        isPhase: Boolean(v.isPhase),
        isCheckpoint: Boolean(v.isCheckpoint),
        checkpointDate: String(v.checkpointDate ?? ''),
        checkpointChecked: Boolean(v.checkpointChecked),
        cpLabel: v.cpLabel ? String(v.cpLabel) : undefined,
        actionHistory: Array.isArray(v.actionHistory)
          ? v.actionHistory.map(String).slice(0, 30)
          : undefined,
        plannedStart: String(v.plannedStart),
        plannedFinish: String(v.plannedFinish),
        progress: Number(v.progress ?? 0),
        assignee: String(v.assignee ?? ''),
        sprint: String(v.sprint ?? 'Sprint 1'),
        agileStatus: v.agileStatus,
        priority: ['P0', 'P1', 'P2', 'P3'].includes(v.priority) ? v.priority : 'P2',
        storyPoints: Number(v.storyPoints ?? 0),
        predecessorIds: Array.isArray(v.predecessorIds) ? v.predecessorIds.map(String) : [],
        googleTaskId: v.googleTaskId ? String(v.googleTaskId) : undefined,
        googleCalendarEventId: v.googleCalendarEventId
          ? String(v.googleCalendarEventId)
          : undefined,
        googleSheetUrl: v.googleSheetUrl ? String(v.googleSheetUrl) : undefined,
        googleSheetLabel: v.googleSheetLabel ? String(v.googleSheetLabel) : undefined,
        orderIndex: Number(v.orderIndex ?? 0),
      };
      }));
      taskCursor = tasksPage.docs.length === 150
        ? tasksPage.docs[tasksPage.docs.length - 1]
        : undefined;
    } while (taskCursor);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, tasksPath);
  }

  try {
    let riskCursor: QueryDocumentSnapshot | undefined;
    let riskPage;
    do {
      const riskQuery = riskCursor
        ? query(collection(db, risksPath), startAfter(riskCursor), limit(150))
        : query(collection(db, risksPath), limit(150));
      riskPage = await getDocs(riskQuery);
      for (const d of riskPage.docs) {
        const v = d.data();
        risks[d.id] = {
          taskId: String(v.id),
          missProbability: Number(v.missProbability ?? 0),
          severityScore: Number(v.severityScore ?? 0),
          severityLabel: String(v.severityLabel ?? ''),
          recommendedAction: String(v.recommendedAction ?? ''),
          confidence: Number(v.confidence ?? 0),
          evaluatedAt:
            v.evaluatedAt && typeof v.evaluatedAt.toDate === 'function'
              ? v.evaluatedAt.toDate().toISOString()
              : new Date().toISOString(),
        };
      }
      riskCursor = riskPage.docs.length === 150
        ? riskPage.docs[riskPage.docs.length - 1]
        : undefined;
    } while (riskCursor);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, risksPath);
  }

  try {
    const repSnap = await getDocs(
      query(collection(db, reportsPath), orderBy('createdAt', 'desc'), limit(10))
    );
    reports = repSnap.docs.map((d) => {
      const v = d.data();
      return {
        id: String(v.id),
        projectId: String(v.projectId),
        title: String(v.title),
        executiveSummary: String(v.executiveSummary),
        completionRate: Number(v.completionRate ?? 0),
        atRiskCount: Number(v.atRiskCount ?? 0),
        upcomingCpCount: Number(v.upcomingCpCount ?? 0),
        createdAt:
          v.createdAt && typeof v.createdAt.toDate === 'function'
            ? v.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, reportsPath);
  }

  return { tasks, risks, reports };
}

export async function saveProjectAndTasksToFirestore(
  uid: string,
  project: ProjectConfig,
  tasks: TimelineTask[],
  isNewProject: boolean
): Promise<void> {
  const projectPath = `projects/${project.id}`;
  try {
    const projectPayload: Record<string, unknown> = {
      id: project.id,
      ownerId: uid,
      name: project.name.slice(0, 120),
      description: (project.description || '').slice(0, 500),
      activeSprint: project.activeSprint.slice(0, 60),
      checkpointAlertDays: Math.min(30, Math.max(1, project.checkpointAlertDays)),
      linkedSheetId: (project.linkedSheetId || '').slice(0, 180),
      linkedSheetName: (project.linkedSheetName || '').slice(0, 160),
      linkedSheetRange: (project.linkedSheetRange || 'A1:M50').slice(0, 80),
      lastSyncedAt: (project.lastSyncedAt || '').slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (isNewProject) {
      projectPayload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, 'projects', project.id), projectPayload, { merge: !isNewProject });
  } catch (error) {
    handleFirestoreError(
      error,
      isNewProject ? OperationType.CREATE : OperationType.UPDATE,
      projectPath
    );
  }

  if (tasks.length === 0) return;

  const existingIds = new Set<string>();
  if (!isNewProject) {
    try {
      const taskCollection = collection(db, `projects/${project.id}/tasks`);
      let cursor: QueryDocumentSnapshot | undefined;
      let existingPage;
      do {
        const existingQuery = cursor
          ? query(taskCollection, startAfter(cursor), limit(450))
          : query(taskCollection, limit(450));
        existingPage = await getDocs(existingQuery);
        for (const d of existingPage.docs) existingIds.add(d.id);
        cursor = existingPage.docs.length === 450
          ? existingPage.docs[existingPage.docs.length - 1]
          : undefined;
      } while (cursor);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `projects/${project.id}/tasks`);
    }
  }

  // Firestore allows at most 500 writes per batch. Keep headroom for future
  // metadata writes and persist every task instead of silently truncating at 100.
  for (let offset = 0; offset < tasks.length; offset += 450) {
    const batch = writeBatch(db);
    for (const t of tasks.slice(offset, offset + 450)) {
    const taskRef = doc(db, 'projects', project.id, 'tasks', t.id);
    const payload: Record<string, unknown> = {
      id: t.id,
      projectId: project.id,
      ownerId: uid,
      wbs: t.wbs.slice(0, 24),
      title: t.title.slice(0, 160),
      phaseColor: t.phaseColor,
      parentId: (t.parentId || '').slice(0, 128),
      isPhase: Boolean(t.isPhase),
      isCheckpoint: Boolean(t.isCheckpoint),
      checkpointDate: (t.checkpointDate || '').slice(0, 20),
      checkpointChecked: Boolean(t.checkpointChecked),
      plannedStart: t.plannedStart.slice(0, 20),
      plannedFinish: t.plannedFinish.slice(0, 20),
      progress: Math.min(100, Math.max(0, Math.round(t.progress))),
      assignee: (t.assignee || '').slice(0, 80),
      sprint: (t.sprint || 'Sprint 1').slice(0, 40),
      agileStatus: t.agileStatus,
      priority: normalizeTaskPriority(t.priority),
      storyPoints: Math.min(100, Math.max(0, Math.round(t.storyPoints))),
      predecessorIds: (t.predecessorIds || []).slice(0, 10),
      orderIndex: Math.min(10000, Math.max(0, t.orderIndex)),
      updatedAt: serverTimestamp(),
    };
    if (t.taskCode) payload.taskCode = t.taskCode.slice(0, 40);
    if (t.department) payload.department = t.department.slice(0, 80);
    if (t.cpLabel) payload.cpLabel = t.cpLabel.slice(0, 160);
    if (Array.isArray(t.actionHistory) && t.actionHistory.length > 0) {
      payload.actionHistory = t.actionHistory.slice(0, 30).map((s) => s.slice(0, 300));
    }
    if (t.googleTaskId) payload.googleTaskId = t.googleTaskId.slice(0, 160);
    if (t.googleCalendarEventId) {
      payload.googleCalendarEventId = t.googleCalendarEventId.slice(0, 160);
    }
    payload.googleSheetUrl = (t.googleSheetUrl || '').slice(0, 500);
    payload.googleSheetLabel = (t.googleSheetLabel || '').slice(0, 80);
    if (existingIds.has(t.id)) {
      batch.set(taskRef, payload, { merge: true });
    } else {
      payload.createdAt = serverTimestamp();
      batch.set(taskRef, payload);
    }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `projects/${project.id}/tasks`);
    }
  }
}

export async function saveSingleTaskToFirestore(
  uid: string,
  projectId: string,
  task: TimelineTask,
  isNew: boolean
): Promise<void> {
  const path = `projects/${projectId}/tasks/${task.id}`;
  try {
    const ref = doc(db, 'projects', projectId, 'tasks', task.id);
    const existsAlready = isNew ? false : (await getDoc(ref)).exists();
    const shouldCreate = isNew || !existsAlready;
    const payload: Record<string, unknown> = {
      id: task.id,
      projectId,
      ownerId: uid,
      wbs: task.wbs.slice(0, 24),
      title: task.title.slice(0, 160),
      phaseColor: task.phaseColor,
      parentId: (task.parentId || '').slice(0, 128),
      isPhase: Boolean(task.isPhase),
      isCheckpoint: Boolean(task.isCheckpoint),
      checkpointDate: (task.checkpointDate || '').slice(0, 20),
      checkpointChecked: Boolean(task.checkpointChecked),
      plannedStart: task.plannedStart.slice(0, 20),
      plannedFinish: task.plannedFinish.slice(0, 20),
      progress: Math.min(100, Math.max(0, Math.round(task.progress))),
      assignee: (task.assignee || '').slice(0, 80),
      sprint: (task.sprint || 'Sprint 1').slice(0, 40),
      agileStatus: task.agileStatus,
      priority: normalizeTaskPriority(task.priority),
      storyPoints: Math.min(100, Math.max(0, Math.round(task.storyPoints))),
      predecessorIds: (task.predecessorIds || []).slice(0, 10),
      orderIndex: Math.min(10000, Math.max(0, task.orderIndex)),
      updatedAt: serverTimestamp(),
    };
    if (task.taskCode) payload.taskCode = task.taskCode.slice(0, 40);
    if (task.department) payload.department = task.department.slice(0, 80);
    if (task.cpLabel) payload.cpLabel = task.cpLabel.slice(0, 160);
    if (Array.isArray(task.actionHistory) && task.actionHistory.length > 0) {
      payload.actionHistory = task.actionHistory.slice(0, 30).map((s) => s.slice(0, 300));
    }
    if (task.googleTaskId) payload.googleTaskId = task.googleTaskId.slice(0, 160);
    if (task.googleCalendarEventId) {
      payload.googleCalendarEventId = task.googleCalendarEventId.slice(0, 160);
    }
    payload.googleSheetUrl = (task.googleSheetUrl || '').slice(0, 500);
    payload.googleSheetLabel = (task.googleSheetLabel || '').slice(0, 80);
    if (shouldCreate) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload, { merge: !shouldCreate });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTaskFromFirestore(projectId: string, taskId: string): Promise<void> {
  const path = `projects/${projectId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Clears only the signed-in owner's workspace records. The project document,
 * account identity, project settings, and external Google resources are kept.
 */
export async function clearProjectWorkspaceData(uid: string, projectId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Tài khoản đăng nhập đã thay đổi. Vui lòng tải lại workspace trước khi reset.');
  }
  const projectRef = doc(db, 'projects', projectId);
  const projectSnap = await getDoc(projectRef);
  if (!projectSnap.exists() || projectSnap.data().ownerId !== uid) {
    throw new Error('Không tìm thấy workspace thuộc tài khoản Google hiện tại.');
  }
  for (const childCollection of ['tasks', 'riskAssessments', 'reports']) {
    const childRef = collection(db, 'projects', projectId, childCollection);
    let cursor: QueryDocumentSnapshot | undefined;
    let page;
    do {
      const pageQuery = cursor
        ? query(childRef, startAfter(cursor), limit(450))
        : query(childRef, limit(450));
      page = await getDocs(pageQuery);
      if (page.empty) break;
      const batch = writeBatch(db);
      for (const item of page.docs) batch.delete(item.ref);
      cursor = page.docs.length === 450 ? page.docs[page.docs.length - 1] : undefined;
      await batch.commit();
    } while (cursor);
  }
  await setDoc(projectRef, {
    linkedSheetId: '',
    linkedSheetName: '',
    lastSyncedAt: '',
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
export async function saveRiskAssessmentsToFirestore(
  uid: string,
  projectId: string,
  assessments: RiskAssessment[]
): Promise<void> {
  if (assessments.length === 0) return;
  for (let offset = 0; offset < assessments.length; offset += 450) {
    const batch = writeBatch(db);
    for (const r of assessments.slice(offset, offset + 450)) {
      const ref = doc(db, 'projects', projectId, 'riskAssessments', r.taskId);
      batch.set(ref, {
        id: r.taskId,
        projectId,
        ownerId: uid,
        missProbability: r.missProbability,
        severityScore: r.severityScore,
        severityLabel: r.severityLabel.slice(0, 80),
        recommendedAction: r.recommendedAction.slice(0, 60),
        confidence: r.confidence,
        evaluatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}/riskAssessments`);
    }
  }
}

export async function saveReportToFirestore(
  uid: string,
  projectId: string,
  report: AutoReport
): Promise<void> {
  const path = `projects/${projectId}/reports/${report.id}`;
  try {
    await setDoc(doc(db, 'projects', projectId, 'reports', report.id), {
      id: report.id,
      projectId,
      ownerId: uid,
      title: report.title.slice(0, 160),
      executiveSummary: report.executiveSummary.slice(0, 4000),
      completionRate: report.completionRate,
      atRiskCount: report.atRiskCount,
      upcomingCpCount: report.upcomingCpCount,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
