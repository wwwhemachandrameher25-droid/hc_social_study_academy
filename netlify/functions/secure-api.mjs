import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const json = (statusCode, body) => ({
  statusCode,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  },
  body: JSON.stringify(body)
});

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Server Firebase credentials are not configured');
  const serviceAccount = JSON.parse(raw.replace(/\\n/g, '\n'));
  return initializeApp({ credential: cert(serviceAccount) });
}

async function verifyUser(event) {
  const header = event.headers?.authorization || event.headers?.Authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const app = getAdminApp();
  return getAuth(app).verifyIdToken(match[1], true);
}

async function enforceRateLimit(uid, action) {
  const app = getAdminApp();
  const db = getFirestore(app);
  const minute = Math.floor(Date.now() / 60000);
  const key = `${uid}_${action}_${minute}`.replace(/[^A-Za-z0-9_-]/g, '_');
  const ref = db.collection('_apiRateLimits').doc(key);
  const limit = 30;
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const count = snap.exists ? Number(snap.data().count || 0) : 0;
    if (count >= limit) {
      const err = new Error('RATE_LIMITED');
      err.statusCode = 429;
      throw err;
    }
    tx.set(ref, { count: count + 1, minute, uid, action, expiresAt: Timestamp.fromMillis(Date.now() + 2 * 60 * 60 * 1000) }, { merge: true });
  });
}

const hits = new Map(); // best-effort per-IP limit, per warm instance
function tooMany(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 60000);
  list.push(now); hits.set(ip, list);
  return list.length > 60;
}

export const handler = async event => {
  if (tooMany(event.headers?.['x-nf-client-connection-ip'] || 'unknown')) return json(429, { ok: false, error: 'Too many requests' });
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });
  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const action = String(payload.action || '');
  if (!['session-check'].includes(action)) return json(400, { ok: false, error: 'Unsupported action' });

  try {
    const decoded = await verifyUser(event);
    if (!decoded) return json(401, { ok: false, error: 'Authentication required' });
    await enforceRateLimit(decoded.uid, action);

    const adminEmail = String(process.env.ADMIN_EMAIL || '').toLowerCase();
    const isAdmin = Boolean(adminEmail && decoded.email?.toLowerCase() === adminEmail && decoded.email_verified);

    if (action === 'session-check') {
      return json(200, { ok: true, uid: decoded.uid, role: isAdmin ? 'admin' : 'student' });
    }

  } catch (err) {
    if (err.statusCode === 429 || err.message === 'RATE_LIMITED') return json(429, { ok: false, error: 'Too many requests. Try again later.' });
    if (err.message?.includes('Server Firebase credentials')) return json(503, { ok: false, error: 'Server authentication is not configured' });
    return json(401, { ok: false, error: 'Invalid or expired login session' });
  }
};
