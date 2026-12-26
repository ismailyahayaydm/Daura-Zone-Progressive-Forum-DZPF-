import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Trust reverse proxy headers in Cloud Run / AI Studio iframe
app.set('trust proxy', 1);

// Basic body size limit to defend against oversized payloads
app.use(express.json({ limit: '100kb' }));

// Security headers (omits X-Frame-Options to remain compatible with AI Studio iframe preview)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Simple per-IP sliding window rate limiter for AI drafting route
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;

function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, b] of rateBuckets) {
      if (now > b.resetAt) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return next();
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute before drafting another letter.',
    });
    return;
  }
  bucket.count += 1;
  return next();
}

// Shared Gemini client (server-side only)
const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function sanitizeField(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s. Please try again.`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'dzpf-platform',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

/**
 * POST /api/draft-letter
 * Server-side Gemini API drafting helper for official DZPF letters & invitations
 * in English or Hausa. Strictly grounded: never invents names, dates, promises, or details.
 */
app.post('/api/draft-letter', checkRateLimit, async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
    });
    return;
  }

  const template = sanitizeField(req.body?.template, 60) || 'Official Letter';
  const language = req.body?.language === 'ha' ? 'ha' : 'en';
  const recipientName = sanitizeField(req.body?.recipientName, 140);
  const recipientAddress = sanitizeField(req.body?.recipientAddress, 240);
  const subject = sanitizeField(req.body?.subject, 180);
  const keyPoints = sanitizeField(req.body?.keyPoints, 1500);
  const meetingDate = sanitizeField(req.body?.meetingDate, 80);
  const venue = sanitizeField(req.body?.venue, 180);
  const signatoryName = sanitizeField(req.body?.signatoryName, 120);
  const signatoryRole = sanitizeField(req.body?.signatoryRole, 120);

  if (!subject && !keyPoints && !recipientName) {
    res.status(400).json({
      error: 'Please enter at least a recipient name, subject, or message point first.',
    });
    return;
  }

  const systemInstruction =
    language === 'ha'
      ? `Kai kwararren marubucin wasiku ne na hukumar Daura Zone Progressive Forum (DZPF) da ke shiyyar Daura, Jihar Katsina.
Ka rubuta kyakkyawar wasika ta hukuma cikin harshen Hausa mai tsafta da girmamawa.
DOKOKI MASU TSANANI:
1. Kada ka kirkiro sunaye, kwanan wata, adireshi, alkawura, kudade, ko wani bayani da ba a bayar ba.
2. Idan wani bayani bai cika ba, bar wurin a bayyane kamar [DON CIKAWA] maimakon kirkira.
3. Yi amfani da tsarin wasikar hukuma kawai (Sallama/Gaisuwa, Taken Wasika, Jiki, Rufewa, da Sa Hannu).
4. Kada ka saka taken "AI", ko bayanin tsari — kawai rubutun wasikar da za a duba kuma admin ya amince da shi.`
      : `You are an official correspondence drafter for Daura Zone Progressive Forum (DZPF), Katsina North Senatorial District, Katsina State, Nigeria.
Write a clear, dignified, formal document body in English.
STRICT GROUNDING RULES:
1. Do NOT invent names, dates, venues, phone numbers, financial amounts, promises, or commitments that were not explicitly provided by the user.
2. If an expected detail is missing, leave a clean bracketed placeholder like [TO BE PROVIDED] rather than fabricating it.
3. Output only the polished correspondence text ready for mandatory admin review and approval (salutation, body paragraphs, closing, and signatory block).
4. Keep the tone civic, respectful, concise, and institutional.`;

  const promptLines = [
    `Document Template: ${template}`,
    `Language: ${language === 'ha' ? 'Hausa' : 'English'}`,
    `Recipient Name: ${recipientName || '[TO BE PROVIDED]'}`,
    `Recipient Address: ${recipientAddress || '[TO BE PROVIDED]'}`,
    `Subject: ${subject || '[TO BE PROVIDED]'}`,
    `Meeting/Event Date: ${meetingDate || 'Not specified'}`,
    `Venue: ${venue || 'Not specified'}`,
    `Provided Key Points / Message:\n${keyPoints || '[None provided]'}`,
    `Signatory Name: ${signatoryName || '[TO BE PROVIDED]'}`,
    `Signatory Role: ${signatoryRole || '[TO BE PROVIDED]'}`,
  ];

  try {
    const interaction = await withTimeout(
      geminiClient.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: promptLines.join('\n\n'),
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      }),
      15_000,
      'AI drafting'
    );

    const draft = (interaction.output_text || '').trim();
    if (!draft) {
      res.status(502).json({ error: 'Drafting model returned an empty response. Please try again.' });
      return;
    }

    res.json({
      draft,
      language,
      template,
      notice:
        language === 'ha'
          ? 'Wannan daftarin AI ne — dole ne admin ya duba ya amince da shi kafin bugawa.'
          : 'AI-assisted draft — an authorized admin must review and approve before generating the final document.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to draft correspondence right now.';
    console.error('Draft letter error:', message);
    res.status(500).json({ error: `Drafting failed: ${message}` });
  }
});

/**
 * POST /api/rewrite-letter
 * Rewrites an English letter/invitation body into clear, simple, professional English
 * using Gemini. Leaves non-English text untouched and never invents facts.
 */
app.post('/api/rewrite-letter', checkRateLimit, async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
    });
    return;
  }

  const text = sanitizeField(req.body?.text, 4000);
  const context = sanitizeField(req.body?.context, 120) || 'Official Letter / Invitation';

  if (!text) {
    res.status(400).json({
      error: 'Please enter a message body first before rewriting with AI.',
    });
    return;
  }

  const systemInstruction = `You are a senior English editor for Daura Zone Progressive Forum (DZPF), a civic and community development organization in Katsina State, Nigeria.
First check whether the provided text is written primarily in English.
- If it is NOT primarily in English (for example, Hausa), set isEnglish to false, leave rewritten as an empty string, and explain briefly in reason.
- If it IS in English, set isEnglish to true and rewrite it to be:
  1. Professional, polite, and respectful in tone (appropriate for civic leaders, government officials, or formal correspondence).
  2. Written in good, natural, grammatically correct English.
  3. Simple, clear, and easy to understand — prefer short, direct sentences and plain words over heavy jargon.
STRICT RULES:
- Keep EVERY original fact exactly as given: names, titles, dates, times, venues, phone numbers, emails, reference numbers, amounts, and bracketed placeholders like [TO BE PROVIDED].
- Do NOT invent new details, promises, or commitments.
- Do NOT add markdown formatting (no **bold**, no # headings) or commentary inside rewritten.
- Preserve sensible paragraph breaks.`;

  try {
    const interaction = await withTimeout(
      geminiClient.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Document Type: ${context}\n\nText to review and rewrite:\n${text}`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isEnglish: { type: 'boolean' },
              rewritten: { type: 'string' },
              reason: { type: 'string' },
            },
            required: ['isEnglish', 'rewritten', 'reason'],
          },
        },
        store: false,
      }),
      15_000,
      'AI rewrite'
    );

    const raw = (interaction.output_text || '').trim();
    if (!raw) {
      res.status(502).json({ error: 'Rewrite service returned an empty response. Please try again.' });
      return;
    }

    let parsed: { isEnglish?: boolean; rewritten?: string; reason?: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      res.status(502).json({ error: 'Could not parse rewrite response. Please try again.' });
      return;
    }

    if (!parsed.isEnglish) {
      res.json({
        skipped: true,
        rewritten: '',
        notice:
          parsed.reason ||
          'This text does not appear to be in English. AI Rewrite only polishes English messages.',
      });
      return;
    }

    const rewritten = (parsed.rewritten || '').trim();
    if (!rewritten) {
      res.status(502).json({ error: 'Rewrite returned empty text. Please try again.' });
      return;
    }

    res.json({
      skipped: false,
      rewritten,
      notice: 'Done! Rewritten in clear, simple English above.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to rewrite text right now.';
    console.error('Rewrite letter error:', message);
    res.status(500).json({ error: `Rewrite failed: ${message}` });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Vite 8's @vite/client still opens an HMR WebSocket even when hmr/ws are false.
    // Short-circuit connect() in dev middleware mode while preserving all CSS/module exports.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const mod = await vite.transformRequest('/@vite/client');
        if (!mod?.code) return next();
        const patched = mod.code
          .replace('async connect(handlers) {', 'async connect(handlers) { return;')
          .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));')
          .replace('wsTransport.send(data);', 'return;')
          .replace('async function ping() {', 'async function ping() { return false;');
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.all('/api/*', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DZPF server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
