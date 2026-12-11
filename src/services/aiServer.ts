import { GoogleGenAI } from '@google/genai';

const severityLabels = ['Đúng tiến độ', 'Cần theo dõi nhẹ', 'Nguy cơ trễ 1-5 ngày', 'Rủi ro cao / Sắp lỡ CP'];
const actions = ['escalate_dependency', 'fast_track_review', 'monitor_checkpoint', 'reallocate_resources', 'split_sprint_scope'];

function client(decisions = false) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY_MISSING');
  return new GoogleGenAI({
    apiKey,
    ...(decisions ? { apiVersion: 'v1beta' as const, httpOptions: { headers: { 'User-Agent': 'opm-tracking' } } } : {}),
  });
}

function safeTasks(value: unknown): any[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 300) throw new Error('INVALID_TASKS');
  return value.slice(0, 300).map((item: any) => ({
    id: String(item?.id || '').slice(0, 128),
    wbs: String(item?.wbs || '').slice(0, 24),
    title: String(item?.title || '').slice(0, 160),
    plannedStart: String(item?.plannedStart || '').slice(0, 20),
    plannedFinish: String(item?.plannedFinish || '').slice(0, 20),
    progress: Number.isFinite(Number(item?.progress)) ? Math.max(0, Math.min(100, Number(item.progress))) : 0,
    isPhase: item?.isPhase === true,
    isCheckpoint: item?.isCheckpoint === true,
    checkpointDate: String(item?.checkpointDate || '').slice(0, 20),
    checkpointChecked: item?.checkpointChecked === true,
    assignee: String(item?.assignee || '').slice(0, 80),
    sprint: String(item?.sprint || '').slice(0, 40),
    agileStatus: String(item?.agileStatus || 'backlog').slice(0, 24),
    predecessorIds: Array.isArray(item?.predecessorIds) ? item.predecessorIds.slice(0, 10).map(String) : [],
  })).filter((task) => task.id && task.title);
}

function clamp(value: unknown, min: number, max: number, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export async function predictRiskAssessments(body: any) {
  const tasks = safeTasks(body?.tasks);
  const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.referenceDate || '')) ? String(body.referenceDate) : new Date().toISOString().slice(0, 10);
  const targetTasks = tasks.filter((task) => !task.isPhase && task.progress < 100).slice(0, 25);
  if (!targetTasks.length) return { assessments: [], evaluatedAt: new Date().toISOString() };

  const questions: Record<string, any> = {};
  targetTasks.forEach((task, index) => {
    const prefix = `t${index}`;
    const label = `WBS ${task.wbs} "${task.title}" (Start ${task.plannedStart}, Finish ${task.plannedFinish}, Progress ${task.progress}%, CP ${task.checkpointDate || 'None'}, Status ${task.agileStatus})`;
    questions[`${prefix}_miss`] = {
      type: 'noul',
      instructions: `Given reference date ${referenceDate} and the provided predecessor data, is ${label} likely to miss its planned finish or checkpoint?`,
      criteria: {
        true_description: 'Progress is behind elapsed schedule, a predecessor is incomplete/late, or a checkpoint is imminent with low progress.',
        false_description: 'Progress is on pace or ahead of schedule with healthy predecessors and buffer.',
      },
    };
    questions[`${prefix}_severity`] = {
      type: 'score',
      instructions: `Rate schedule delay severity for ${label} relative to ${referenceDate}.`,
      criteria: [
        'On track: progress matches schedule and checkpoints are healthy.',
        'Minor watch: slight buffer erosion, recoverable within current sprint.',
        'Probable slippage: 1 to 5 days delay risk threatening sprint commitment.',
        'Critical blocker: severe lag or blocked dependency with imminent checkpoint miss.',
      ],
    };
    questions[`${prefix}_action`] = {
      type: 'choice',
      instructions: `Choose one effective mitigation action for ${label}.`,
      criteria: {
        escalate_dependency: 'Unblock a delayed upstream predecessor or external dependency.',
        fast_track_review: 'Schedule checkpoint pre-check and stakeholder review.',
        monitor_checkpoint: 'Maintain daily tracking; buffer is sufficient.',
        reallocate_resources: 'Pair engineers or shift sprint capacity.',
        split_sprint_scope: 'Move non-essential subtasks to the next sprint.',
      },
    };
  });

  const result = await client(true).decisions.create({
    model: 'gemini-decision-1',
    input: [{ type: 'text', text: JSON.stringify({
      projectName: String(body?.projectName || 'OPM Project').slice(0, 120),
      referenceDate,
      tasks,
    }) }],
    questions,
  });
  if (!result.answers) throw new Error('AI_EMPTY_RISK_RESULT');

  const evaluatedAt = new Date().toISOString();
  const assessments = targetTasks.map((task, index) => {
    const prefix = `t${index}`;
    const miss = result.answers?.[`${prefix}_miss`];
    const severity = result.answers?.[`${prefix}_severity`];
    const actionAnswer = result.answers?.[`${prefix}_action`];
    const action = actionAnswer?.type === 'choice' ? String(actionAnswer.choice) : 'monitor_checkpoint';
    const severityScore = clamp(severity?.type === 'score' ? severity.score : undefined, 0, 3, 1);
    const missProbability = clamp(miss?.type === 'noul' ? miss.noul : undefined, 0, 1, 0.5);
    const confidenceValue = miss?.type === 'noul'
      ? miss.confidence
      : severity?.type === 'score' ? severity.confidence : undefined;
    return {
      taskId: task.id,
      missProbability,
      severityScore,
      severityLabel: severityLabels[Math.round(severityScore)],
      recommendedAction: actions.includes(action) ? action : 'monitor_checkpoint',
      confidence: clamp(confidenceValue, 0, 1, 0.5),
      evaluatedAt,
    };
  });
  return { assessments, evaluatedAt };
}

export async function generateAiProjectReport(body: any) {
  const project = body?.project;
  if (!project || typeof project !== 'object') throw new Error('INVALID_REPORT_INPUT');
  const tasks = safeTasks(body?.tasks);
  const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.referenceDate || '')) ? String(body.referenceDate) : new Date().toISOString().slice(0, 10);
  const interaction = await client().interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction: 'Bạn là Agile Delivery Lead. Viết báo cáo tiến độ ngắn gọn, thực tế bằng tiếng Việt dựa đúng dữ liệu JSON (không bịa số liệu). Gồm: 1) Tóm tắt Sprint, 2) Checkpoint cần kiểm tra, 3) Rủi ro trễ hạn, 4) Đề xuất hành động.',
    input: JSON.stringify({
      referenceDate,
      project: {
        name: String(project.name || 'OPM Project').slice(0, 120),
        activeSprint: String(project.activeSprint || '').slice(0, 60),
        checkpointAlertDays: clamp(project.checkpointAlertDays, 1, 30, 5),
      },
      metrics: body.metrics && typeof body.metrics === 'object' ? body.metrics : {},
      riskAssessments: body.riskAssessments && typeof body.riskAssessments === 'object' ? body.riskAssessments : {},
      tasks: tasks.map(({ wbs, title, isPhase, isCheckpoint, checkpointDate, checkpointChecked, plannedStart, plannedFinish, progress, assignee, sprint, agileStatus }) => ({
        wbs, title, isPhase, isCheckpoint, checkpointDate, checkpointChecked, plannedStart, plannedFinish, progress, assignee, sprint, agileStatus,
      })),
    }),
  });
  let summary = interaction.output_text || '';
  if (!summary && Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const part of step.content) if (part.type === 'text' && part.text) summary += part.text;
      }
    }
  }
  if (!summary.trim()) throw new Error('AI_EMPTY_REPORT');
  return {
    title: `Báo cáo tiến độ ${String(project.name || 'OPM Project').slice(0, 120)} (${referenceDate})`,
    executiveSummary: summary.trim().slice(0, 4000),
    createdAt: new Date().toISOString(),
  };
}

export function publicAiError(error: unknown) {
  const raw = error instanceof Error ? error.message : '';
  if (raw === 'INVALID_TASKS' || raw === 'INVALID_REPORT_INPUT') return { status: 400, message: 'Dữ liệu gửi lên không hợp lệ hoặc vượt quá giới hạn 300 hạng mục.' };
  if (raw === 'GEMINI_API_KEY_MISSING') return { status: 503, message: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.' };
  if (raw === 'AI_EMPTY_RISK_RESULT' || raw === 'AI_EMPTY_REPORT') return { status: 502, message: 'AI không trả về kết quả hợp lệ. Vui lòng thử lại.' };
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED')) return { status: 403, message: 'Dịch vụ AI chưa được cấp quyền hoặc chưa được cấu hình đầy đủ.' };
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) return { status: 429, message: 'Đã vượt hạn mức AI. Vui lòng thử lại sau.' };
  return { status: 502, message: 'Dịch vụ AI tạm thời không khả dụng.' };
}
