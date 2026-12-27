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

function safeParseJson(raw: string): any {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (match) {
      return JSON.parse(match[1]);
    }
    throw new Error('Invalid JSON output from AI model');
  }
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
    `Meeting/Event Date: ${
      meetingDate ||
      (template === 'Invitation'
        ? 'Not pre-selected — politely invite the recipient to select their own convenient date and time'
        : 'Not specified')
    }`,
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
      parsed = safeParseJson(raw);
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

/**
 * POST /api/generate-speech
 * Senior Nigerian Political & Diplomatic Speechwriter powered by Gemini (`gemini-helium`).
 * Crafts statesmanlike speeches for State/Federal Reps, Senators, Vice Chancellors,
 * LGA Chairmen, Commissioners, Traditional Rulers, and Stakeholders in both English and Hausa.
 */
app.post('/api/generate-speech', checkRateLimit, async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
    });
    return;
  }

  const mode =
    req.body?.mode === 'refine' || req.body?.mode === 'translate_hausa'
      ? req.body.mode
      : 'generate';
  const audienceType = sanitizeField(req.body?.audienceType, 90) || 'State House of Assembly';
  const recipientName = sanitizeField(req.body?.recipientName, 140);
  const recipientTitle = sanitizeField(req.body?.recipientTitle, 140);
  const occasion = sanitizeField(req.body?.occasion, 180) || 'Official Courtesy Visit & Policy Engagement';
  const lgaFocus = sanitizeField(req.body?.lgaFocus, 160) || 'Daura Zone (12 LGAs of Katsina North)';
  const tone = sanitizeField(req.body?.tone, 100) || 'Statesmanlike & Diplomatic';
  const duration =
    req.body?.duration === 'short' || req.body?.duration === 'keynote' ? req.body.duration : 'standard';
  const speakerName = sanitizeField(req.body?.speakerName, 120) || 'Ismail Yahaya';
  const speakerRole = sanitizeField(req.body?.speakerRole, 120) || 'Coordinator, DZPF';
  const keyPoints = sanitizeField(req.body?.keyPoints, 2000);
  const primaryLanguage = req.body?.primaryLanguage === 'ha' ? 'ha' : 'en';
  const generateHausa = req.body?.generateHausa !== false;
  const existingSpeech = sanitizeField(req.body?.existingSpeech, 8000);
  const refineInstruction = sanitizeField(req.body?.refineInstruction, 300);

  if (mode === 'generate' && !keyPoints && !occasion) {
    res.status(400).json({
      error: 'Please provide the speech occasion or key talking points first.',
    });
    return;
  }

  if ((mode === 'refine' || mode === 'translate_hausa') && !existingSpeech) {
    res.status(400).json({
      error: 'There is no speech text yet to refine or translate.',
    });
    return;
  }

  const lengthGuidance =
    duration === 'short'
      ? 'approx. 180-240 words (~1.5-2 min read)'
      : duration === 'keynote'
        ? 'approx. 450-580 words (~4-5 min read)'
        : 'approx. 280-380 words (~2.5-3.5 min read)';

  const systemInstruction = `You are a Chief Political Strategist, Public Policy Advisor, and Senior Speechwriter for Daura Zone Progressive Forum (DZPF), Katsina North Senatorial District, Katsina State, Nigeria.
You craft dignified, eloquent, persuasive, and protocol-accurate political and civic speeches delivered by DZPF leaders to:
- Members of the State House of Assembly (State Reps)
- Members of the Federal House of Representatives (Federal Reps)
- Senators of the Federal Republic of Nigeria (Senate)
- University Vice Chancellors (VCs) & Academic Leaders
- Local Government Chairmen & Vice Chairmen (LGA Chairman / VC)
- Honourable State Commissioners
- Traditional Rulers / Emirs / District Heads
- Other Community & Government Stakeholders

SPEECHCRAFT & POLITICAL PROTOCOL RULES:
1. Open with impeccable Nigerian & Katsina State order of protocol tailored to "${audienceType}" (e.g., Right Honourable / Honourable Member, Distinguished Senator, Professor / Vice Chancellor, Executive Chairman, Honourable Commissioner, Your Royal Highness / Mai Martaba, Executive Committee members of DZPF, ladies and gentlemen).
2. Balance civic statesmanship, progressive political persuasion, constructive partnership, and measurable grassroots priorities across Katsina North (12 LGAs: Daura, Baure, Zango, Mai'adua, Sandamu, Mashi, Mani, Dutsi, Ingawa, Kusada, Kankia, Bindawa — highlighting Yandoma Ward / Ingawa LGA and zonal unity where relevant).
3. Structure every speech cleanly for reading: Protocol Salutation, Warm Opening & Purpose, Core Policy / Community Message, Partnership Call to Action, and Gracious Closing & Blessings.
4. STRICT FACT GROUNDING: Never invent unprovided statistics, financial figures, contract sums, dates, or false political endorsements. Keep provided names/titles exact, and use [TO BE PROVIDED] if a critical custom detail is missing.
5. Do NOT use markdown syntax (**bold**, # headers, bullet asterisks) inside the speech text — write clean, natural paragraphs ready to read.
6. HAUSA QUALITY: When producing "hausaSpeech", write authentic, dignified, idiomatic Northern Nigerian formal Hausa suitable for Katsina/Daura public speaking ("Mai Girma Dan Majalisar Jiha / Tarayya", "Mai Girma Sanata", "Mai Girma Shugaban Karamar Hukuma", "Mai Girma Kwamishina", "Farfesa / Shugaban Jami'a", "Mai Martaba Sarkin..."). Set "hausaAvailable": true whenever a complete Hausa speech is provided.`;

  let userPrompt = '';
  if (mode === 'translate_hausa') {
    userPrompt = `Task: Preserve the English speech below (tidying grammar only if needed) AND deliver a complete, natural, dignified formal Hausa version suitable for reading in Daura Zone / Katsina State.
Target Audience: ${audienceType} (${recipientName || 'Official Dignitary'}, ${recipientTitle || audienceType})
Speaker: ${speakerName} (${speakerRole})

Speech to translate/adapt into Hausa:
${existingSpeech}`;
  } else if (mode === 'refine') {
    userPrompt = `Task: Refine the existing speech according to this instruction: "${refineInstruction || 'Elevate political statesmanship, clarity, and diplomatic impact'}".
Target Audience: ${audienceType} (${recipientName || 'Official Dignitary'})
Language currently displayed: ${primaryLanguage === 'ha' ? 'Hausa' : 'English'}
Also provide/update the Hausa version (${generateHausa ? 'required' : 'optional'}).
Target length: ${lengthGuidance}.

Existing Speech:
${existingSpeech}`;
  } else {
    userPrompt = `Task: Write a powerful, statesmanlike political & civic speech for live delivery.
Audience Category: ${audienceType}
Recipient Name: ${recipientName || '[Dignitary Name]'}
Recipient Official Title / Office: ${recipientTitle || audienceType}
Occasion / Forum: ${occasion}
Zone / LGA Focus: ${lgaFocus}
Tone & Political Style: ${tone}
Target Length: ${lengthGuidance}
Speaker: ${speakerName} (${speakerRole})
Primary Requested Language: ${primaryLanguage === 'ha' ? 'Hausa' : 'English'}
Include Bilingual Hausa Version: ${generateHausa || primaryLanguage === 'ha' ? 'YES — provide complete, eloquent speeches in both English and Hausa' : 'Optional — leave hausaSpeech empty and hausaAvailable false if omitted'}

Key Talking Points / Priorities Provided by Admin:
${keyPoints || 'Express solidarity, highlight Katsina North grassroots development priorities (education, youth empowerment, agriculture, rural infrastructure), and propose structured collaboration between the dignitary office and DZPF.'}`;
  }

  try {
    const interaction = await withTimeout(
      geminiClient.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: userPrompt,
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
              titleEn: { type: 'string' },
              titleHa: { type: 'string' },
              englishSpeech: { type: 'string' },
              hausaSpeech: { type: 'string' },
              hausaAvailable: { type: 'boolean' },
              protocolNotes: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'titleEn',
              'titleHa',
              'englishSpeech',
              'hausaSpeech',
              'hausaAvailable',
              'protocolNotes',
            ],
          },
        },
        store: false,
      }),
      35_000,
      'AI Speech Generator'
    );

    const raw = (interaction.output_text || '').trim();
    if (!raw) {
      res.status(502).json({ error: 'Speechwriter AI returned an empty response. Please try again.' });
      return;
    }

    let parsed: {
      titleEn?: string;
      titleHa?: string;
      englishSpeech?: string;
      hausaSpeech?: string;
      hausaAvailable?: boolean;
      protocolNotes?: string[];
    };
    try {
      parsed = JSON.parse(raw);
    } catch {
      res.status(502).json({ error: 'Could not parse AI speech output. Please try again.' });
      return;
    }

    const englishSpeech = (parsed.englishSpeech || '').trim();
    const hausaSpeech = (parsed.hausaSpeech || '').trim();
    const hausaAvailable = Boolean(parsed.hausaAvailable && hausaSpeech.length > 0);

    if (!englishSpeech && !hausaSpeech) {
      res.status(502).json({ error: 'AI returned blank speech text. Please try again.' });
      return;
    }

    res.json({
      titleEn: (parsed.titleEn || occasion).trim(),
      titleHa: (parsed.titleHa || 'Jawabin Hukuma na DZPF').trim(),
      englishSpeech,
      hausaSpeech,
      hausaAvailable,
      protocolNotes: Array.isArray(parsed.protocolNotes)
        ? parsed.protocolNotes.slice(0, 4).map((s) => String(s))
        : [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to generate speech right now.';
    console.error('Generate speech error:', message);
    res.status(500).json({ error: `Speech generation failed: ${message}` });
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
