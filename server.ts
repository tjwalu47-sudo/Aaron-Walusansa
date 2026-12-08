import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

const PORT = 3000;
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseConfigJson {
  projectId: string;
}

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as FirebaseConfigJson;
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

interface PlanCatalogItem {
  id: 'free' | 'plus' | 'pro';
  name: string;
  monthlyUsd: number;
  trialPassUsd: number;
}

const SERVER_PLANS: Record<'free' | 'plus' | 'pro', PlanCatalogItem> = {
  free: { id: 'free', name: 'Starter', monthlyUsd: 0, trialPassUsd: 0 },
  plus: { id: 'plus', name: 'Plus', monthlyUsd: 5.0, trialPassUsd: 3.0 },
  pro: { id: 'pro', name: 'Pro', monthlyUsd: 9.99, trialPassUsd: 6.0 },
};

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf-8');
  return JSON.parse(json) as T;
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token header');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key ID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const isValidSig = verifier.verify(cert, signature);
  if (!isValidSig) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
  };
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const verified = await verifyFirebaseIdToken(token);
    if (!verified.emailVerified) {
      res.status(403).json({ error: 'Verified email required.' });
      return;
    }
    req.authUser = verified;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function resolveOrigin(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function createAppServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/plans', (_req: Request, res: Response) => {
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const payoutLabel = process.env.PAYOUT_DESTINATION_LABEL?.trim() || '';
    res.json({
      maxPriceUsd: 10,
      stripeConfigured,
      payoutConfigured: Boolean(stripeConfigured && payoutLabel),
      payoutLabel: payoutLabel ? payoutLabel.slice(0, 32) : null,
      plans: Object.values(SERVER_PLANS),
    });
  });

  app.post('/api/checkout/create-session', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const planId = req.body?.planId;
    const passType = req.body?.passType === 'annual' ? 'annual' : 'monthly';
    if (planId !== 'free' && planId !== 'plus' && planId !== 'pro') {
      res.status(400).json({ error: 'Invalid plan selected.' });
      return;
    }

    const plan = SERVER_PLANS[planId];
    const amountUsd = passType === 'annual' ? plan.trialPassUsd : plan.monthlyUsd;
    if (amountUsd < 0 || amountUsd > 10) {
      res.status(400).json({ error: 'Plan price exceeds maximum allowed $10.00 USD limit.' });
      return;
    }

    if (planId === 'free' || amountUsd === 0) {
      const receiptId = `rcpt_free_${crypto.randomBytes(6).toString('hex')}`;
      res.json({
        mode: 'instant',
        planId: 'free',
        billingCycle: passType,
        amountUsd: 0,
        receiptId,
      });
      return;
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeSecret) {
      const receiptId = `rcpt_sbx_${crypto.randomBytes(8).toString('hex')}`;
      res.json({
        mode: 'sandbox',
        planId: plan.id,
        billingCycle: passType,
        amountUsd,
        receiptId,
      });
      return;
    }

    const origin = resolveOrigin(req);
    const unitAmountCents = Math.round(amountUsd * 100);
    const params = new URLSearchParams();
    params.append('mode', passType === 'monthly' ? 'subscription' : 'payment');
    params.append('client_reference_id', uid);
    params.append('success_url', `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
    params.append('cancel_url', `${origin}/?checkout=canceled`);
    params.append('line_items[0][quantity]', '1');
    params.append('line_items[0][price_data][currency]', 'usd');
    params.append('line_items[0][price_data][unit_amount]', String(unitAmountCents));
    params.append('line_items[0][price_data][product_data][name]', `Cadence ${plan.name} (${passType === 'monthly' ? 'Monthly' : '14-Day Pass'})`);
    if (passType === 'monthly') {
      params.append('line_items[0][price_data][recurring][interval]', 'month');
    }
    params.append('metadata[planId]', plan.id);
    params.append('metadata[billingCycle]', passType);
    params.append('metadata[userId]', uid);

    try {
      const stripeResp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      const stripeData = (await stripeResp.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };
      if (!stripeResp.ok || !stripeData.url) {
        res.status(502).json({
          error: stripeData.error?.message || 'Unable to start Stripe checkout session.',
        });
        return;
      }
      res.json({
        mode: 'stripe',
        checkoutUrl: stripeData.url,
        sessionId: stripeData.id,
      });
    } catch {
      res.status(502).json({ error: 'Payment gateway temporarily unavailable.' });
    }
  });

  app.post('/api/checkout/verify-stripe', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const stripeSecret = process.env.STRIPE_SECRET_KEY?.trim();

    if (!uid || !stripeSecret || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid verification request.' });
      return;
    }

    try {
      const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
        headers: {
          Authorization: `Bearer ${stripeSecret}`,
        },
      });
      const session = (await resp.json()) as {
        id?: string;
        payment_status?: string;
        client_reference_id?: string;
        amount_total?: number;
        metadata?: { planId?: string; billingCycle?: string };
      };
      if (!resp.ok || session.client_reference_id !== uid || session.payment_status !== 'paid') {
        res.status(400).json({ error: 'Checkout session is not paid or does not belong to this account.' });
        return;
      }

      const planId = session.metadata?.planId === 'pro' ? 'pro' : session.metadata?.planId === 'plus' ? 'plus' : 'free';
      const billingCycle = session.metadata?.billingCycle === 'annual' ? 'annual' : 'monthly';
      const amountUsd = Math.min(10, Math.max(0, Number(((session.amount_total ?? 0) / 100).toFixed(2))));

      res.json({
        planId,
        billingCycle,
        amountUsd,
        checkoutMode: 'stripe',
        receiptId: session.id?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `rcpt_${Date.now()}`,
      });
    } catch {
      res.status(502).json({ error: 'Unable to verify payment status.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server listening on http://0.0.0.0:${PORT}`);
  });
}

void createAppServer();
