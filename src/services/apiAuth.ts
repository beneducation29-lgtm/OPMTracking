import type { Request, Response } from 'express';
import firebaseConfig from '../../firebase-applet-config.json';

interface FirebaseLookupResponse {
  users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; providerUserInfo?: Array<{ providerId?: string }> }>;
}

interface RateWindow {
  startedAt: number;
  count: number;
}

const requestWindows = new Map<string, RateWindow>();
const WINDOW_MS = 60_000;
const MAX_AI_REQUESTS_PER_WINDOW = 6;

/**
 * Verifies the Firebase ID token with Google's Identity Toolkit service.
 * Never trust a UID supplied in the request body.
 */
export async function requireVerifiedFirebaseUser(
  req: Request,
  res: Response
): Promise<string | null> {
  const authorization = req.headers.authorization;
  const token = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';

  if (!token || token.length > 5000) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.' });
    return null;
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    res.status(413).json({ error: 'Dữ liệu gửi lên quá lớn.' });
    return null;
  }

  let lookup: FirebaseLookupResponse;
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (!response.ok) {
      res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
      return null;
    }
    lookup = await response.json() as FirebaseLookupResponse;
  } catch {
    res.status(503).json({ error: 'Không thể xác minh phiên đăng nhập. Vui lòng thử lại.' });
    return null;
  }

  const user = lookup.users?.[0];
  if (!user?.localId || user.emailVerified !== true) {
    res.status(403).json({ error: 'Tài khoản cần xác minh email trước khi sử dụng AI.' });
    return null;
  }
  if (!user.providerUserInfo?.some((providerInfo) => providerInfo.providerId === 'google.com')) {
    res.status(403).json({ error: 'OPM Tracking chỉ chấp nhận tài khoản đăng nhập bằng Google được cấp quyền.' });
    return null;
  }

  // Enforce the same existing-account allowlist on the server. An account is
  // authorized only when it already owns an OPM project in the protected
  // Firestore database; never trust a client-provided UID or email.
  try {
    const databaseId = firebaseConfig.firestoreDatabaseId;
    const projectId = firebaseConfig.projectId;
    const queryResponse = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents:runQuery`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'projects' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'ownerId' },
                op: 'EQUAL',
                value: { stringValue: user.localId },
              },
            },
            limit: 1,
          },
        }),
      }
    );

    if (!queryResponse.ok) {
      res.status(503).json({ error: 'Không thể xác minh quyền workspace. Vui lòng thử lại.' });
      return null;
    }

    const matches = await queryResponse.json() as Array<{ document?: { name?: string } }>;
    if (!matches.some((item) => Boolean(item.document?.name))) {
      res.status(403).json({ error: 'Tài khoản Google này chưa được cấp quyền truy cập OPM Tracking.' });
      return null;
    }
  } catch {
    res.status(503).json({ error: 'Không thể kiểm tra danh sách tài khoản được cấp quyền.' });
    return null;
  }

  const now = Date.now();
  // Bound the in-memory limiter so arbitrary rejected identities cannot grow it indefinitely.
  if (requestWindows.size > 5000) {
    for (const [key, window] of requestWindows) {
      if (now - window.startedAt >= WINDOW_MS) requestWindows.delete(key);
    }
  }
  const current = requestWindows.get(user.localId);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    requestWindows.set(user.localId, { startedAt: now, count: 1 });
  } else if (current.count >= MAX_AI_REQUESTS_PER_WINDOW) {
    res.status(429).json({ error: 'Bạn đã sử dụng quá nhiều lượt AI trong một phút. Vui lòng thử lại sau.' });
    return null;
  } else {
    current.count += 1;
  }

  return user.localId;
}
