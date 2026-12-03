import crypto from 'node:crypto';
import cors from 'cors';
import { setBoundedCache, pruneMapByTimestamp } from './cacheUtils';
import { resolveAuthenticatedUser } from './installments';

// ========================
// CRYPTO HELPERS (AES-256-CBC)
// ========================
const PRIMARY_KEY = process.env.ENCRYPTION_KEY || 'fechamento-target-super-secret-key-32b!';
const LEGACY_KEY = 'fechamento-target-super-secret-key-32b!';
const ENC_KEY = crypto.createHash('sha256').update(PRIMARY_KEY).digest();
const LEGACY_ENC_KEY = crypto.createHash('sha256').update(LEGACY_KEY).digest();

export function encryptPassword(text: string | null | undefined): string | null {
  if (!text || typeof text !== 'string' || text.trim() === '') return null;
  if (text.startsWith('enc:')) return text;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', ENC_KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `enc:${iv.toString('hex')}:${encrypted}`;
}

export function decryptPassword(cipherText: string | null | undefined): string | null {
  if (!cipherText || typeof cipherText !== 'string' || cipherText.trim() === '') return null;
  if (!cipherText.startsWith('enc:')) return cipherText;
  try {
    const parts = cipherText.split(':');
    if (parts.length !== 3) return cipherText;
    const iv = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];

    try {
      const decipher = crypto.createDecipheriv('aes-256-cbc', ENC_KEY, iv);
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch {
      if (PRIMARY_KEY !== LEGACY_KEY) {
        const decipher = crypto.createDecipheriv('aes-256-cbc', LEGACY_ENC_KEY, iv);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
      }
      throw new Error('Falha na descriptografia da chave');
    }
  } catch (err) {
    console.error('Erro ao descriptografar senha:', err);
    return cipherText;
  }
}

export function encryptBpoConfig(cfg: any): any {
  if (!cfg || typeof cfg !== 'object') return cfg ?? null;
  const next: any = { ...cfg };
  if (next.system && typeof next.system === 'object') {
    next.system = {
      ...next.system,
      pass: next.system.pass ? encryptPassword(String(next.system.pass)) || '' : '',
    };
  }
  if (Array.isArray(next.banks)) {
    next.banks = next.banks.map((b: any) =>
      b && typeof b === 'object'
        ? { ...b, pass: b.pass ? encryptPassword(String(b.pass)) || '' : '' }
        : b
    );
  }
  return next;
}

export function decryptBpoConfig(cfg: any): any {
  if (!cfg || typeof cfg !== 'object') return cfg ?? null;
  const next: any = { ...cfg };
  if (next.system && typeof next.system === 'object') {
    next.system = {
      ...next.system,
      pass: next.system.pass ? decryptPassword(String(next.system.pass)) || '' : '',
    };
  }
  if (Array.isArray(next.banks)) {
    next.banks = next.banks.map((b: any) =>
      b && typeof b === 'object'
        ? { ...b, pass: b.pass ? decryptPassword(String(b.pass)) || '' : '' }
        : b
    );
  }
  return next;
}

// ========================
// CONTROLE DE FORÇA BRUTA NO LOGIN
// ========================
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(ip: string): { allowed: boolean; waitSeconds?: number } {
  const now = Date.now();
  if (loginAttempts.size > 200) {
    pruneMapByTimestamp(loginAttempts, 0, now);
  }
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    setBoundedCache(loginAttempts, ip, { count: 1, resetAt: now + 15 * 60 * 1000 }, 500);
    return { allowed: true };
  }
  if (entry.count >= 5) {
    const waitSeconds = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: false, waitSeconds };
  }
  entry.count++;
  return { allowed: true };
}

export function resetLoginRateLimit(ip: string) {
  loginAttempts.delete(ip);
}

// ========================
// CORS CONFIGURÁVEL
// ========================
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

export function createCorsMiddleware() {
  return cors((req, callback) => {
    const origin = req.headers.origin;
    if (!origin) return callback(null, { origin: true });

    const normalizedOrigin = origin.replace(/\/$/, '');
    if (configuredOrigins.length > 0) {
      const allowed = configuredOrigins.includes(normalizedOrigin);
      return callback(null, { origin: allowed, credentials: allowed });
    }

    const host = String(req.headers.host || '').toLowerCase();
    const isLocalDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalizedOrigin);
    const isSameHost =
      host.length > 0 &&
      (normalizedOrigin.toLowerCase() === `https://${host}` ||
        normalizedOrigin.toLowerCase() === `http://${host}`);

    const allowed = isLocalDev || isSameHost;
    return callback(null, { origin: allowed, credentials: allowed });
  });
}

// ========================
// AUTENTICAÇÃO GLOBAL DA API (/api/*)
// ========================
const PUBLIC_API_EXACT = new Set([
  '/api/login',
  '/api/logout',
  '/api/health',
  '/api/deploy',
  '/api/automation/sync-gob',
  '/api/automation/tasks/poll',
]);

const PUBLIC_API_PREFIXES = [
  '/api/client-portal/',
  '/api/automation/tasks/',
];

export function createApiAuthMiddleware(prisma: any) {
  return async (req: any, res: any, next: any) => {
    if (req.method === 'OPTIONS') return next();
    const pathname = (req.url || '').split('?')[0];
    if (!pathname.startsWith('/api/')) return next();

    if (
      PUBLIC_API_EXACT.has(pathname) ||
      PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ) {
      return next();
    }

    if (
      pathname === '/api/events' &&
      !req.headers.authorization &&
      typeof req.query?.token === 'string' &&
      req.query.token.trim()
    ) {
      req.headers.authorization = `Bearer ${req.query.token.trim()}`;
    }

    try {
      const authUser = await resolveAuthenticatedUser(prisma, req);
      if (!authUser) {
        return res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
      }
      req.authUser = authUser;
      next();
    } catch (error) {
      console.error('Erro na verificação de sessão:', error);
      return res.status(500).json({ error: 'Erro interno na verificação de autenticação.' });
    }
  };
}
