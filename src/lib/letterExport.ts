/**
 * Self-contained printable A4 letterhead exporter for DZPF official documents.
 * Works inside mobile WebViews/iframes where window.print() is often blocked.
 * Embeds the DZPF logo as a base64 data URL when reachable so the exported file
 * looks complete offline and prints cleanly to PDF from any browser.
 */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageUrl(url: string): string {
  const trimmed = url.trim();
  if (
    /^https?:\/\//i.test(trimmed) ||
    /^\/(?!\/)/.test(trimmed) ||
    /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

async function resolveLogoDataUrl(logoSrc: string): Promise<string> {
  const safeSrc = sanitizeImageUrl(logoSrc);
  if (!safeSrc) return '';
  try {
    const res = await fetch(safeSrc, { mode: 'cors' });
    if (!res.ok) return safeSrc;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : safeSrc;
        resolve(sanitizeImageUrl(result) || safeSrc);
      };
      reader.onerror = () => resolve(safeSrc);
      reader.readAsDataURL(blob);
    });
  } catch {
    return safeSrc;
  }
}

export interface PrintableLetterPayload {
  filename: string;
  logoSrc: string;
  refNumber: string;
  dateLabel: string;
  recipientName: string;
  recipientAddress?: string;
  subject: string;
  /** Plain text body (escaped & line-break preserved). */
  bodyText: string;
  /** Optional schedule rows shown in a crisp green/gold table (for VIP visit invitations). */
  scheduleRows?: { label: string; value: string }[];
  signatories: { name: string; role: string }[];
}

export function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'dzpf-letter';
}

export async function downloadPrintableLetterHtml(
  payload: PrintableLetterPayload
): Promise<void> {
  const logoUrl = escapeHtml(await resolveLogoDataUrl(payload.logoSrc));
  const safeRef = escapeHtml(payload.refNumber);
  const safeDate = escapeHtml(payload.dateLabel);
  const safeRecipient = escapeHtml(payload.recipientName);
  const safeAddress = payload.recipientAddress
    ? `<div class="addr">${escapeHtml(payload.recipientAddress)}</div>`
    : '';
  const safeSubject = escapeHtml(payload.subject);
  const safeBody = escapeHtml(payload.bodyText);

  const scheduleHtml =
    payload.scheduleRows && payload.scheduleRows.length > 0
      ? `
      <div class="schedule">
        <div class="schedule-head">Proposed Visit Schedule</div>
        <table>
          <tbody>
            ${payload.scheduleRows
              .map(
                (r, idx) =>
                  `<tr class="${idx % 2 === 0 ? 'alt' : ''}">
                    <td class="lbl">${escapeHtml(r.label)}</td>
                    <td class="val">${escapeHtml(r.value)}</td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  const sigHtml = payload.signatories
    .map(
      (s) => `
      <div class="sig-col">
        <div class="sig-line"></div>
        <div class="sig-name">${escapeHtml(s.name)}</div>
        <div class="sig-role">${escapeHtml(s.role)}</div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeSubject} — DZPF</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 20px; background: #EEF2F0; font-family: Georgia, "Times New Roman", serif; color: #1A2925; }
    .toolbar { max-width: 794px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; background: #ffffff; border: 1px solid #DCE3E0; border-radius: 10px; padding: 10px 14px; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; }
    .toolbar button { background: #0B5345; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
    .sheet { position: relative; max-width: 794px; margin: 0 auto; background: #fff; border: 1px solid rgba(11,83,69,0.28); border-radius: 8px; overflow: hidden; box-shadow: 0 10px 28px rgba(7,56,47,0.08); }
    .watermark { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 320px; height: 320px; border-radius: 50%; object-fit: cover; opacity: 0.05; pointer-events: none; }
    .header { position: relative; background: #0B5345; color: #fff; padding: 22px 28px; display: flex; align-items: center; gap: 18px; border-bottom: 4px solid #D4AC0D; font-family: system-ui, -apple-system, sans-serif; }
    .logo-ring { background: #fff; border-radius: 50%; padding: 4px; border: 2px solid #D4AC0D; flex-shrink: 0; }
    .logo-ring img { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; display: block; }
    .eyebrow { font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; color: #FCF6DE; font-weight: 600; }
    .org { font-size: 20px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin: 4px 0 3px; line-height: 1.2; }
    .org span.u { border-bottom: 2px solid #D4AC0D; padding-bottom: 2px; display: inline-block; }
    .org span.gold { color: #D4AC0D; }
    .motto { font-size: 12px; font-style: italic; color: #FCF6DE; margin: 2px 0 0; }
    .meta-addr { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255,255,255,0.88); margin-top: 6px; }
    .meta-contact { font-size: 11px; font-family: ui-monospace, monospace; color: #FCF6DE; margin-top: 2px; }
    .refbar { position: relative; background: #F2F7F5; border-bottom: 1px solid #D4DFD9; padding: 10px 30px; display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 12px; font-family: system-ui, -apple-system, sans-serif; }
    .refbar b { text-transform: uppercase; letter-spacing: 0.08em; }
    .ref-lbl { color: #8A6D07; }
    .date-lbl { color: #0B5345; }
    .content { position: relative; padding: 28px 32px; font-size: 14px; line-height: 1.75; }
    .to-lbl { font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #8A6D07; }
    .recipient { font-family: system-ui, sans-serif; font-size: 15px; font-weight: 800; text-transform: uppercase; color: #0B5345; margin-top: 2px; }
    .addr { font-size: 12.5px; font-style: italic; color: #3C504A; margin-top: 2px; }
    .subject { margin: 18px 0; padding: 11px 16px; background: #F6FAF8; border-top: 1px solid rgba(11,83,69,0.25); border-bottom: 1px solid rgba(11,83,69,0.25); text-align: center; font-family: system-ui, sans-serif; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #0B5345; }
    .subject .rule { width: 96px; height: 2px; background: #D4AC0D; margin: 6px auto 0; }
    .body { white-space: pre-wrap; margin: 14px 0; }
    .schedule { margin: 18px 0; border: 1px solid rgba(11,83,69,0.25); border-radius: 6px; overflow: hidden; font-family: system-ui, sans-serif; font-size: 12px; page-break-inside: avoid; }
    .schedule-head { background: #0B5345; color: #FCF6DE; padding: 7px 14px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.15em; }
    .schedule table { width: 100%; border-collapse: collapse; }
    .schedule tr.alt { background: #F9FCFA; }
    .schedule td { padding: 8px 14px; border-top: 1px solid #DCE3E0; }
    .schedule td.lbl { width: 165px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #8A6D07; }
    .schedule td.val { font-weight: 600; color: #0F1E1A; }
    .signoff { margin-top: 28px; page-break-inside: avoid; font-family: system-ui, sans-serif; }
    .signoff-head { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #52635D; margin-bottom: 18px; }
    .signoff-head span { color: #0B5345; border-bottom: 2px solid #D4AC0D; padding-bottom: 1px; }
    .sigs { display: flex; gap: 36px; flex-wrap: wrap; }
    .sig-col { flex: 1; min-width: 180px; }
    .sig-line { height: 34px; border-bottom: 1px solid rgba(11,83,69,0.65); max-width: 210px; margin-bottom: 6px; }
    .sig-name { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #0B5345; }
    .sig-role { font-size: 11px; font-style: italic; color: #52635D; }
    .footer { position: relative; background: #0B5345; border-top: 3px solid #D4AC0D; padding: 10px 24px; text-align: center; color: #fff; font-family: system-ui, sans-serif; }
    .footer .t1 { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #FCF6DE; }
    .footer .t2 { font-size: 9.5px; font-style: italic; color: rgba(255,255,255,0.88); margin-top: 2px; }
    @page { size: A4; margin: 10mm; }
    @media print {
      body { padding: 0; background: #fff; }
      .toolbar { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>DZPF Official Letter</strong> · Open this file anytime or tap Print to save as PDF.</span>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <img class="watermark" src="${logoUrl}" alt="" />
    <div class="header">
      <div class="logo-ring"><img src="${logoUrl}" alt="DZPF Official Logo" /></div>
      <div>
        <div class="eyebrow">Official Correspondence · Katsina State, Nigeria</div>
        <div class="org"><span class="u">DAURA ZONE PROGRESSIVE FORUM <span class="gold">(DZPF)</span></span></div>
        <div class="motto">&ldquo;Unity, Progress &amp; Sustainable Grassroots Development&rdquo;</div>
        <div class="meta-addr">Yandoma Ward, Ingawa LGA · Kwado · Katsina North Senatorial District</div>
        <div class="meta-contact">TEL: 08034415491 &nbsp;|&nbsp; EMAIL: ismailyahaya4real@gmail.com</div>
      </div>
    </div>
    <div class="refbar">
      <div><b class="ref-lbl">Our Ref:</b> <span style="font-family:ui-monospace,monospace;font-weight:700">${safeRef}</span></div>
      <div><b class="date-lbl">Date:</b> <span style="font-style:italic;font-weight:600">${safeDate}</span></div>
    </div>
    <div class="content">
      <div class="to-lbl">To:</div>
      <div class="recipient">${safeRecipient}</div>
      ${safeAddress}
      <div class="subject">${safeSubject}<div class="rule"></div></div>
      <div class="body">${safeBody}</div>
      ${scheduleHtml}
      <div class="signoff">
        <div class="signoff-head">Yours Faithfully, <span>FOR: DAURA ZONE PROGRESSIVE FORUM (DZPF)</span></div>
        <div class="sigs">${sigHtml}</div>
      </div>
    </div>
    <div class="footer">
      <div class="t1">Daura Zone · 12 Local Government Areas of Katsina North Senatorial District</div>
      <div class="t2">Daura · Baure · Zango · Mai&rsquo;adua · Sandamu · Mashi · Mani · Dutsi · Ingawa · Kusada · Kankia · Bindawa</div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(payload.filename)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
