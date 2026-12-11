import type { Request, Response } from 'express';
import { requireVerifiedFirebaseUser } from '../../src/services/apiAuth';
import { generateAiProjectReport, publicAiError } from '../../src/services/aiServer';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const uid = await requireVerifiedFirebaseUser(req, res);
  if (!uid) return;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const result = await generateAiProjectReport(body || {});
    return res.status(200).json(result);
  } catch (error) {
    const mapped = publicAiError(error);
    return res.status(mapped.status).json({ error: mapped.message });
  }
}
