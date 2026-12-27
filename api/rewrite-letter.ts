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

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'OPENROUTER_API_KEY is not configured on this server. Add OPENROUTER_API_KEY in Vercel Project Settings → Environment Variables and redeploy.',
    });
    return;
  }

  const body = parseBody(req);
  const text = sanitizeField(body.text, 4000);
  const context = sanitizeField(body.context, 120) || 'Official Letter / Invitation';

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
- Preserve sensible paragraph breaks.
Return ONLY valid JSON in this exact format, no other text:
{"isEnglish": true, "rewritten": "...", "reason": "..."}`;

  try {
    const models = ['openrouter/free', 'z-ai/glm-5.3:free', 'google/gemma-4-31b-it:free', 'prime-intellect/intellect-4:free', 'particle-ai/particle-1:free', 'nvidia/nemotron-3.5-lightning:free'];
    let raw = '';
    let lastError = '';

    for (const model of models) {
      try {
        const response = await withTimeout(
          fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://daura-zone-progressive-forum-dzpf-dr1vm0mu9-ismail-yahaya.vercel.app',
              'X-Title': 'DZPF Letter Writer',
            },
            body: JSON.stringify({
              model: model,
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: `Document Type: ${context}\n\nText to review and rewrite:\n${text}` },
              ],
              temperature: 0.3,
            }),
          }),
          30000,
          'AI rewrite'
        );

        if (!response.ok) {
          const errText = await response.text();
          lastError = `${model}: ${response.status} ${errText.slice(0, 200)}`;
          console.error(`OpenRouter ${model} failed:`, response.status, errText);
          continue;
        }

        const data: any = await response.json();
        raw = (data?.choices?.[0]?.message?.content || data?.choices?.[0]?.message?.reasoning || '').trim();
        if (raw) break;
      } catch (e: any) {
        lastError = `${model}: ${e?.message || e}`;
        console.error(`OpenRouter ${model} error:`, e);
        continue;
      }
    }

    if (!raw) {
      res.status(502).json({ error: `Rewrite service returned an empty response. Last error: ${lastError || 'All free models failed'}. Please try again in 1 minute.` });
      return;
    }

    let parsed: { isEnglish?: boolean; rewritten?: string; reason?: string };
    try {
      parsed = safeParseJson(raw);
    } catch {
      // Fallback: model returned plain text instead of JSON - use it directly
      if (raw.length > 20) {
        res.status(200).json({
          skipped: false,
          rewritten: raw,
          notice: 'Done! Rewritten in clear, simple English above.',
        });
        return;
      }
      res.status(502).json({ error: 'Could not parse rewrite response. Please try again.' });
      return;
    }

    if (!parsed.isEnglish) {
      res.status(200).json({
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
      // Fallback: if JSON had no rewritten field but raw looks like text, use raw
      if (raw.length > 20) {
        res.status(200).json({
          skipped: false,
          rewritten: raw,
          notice: 'Done! Rewritten in clear, simple English above.',
        });
        return;
      }
      res.status(502).json({ error: 'Rewrite returned empty text. Please try again.' });
      return;
    }

    res.status(200).json({
      skipped: false,
      rewritten,
      notice: 'Done! Rewritten in clear, simple English above.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to rewrite text right now.';
    console.error('Rewrite letter error:', message);
    res.status(500).json({ error: `Rewrite failed: ${message}` });
  }
}
