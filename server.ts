import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Data storage confined inside ./data directory
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

interface SalonAccountRecord {
  id: string;
  email: string;
  salonName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  salonData: Record<string, unknown> | null;
}

interface StoreData {
  accounts: SalonAccountRecord[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    return { accounts: [] };
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    };
  } catch {
    return { accounts: [] };
  }
}

function saveStore(data: StoreData): void {
  ensureDataDir();
  const tmpFile = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, STORE_FILE);
}

const store: StoreData = loadStore();

// Active sessions strictly held in server memory
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const activeSessions = new Map<string, { accountId: string; expiresAt: number }>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanExpiredSessions(): void {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

interface AuthedRequest extends Request {
  account?: SalonAccountRecord;
  sessionToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  cleanExpiredSessions();
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'يرجى تسجيل الدخول أولاً' });
    return;
  }
  const session = activeSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    res.status(401).json({ error: 'SESSION_EXPIRED', message: 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً' });
    return;
  }
  const account = store.accounts.find((a) => a.id === session.accountId);
  if (!account) {
    activeSessions.delete(token);
    res.status(401).json({ error: 'ACCOUNT_NOT_FOUND', message: 'الحساب غير موجود' });
    return;
  }
  session.expiresAt = Date.now() + SESSION_TTL_MS;
  req.account = account;
  req.sessionToken = token;
  next();
}

// Lightweight in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

function getClientKey(req: Request, scope: string): string {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').toString();
  return `${scope}:${ip}`;
}

function isValidEmail(email: string): boolean {
  return email.length > 4 && email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeText(input: unknown, maxLen = 80): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function sanitizeSalonData(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const safe: Record<string, unknown> = {};
  if (Array.isArray(src.appointments)) {
    safe.appointments = src.appointments.slice(0, 2000);
  }
  if (Array.isArray(src.customers)) {
    safe.customers = src.customers.slice(0, 2000);
  }
  if (src.settings && typeof src.settings === 'object' && !Array.isArray(src.settings)) {
    safe.settings = src.settings;
  }
  if (typeof src.updatedAt === 'string') {
    safe.updatedAt = src.updatedAt.slice(0, 64);
  }
  return safe;
}

function toPublicAccount(account: SalonAccountRecord) {
  return {
    id: account.id,
    email: account.email,
    salonName: account.salonName,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers (no X-Frame-Options so preview iframe works)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // --- Salon Auth & Cloud Sync Endpoints ---
  app.post('/api/salon/register', (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'salon_register'), 15, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'محاولات كثيرة، يرجى الانتظار قليلاً' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const salonName = sanitizeText(req.body?.salonName, 80) || 'صالون مصطفى بولاد — MB Barber';
    const initialData = sanitizeSalonData(req.body?.salonData);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'INVALID_EMAIL', message: 'يرجى إدخال بريد إلكتروني صحيح' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'INVALID_PASSWORD', message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      return;
    }
    if (store.accounts.some((a) => a.email === email)) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'هذا البريد الإلكتروني مسجل مسبقاً، يرجى تسجيل الدخول' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();
    const record: SalonAccountRecord = {
      id: crypto.randomUUID(),
      email,
      salonName,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: now,
      updatedAt: now,
      salonData: initialData,
    };

    store.accounts.push(record);
    saveStore(store);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    activeSessions.set(sessionToken, {
      accountId: record.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.status(201).json({
      ok: true,
      sessionToken,
      user: toPublicAccount(record),
      salonData: record.salonData,
    });
  });

  app.post('/api/salon/login', (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'salon_login'), 20, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'محاولات كثيرة، يرجى الانتظار دقيقة' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور' });
      return;
    }

    const account = store.accounts.find((a) => a.email === email);
    if (!account) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
      return;
    }

    const candidateHash = hashPassword(password, account.salt);
    if (!safeEqualHex(candidateHash, account.passwordHash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
      return;
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    activeSessions.set(sessionToken, {
      accountId: account.id,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.json({
      ok: true,
      sessionToken,
      user: toPublicAccount(account),
      salonData: account.salonData,
    });
  });

  app.post('/api/salon/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.sessionToken) {
      activeSessions.delete(req.sessionToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/salon/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const account = req.account!;
    res.json({
      ok: true,
      user: toPublicAccount(account),
      salonData: account.salonData,
    });
  });

  app.post('/api/salon/sync', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'salon_sync'), 60, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'تم تجاوز حد المزامنة المؤقت' });
      return;
    }
    const account = req.account!;
    const safeData = sanitizeSalonData(req.body?.salonData);
    if (!safeData) {
      res.status(400).json({ error: 'INVALID_PAYLOAD', message: 'بيانات المزامنة غير صالحة' });
      return;
    }
    account.salonData = safeData;
    account.updatedAt = new Date().toISOString();
    saveStore(store);

    res.json({
      ok: true,
      syncedAt: account.updatedAt,
      user: toPublicAccount(account),
    });
  });

  app.post('/api/salon/verify-email-password', (req: Request, res: Response) => {
    if (!checkRateLimit(getClientKey(req, 'salon_verify'), 15, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: 'محاولات كثيرة، يرجى الانتظار دقيقة' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'INVALID_INPUT', message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور' });
      return;
    }

    const account = store.accounts.find((a) => a.email === email);
    if (!account) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'الحساب غير موجود أو كلمة المرور غير صحيحة' });
      return;
    }

    const candidateHash = hashPassword(password, account.salt);
    if (!safeEqualHex(candidateHash, account.passwordHash)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'كلمة المرور غير صحيحة' });
      return;
    }

    res.json({ ok: true, user: toPublicAccount(account) });
  });

  // Catch-all for unknown /api routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API_NOT_FOUND' });
  });

  const httpServer = http.createServer(app);

  // Serve Vite middlewares in dev, static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('manifest.json')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mostafa Boulad MB Barber server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
