import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { requireVerifiedFirebaseUser } from './src/services/apiAuth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface IncomingTask {
  id: string;
  wbs: string;
  title: string;
  plannedStart: string;
  plannedFinish: string;
  progress: number;
  isPhase: boolean;
  isCheckpoint: boolean;
  checkpointDate: string;
  checkpointChecked: boolean;
  assignee: string;
  sprint: string;
  agileStatus: string;
  storyPoints: number;
  predecessorIds: string[];
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getStandardClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({ apiKey });
}

const SEVERITY_CRITERIA = [
  'On track: progress matches or exceeds schedule pace and checkpoints are healthy.',
  'Minor watch: slight buffer erosion, easily recoverable within current sprint.',
  'Probable slippage: 1 to 5 days delay risk that threatens sprint commitment.',
  'Critical blocker: severe lag or blocked dependency with imminent checkpoint miss risk.',
];

const SEVERITY_LABELS_VI = [
  'Đúng tiến độ',
  'Cần theo dõi nhẹ',
  'Nguy cơ trễ 1-5 ngày',
  'Rủi ro cao / Sắp lỡ CP',
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Workspace and AI responses must never be stored by shared/browser caches.
  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Authorization');
    next();
  });

  // Public health endpoint intentionally reveals no configuration or secret state.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.post('/api/ai/predict-risks', async (req: Request, res: Response) => {
    const uid = await requireVerifiedFirebaseUser(req, res);
    if (!uid) return;
    try {
      const { projectName, referenceDate, tasks } = req.body as {
        projectName?: string;
        referenceDate?: string;
        tasks?: IncomingTask[];
      };

      if (!Array.isArray(tasks) || tasks.length === 0) {
        res.status(400).json({ error: 'Danh sách hạng mục trống, không thể phân tích rủi ro.' });
        return;
      }

      const decisionsAi = getDecisionsClient();
      const refDate = referenceDate || new Date().toISOString().slice(0, 10);
      const targetTasks = tasks.filter((t) => !t.isPhase && t.progress < 100).slice(0, 25);

      if (targetTasks.length === 0) {
        res.json({ assessments: [], evaluatedAt: new Date().toISOString() });
        return;
      }

      const contextPayload = {
        projectName: projectName || 'Agile Project',
        referenceDate: refDate,
        allTasksSummary: tasks.map((t) => ({
          id: t.id,
          wbs: t.wbs,
          title: t.title,
          plannedStart: t.plannedStart,
          plannedFinish: t.plannedFinish,
          progress: t.progress,
          isCheckpoint: t.isCheckpoint,
          checkpointDate: t.checkpointDate,
          checkpointChecked: t.checkpointChecked,
          sprint: t.sprint,
          agileStatus: t.agileStatus,
          predecessorIds: t.predecessorIds,
        })),
      };

      const questions: Record<string, any> = {};
      targetTasks.forEach((task, index) => {
        const prefix = `t${index}`;
        const taskLabel = `WBS ${task.wbs} "${task.title}" (Start: ${task.plannedStart}, Finish: ${task.plannedFinish}, Progress: ${task.progress}%, CP: ${task.checkpointDate || 'None'}, Status: ${task.agileStatus})`;

        questions[`${prefix}_miss`] = {
          type: 'noul',
          instructions: `Given referenceDate ${refDate} and predecessor progress in the project JSON, is ${taskLabel} likely to miss its plannedFinish or upcoming checkpoint date?`,
          criteria: {
            true_description: 'Progress is behind the elapsed schedule, a predecessor is incomplete/late, or checkpoint is imminent with low progress.',
            false_description: 'Progress is on pace or ahead of schedule with healthy predecessors and buffer.',
          },
        };

        questions[`${prefix}_sev`] = {
          type: 'score',
          instructions: `Rate the schedule delay severity for ${taskLabel} relative to referenceDate ${refDate}.`,
          criteria: SEVERITY_CRITERIA,
        };

        questions[`${prefix}_act`] = {
          type: 'choice',
          instructions: `Choose the single most effective Agile mitigation action for ${taskLabel}.`,
          criteria: {
            escalate_dependency: 'Unblock delayed upstream predecessor or external dependency immediately.',
            fast_track_review: 'Schedule checkpoint pre-check and stakeholder review before CP deadline.',
            monitor_checkpoint: 'Maintain standard daily standup tracking; buffer is sufficient.',
            reallocate_resources: 'Pair engineers or shift sprint capacity to accelerate completion.',
            split_sprint_scope: 'Split non-essential subtasks to next sprint to protect core CP.',
          },
        };
      });

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [{ type: 'text', text: JSON.stringify(contextPayload) }],
        questions,
      });

      if (!result.answers) {
        res.status(502).json({
          error: 'Gemini Decisions API không trả về kết quả phân tích.',
          feedback: result.prompt_feedback ?? null,
        });
        return;
      }

      const evaluatedAt = new Date().toISOString();
      const assessments = targetTasks.map((task, index) => {
        const prefix = `t${index}`;
        const missAns = result.answers?.[`${prefix}_miss`];
        const sevAns = result.answers?.[`${prefix}_sev`];
        const actAns = result.answers?.[`${prefix}_act`];

        const missProbability = missAns?.type === 'noul' ? Number(missAns.noul.toFixed(3)) : 0.5;
        const severityScore = sevAns?.type === 'score' ? Number(sevAns.score.toFixed(2)) : 1;
        const severityBucket = Math.min(3, Math.max(0, Math.round(severityScore)));
        const recommendedAction =
          actAns?.type === 'choice' ? actAns.choice : 'monitor_checkpoint';
        const confidence =
          missAns?.type === 'noul'
            ? Number(missAns.confidence.toFixed(3))
            : sevAns?.type === 'score'
              ? Number(sevAns.confidence.toFixed(3))
              : 0.5;

        return {
          taskId: task.id,
          missProbability,
          severityScore,
          severityLabel: SEVERITY_LABELS_VI[severityBucket],
          recommendedAction,
          confidence,
          evaluatedAt,
        };
      });

      res.json({ assessments, evaluatedAt });
    } catch (error: unknown) {
      const raw = error instanceof Error ? error.message : 'Lỗi máy chủ khi dự đoán rủi ro.';
      let status = 500;
      let message = raw;
      if (raw.includes('GEMINI_API_KEY')) {
        status = 503;
        message = 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.';
      } else if (raw.includes('403') || raw.includes('permission_denied') || raw.includes('PERMISSION_DENIED')) {
        status = 403;
        message =
          'API Key hiện tại chưa được cấp quyền hoặc dự án chưa bật billing (403). Vui lòng kiểm tra GEMINI_API_KEY trong Settings > Secrets.';
      } else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
        status = 429;
        message = 'Đã vượt hạn mức gọi Gemini API (429). Vui lòng thử lại sau hoặc nâng cấp gói API.';
      } else if (raw.includes('400') || raw.includes('API_KEY_INVALID')) {
        status = 400;
        message = 'API Key hoặc dữ liệu gửi lên không hợp lệ (400).';
      }
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/auto-report', async (req: Request, res: Response) => {
    const uid = await requireVerifiedFirebaseUser(req, res);
    if (!uid) return;
    try {
      const { project, tasks, riskAssessments, metrics, referenceDate } = req.body as {
        project?: { name: string; activeSprint: string; checkpointAlertDays: number };
        tasks?: IncomingTask[];
        riskAssessments?: Record<string, unknown>;
        metrics?: Record<string, unknown>;
        referenceDate?: string;
      };

      if (!project || !Array.isArray(tasks)) {
        res.status(400).json({ error: 'Thiếu dữ liệu dự án để tạo báo cáo tự động.' });
        return;
      }

      const ai = getStandardClient();
      const refDate = referenceDate || new Date().toISOString().slice(0, 10);

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'Bạn là Agile Delivery Lead. Hãy viết báo cáo tiến độ ngắn gọn, súc tích, thực tế bằng tiếng Việt dựa đúng trên dữ liệu JSON cung cấp (không bịa số liệu). Gồm 4 mục rõ ràng: 1) Tóm tắt tình hình Sprint, 2) Hạng mục cận Checkpoint cần kiểm tra ngay, 3) Dự báo rủi ro trễ hạn, 4) Đề xuất điều phối hành động cho team Agile.',
        input: JSON.stringify({
          referenceDate: refDate,
          project,
          metrics,
          riskAssessments,
          tasks: tasks.map((t) => ({
            wbs: t.wbs,
            title: t.title,
            isPhase: t.isPhase,
            isCheckpoint: t.isCheckpoint,
            checkpointDate: t.checkpointDate,
            checkpointChecked: t.checkpointChecked,
            plannedStart: t.plannedStart,
            plannedFinish: t.plannedFinish,
            progress: t.progress,
            assignee: t.assignee,
            sprint: t.sprint,
            agileStatus: t.agileStatus,
          })),
        }),
      });

      let fullText = interaction.output_text || '';
      if (!fullText && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part.type === 'text' && part.text) {
                fullText += part.text;
              }
            }
          }
        }
      }

      if (!fullText.trim()) {
        res.status(502).json({ error: 'Không nhận được nội dung báo cáo từ AI.' });
        return;
      }

      res.json({
        title: `Báo cáo tiến độ ${project.name} (${refDate})`,
        executiveSummary: fullText.trim(),
        createdAt: new Date().toISOString(),
      });
    } catch (error: unknown) {
      const raw = error instanceof Error ? error.message : 'Lỗi máy chủ khi tạo báo cáo.';
      let status = 500;
      let message = raw;
      if (raw.includes('GEMINI_API_KEY')) {
        status = 503;
        message = 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.';
      } else if (raw.includes('403') || raw.includes('permission_denied') || raw.includes('PERMISSION_DENIED')) {
        status = 403;
        message =
          'API Key hiện tại chưa được cấp quyền hoặc dự án chưa bật billing (403). Vui lòng kiểm tra GEMINI_API_KEY trong Settings > Secrets.';
      } else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
        status = 429;
        message = 'Đã vượt hạn mức gọi Gemini API (429). Vui lòng thử lại sau.';
      }
      res.status(status).json({ error: message });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OPM Tracking server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
