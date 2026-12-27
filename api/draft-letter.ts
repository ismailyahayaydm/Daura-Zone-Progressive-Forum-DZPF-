import { GoogleGenAI } from '@google/genai';

function sanitizeField(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s. Please try again.`)),
      ms
    );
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

export default async function handler(req: any, res: any) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured on this server. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables and redeploy.',
    });
    return;
  }

  const body = parseBody(req);
  const template = sanitizeField(body.template, 60) || 'Official Letter';
  const language = body.language === 'ha' ? 'ha' : 'en';
  const recipientName = sanitizeField(body.recipientName, 140);
  const recipientAddress = sanitizeField(body.recipientAddress, 240);
  const subject = sanitizeField(body.subject, 180);
  const keyPoints = sanitizeField(body.keyPoints, 1500);
  const meetingDate = sanitizeField(body.meetingDate, 80);
  const venue = sanitizeField(body.venue, 180);
  const signatoryName = sanitizeField(body.signatoryName, 120);
  const signatoryRole = sanitizeField(body.signatoryRole, 120);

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
    const geminiClient = new GoogleGenAI({ apiKey });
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
      25_000,
      'AI drafting'
    );

    const draft = (interaction.output_text || '').trim();
    if (!draft) {
      res.status(502).json({ error: 'Drafting model returned an empty response. Please try again.' });
      return;
    }

    res.status(200).json({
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
}
