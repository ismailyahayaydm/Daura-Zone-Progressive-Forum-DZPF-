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
  const mode =
    body.mode === 'refine' || body.mode === 'translate_hausa' ? body.mode : 'generate';
  const audienceType = sanitizeField(body.audienceType, 90) || 'State House of Assembly';
  const recipientName = sanitizeField(body.recipientName, 140);
  const recipientTitle = sanitizeField(body.recipientTitle, 140);
  const occasion = sanitizeField(body.occasion, 180) || 'Official Courtesy Visit & Policy Engagement';
  const lgaFocus = sanitizeField(body.lgaFocus, 160) || 'Daura Zone (12 LGAs of Katsina North)';
  const tone = sanitizeField(body.tone, 100) || 'Statesmanlike & Diplomatic';
  const duration =
    body.duration === 'short' || body.duration === 'keynote' ? body.duration : 'standard';
  const speakerName = sanitizeField(body.speakerName, 120) || 'Ismail Yahaya';
  const speakerRole = sanitizeField(body.speakerRole, 120) || 'Coordinator, DZPF';
  const keyPoints = sanitizeField(body.keyPoints, 2000);
  const existingSpeech = sanitizeField(body.existingSpeech, 8000);
  const refineInstruction = sanitizeField(body.refineInstruction, 300);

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
You craft dignified, eloquent, persuasive, and protocol-accurate political and civic speeches and statements delivered by DZPF leaders to State/Federal Reps, Senators, VCs, LGA Chairmen, Commissioners, and Traditional Rulers.
CRITICAL MULTI-STYLE REQUIREMENT: You must generate THREE (3) distinct political statement styles for the user to choose from:
1. styleId "diplomatic": Diplomatic & Gracious (Focus on high-level courtesy, partnership, respect, and mutual collaboration).
2. styleId "policy": Persuasive Policy & Constituency Advocacy (Focus on specific development priorities, youth empowerment, education, infrastructure across the 12 LGAs).
3. styleId "grassroots": Grassroots Unity & Mobilization (Focus on community solidarity, progressive civic action, and direct ward-level engagement).
For EACH of the 3 styles, provide both a polished English version and an eloquent, formal Northern Nigerian Hausa version.
SPEECHCRAFT & POLITICAL PROTOCOL RULES:
1. Open with impeccable Nigerian & Katsina State order of protocol tailored to "${audienceType}".
2. Balance civic statesmanship, progressive political persuasion, constructive partnership, and measurable grassroots priorities across Katsina North (12 LGAs).
3. Never invent unprovided statistics or financial figures. Do not use markdown bold/headers inside speech text.`;

  let userPrompt = '';
  if (mode === 'translate_hausa') {
    userPrompt = `Task: Preserve the speech below AND deliver 3 distinct style adaptations (Diplomatic, Policy Advocacy, Grassroots Unity) in both English and formal Northern Nigerian Hausa suitable for Daura Zone / Katsina State.
Target Audience: ${audienceType} (${recipientName || 'Official Dignitary'}, ${recipientTitle || audienceType})
Speaker: ${speakerName} (${speakerRole})

Speech to translate/adapt:
${existingSpeech}`;
  } else if (mode === 'refine') {
    userPrompt = `Task: Refine the speech according to this instruction: "${refineInstruction || 'Elevate political statesmanship, clarity, and diplomatic impact'}".
Target Audience: ${audienceType} (${recipientName || 'Official Dignitary'})
Provide 3 distinct refined styles (diplomatic, policy, grassroots) in both English and formal Hausa.`;
  } else {
    userPrompt = `Task: Write 3 distinct statesmanlike political & civic statement styles for live delivery to politicians.
Audience Category: ${audienceType}
Recipient Name: ${recipientName || '[Dignitary Name]'}
Recipient Official Title / Office: ${recipientTitle || audienceType}
Occasion / Forum: ${occasion}
Zone / LGA Focus: ${lgaFocus}
Tone & Political Style: ${tone}
Target Length: ${lengthGuidance}
Speaker: ${speakerName} (${speakerRole})

Key Talking Points / Priorities Provided by Admin:
${keyPoints || 'Express solidarity, highlight Katsina North grassroots development priorities (education, youth empowerment, agriculture, rural infrastructure), and propose structured collaboration between the dignitary office and DZPF.'}`;
  }

  try {
    const geminiClient = new GoogleGenAI({ apiKey });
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
              styles: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    styleId: { type: 'string' },
                    styleName: { type: 'string' },
                    titleEn: { type: 'string' },
                    titleHa: { type: 'string' },
                    englishSpeech: { type: 'string' },
                    hausaSpeech: { type: 'string' },
                  },
                  required: ['styleId', 'styleName', 'titleEn', 'titleHa', 'englishSpeech', 'hausaSpeech'],
                },
              },
              protocolNotes: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['styles', 'protocolNotes'],
          },
        },
        store: false,
      }),
      45_000,
      'AI Speech Generator'
    );

    const raw = (interaction.output_text || '').trim();
    if (!raw) {
      res.status(502).json({ error: 'Speechwriter AI returned an empty response. Please try again.' });
      return;
    }

    let parsed: {
      styles?: Array<{
        styleId: string;
        styleName: string;
        titleEn: string;
        titleHa: string;
        englishSpeech: string;
        hausaSpeech: string;
      }>;
      protocolNotes?: string[];
    };
    try {
      parsed = safeParseJson(raw);
    } catch {
      res.status(502).json({ error: 'Could not parse AI speech styles output. Please try again.' });
      return;
    }

    const styles = Array.isArray(parsed.styles) && parsed.styles.length > 0 ? parsed.styles : [];
    if (styles.length === 0) {
      res.status(502).json({ error: 'AI returned blank speech styles. Please try again.' });
      return;
    }

    res.status(200).json({
      styles,
      protocolNotes: Array.isArray(parsed.protocolNotes)
        ? parsed.protocolNotes.slice(0, 4).map((s) => String(s))
        : [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to generate speech right now.';
    console.error('Generate speech error:', message);
    res.status(500).json({ error: `Speech generation failed: ${message}` });
  }
}
