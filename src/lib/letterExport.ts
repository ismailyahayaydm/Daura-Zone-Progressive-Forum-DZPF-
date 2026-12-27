import writeXlsxFile from 'write-excel-file/universal-single-thread';
import type { Image, Row } from 'write-excel-file/universal-single-thread';

/**
 * Self-contained official document & invitation exporters for DZPF.
 * Primary export: genuine `.xlsx` Excel workbook (works 100% offline in
 * Microsoft Excel, Google Sheets, and WPS Office on Android/iOS/Desktop without
 * requiring a PDF reader).
 * Secondary export: printable A4 HTML letterhead with embedded base64 logo.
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

async function resolveLogoExcelImage(logoSrc: string): Promise<Image | undefined> {
  if (typeof fetch !== 'function') return undefined;
  const safeSrc = sanitizeImageUrl(logoSrc);
  if (!safeSrc) return undefined;
  try {
    const res = await fetch(safeSrc, { mode: 'cors' });
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const mime =
      blob.type === 'image/png' || blob.type === 'image/jpeg'
        ? blob.type
        : /\.png($|\?)/i.test(safeSrc)
          ? 'image/png'
          : 'image/jpeg';
    const content = await blob.arrayBuffer();
    if (!content || content.byteLength === 0) return undefined;
    return {
      content,
      contentType: mime,
      width: 66,
      height: 66,
      dpi: 96,
      anchor: { row: 1, column: 1 },
      offsetX: 14,
      offsetY: 6,
      title: 'DZPF Official Seal',
      description: 'Daura Zone Progressive Forum Logo',
    };
  } catch {
    return undefined;
  }
}

export interface RsvpReplyConfig {
  /** Coordinator/Secretary phone or WhatsApp number where the dignitary replies. */
  phone: string;
  /** Optional email address where the dignitary can send their reply. */
  email?: string;
  /** Optional custom role label for the reply desk (e.g., "Coordinator, DZPF"). */
  contactLabel?: string;
  /** Whether to include a tear-off / interactive reply slip (Date & Time confirmation). */
  includeSlip?: boolean;
  /** If true, uses palace/royal-appropriate wording for Traditional Rulers / Emirs. */
  isTraditionalRuler?: boolean;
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
  /** Optional schedule section heading (e.g., "Visit Details & Recipient Scheduling"). */
  scheduleTitle?: string;
  /** Optional schedule rows shown in a crisp green/gold table (for VIP visit invitations). */
  scheduleRows?: { label: string; value: string; editableHint?: boolean }[];
  signatories: { name: string; role: string }[];
  /** Optional custom worksheet name (max 31 chars, Excel rules enforced). */
  sheetName?: string;
  /** Optional RSVP / Date & Time send-back reply slip config. */
  rsvpReply?: RsvpReplyConfig;
}

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('234') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `234${digits.slice(1)}`;
  return digits;
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'dzpf-letter'
  );
}

function sanitizeSheetName(name?: string): string {
  const cleaned = (name || 'DZPF Document')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || 'DZPF Document';
}

function estimateWrappedRowHeight(text: string, charsPerLine = 82): number {
  const lines = text
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  return Math.max(22, lines * 16 + 10);
}

export function buildLetterExcelRows(payload: PrintableLetterPayload): Row[] {
  const rows: Row[] = [
    // Row 1: DZPF Header Banner (Logo anchored in Col A, Title spans Col B–D)
    [
      {
        value: '',
        backgroundColor: '#0B5345',
        bottomBorderColor: '#D4AC0D',
        bottomBorderStyle: 'thick',
        height: 60,
      },
      {
        value: `DAURA ZONE PROGRESSIVE FORUM (DZPF)\n"Unity, Progress & Sustainable Grassroots Development"\nYandoma Ward, Ingawa LGA · Katsina North Senatorial District\nTEL: ${payload.rsvpReply?.phone?.trim() || '08034415491'}  |  EMAIL: ${payload.rsvpReply?.email?.trim() || 'ismailyahaya4real@gmail.com'}`,
        type: String,
        columnSpan: 3,
        backgroundColor: '#0B5345',
        textColor: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 11,
        align: 'left',
        alignVertical: 'center',
        wrap: true,
        height: 60,
        bottomBorderColor: '#D4AC0D',
        bottomBorderStyle: 'thick',
      },
      null,
      null,
    ],
    // Row 2: Ref & Date Bar
    [
      {
        value: 'OUR REF:',
        type: String,
        backgroundColor: '#F2F7F5',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        height: 22,
        bottomBorderColor: '#D4DFD9',
        bottomBorderStyle: 'thin',
      },
      {
        value: payload.refNumber,
        type: String,
        backgroundColor: '#F2F7F5',
        textColor: '#0F1E1A',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        bottomBorderColor: '#D4DFD9',
        bottomBorderStyle: 'thin',
      },
      {
        value: 'DATE ISSUED:',
        type: String,
        backgroundColor: '#F2F7F5',
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        bottomBorderColor: '#D4DFD9',
        bottomBorderStyle: 'thin',
      },
      {
        value: payload.dateLabel,
        type: String,
        backgroundColor: '#F2F7F5',
        textColor: '#0F1E1A',
        fontStyle: 'italic',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        bottomBorderColor: '#D4DFD9',
        bottomBorderStyle: 'thin',
      },
    ],
    // Spacer
    [{ value: '', height: 8 }],
    // Recipient
    [
      {
        value: 'TO:',
        type: String,
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        height: 22,
      },
      {
        value: payload.recipientName,
        type: String,
        columnSpan: 3,
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 12,
        alignVertical: 'center',
        wrap: true,
      },
      null,
      null,
    ],
  ];

  if (payload.recipientAddress) {
    rows.push([
      {
        value: 'OFFICE / ADDRESS:',
        type: String,
        textColor: '#52635D',
        fontWeight: 'bold',
        fontSize: 10,
        alignVertical: 'center',
        height: 22,
      },
      {
        value: payload.recipientAddress,
        type: String,
        columnSpan: 3,
        textColor: '#3C504A',
        fontStyle: 'italic',
        fontSize: 10,
        alignVertical: 'center',
        wrap: true,
        height: estimateWrappedRowHeight(payload.recipientAddress, 62),
      },
      null,
      null,
    ]);
  }

  // Subject bar
  rows.push([
    {
      value: 'SUBJECT:',
      type: String,
      backgroundColor: '#F6FAF8',
      textColor: '#8A6D07',
      fontWeight: 'bold',
      fontSize: 10,
      alignVertical: 'center',
      topBorderColor: '#0B5345',
      topBorderStyle: 'thin',
      bottomBorderColor: '#D4AC0D',
      bottomBorderStyle: 'medium',
      height: 26,
    },
    {
      value: payload.subject.toUpperCase(),
      type: String,
      columnSpan: 3,
      backgroundColor: '#F6FAF8',
      textColor: '#0B5345',
      fontWeight: 'bold',
      fontSize: 11,
      alignVertical: 'center',
      wrap: true,
      topBorderColor: '#0B5345',
      topBorderStyle: 'thin',
      bottomBorderColor: '#D4AC0D',
      bottomBorderStyle: 'medium',
      height: Math.max(26, estimateWrappedRowHeight(payload.subject, 62)),
    },
    null,
    null,
  ]);

  rows.push([{ value: '', height: 10 }]);

  // Body paragraphs (each paragraph wrapped cleanly across 4 columns)
  const paragraphs = payload.bodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs.length > 0 ? paragraphs : [payload.bodyText]) {
    rows.push([
      {
        value: para,
        type: String,
        columnSpan: 4,
        textColor: '#1A2925',
        fontSize: 11,
        align: 'left',
        alignVertical: 'top',
        wrap: true,
        height: estimateWrappedRowHeight(para, 86),
      },
      null,
      null,
      null,
    ]);
  }

  // Schedule table (VIP invitations / event schedules)
  if (payload.scheduleRows && payload.scheduleRows.length > 0) {
    rows.push([{ value: '', height: 10 }]);
    rows.push([
      {
        value: (payload.scheduleTitle || 'VISIT DETAILS & SCHEDULING').toUpperCase(),
        type: String,
        columnSpan: 4,
        backgroundColor: '#0B5345',
        textColor: '#FCF6DE',
        fontWeight: 'bold',
        fontSize: 10,
        align: 'left',
        alignVertical: 'center',
        height: 24,
      },
      null,
      null,
      null,
    ]);

    payload.scheduleRows.forEach((item, idx) => {
      const rowBg = item.editableHint ? '#FFFDF2' : idx % 2 === 0 ? '#F9FCFA' : '#FFFFFF';
      rows.push([
        {
          value: item.label.toUpperCase(),
          type: String,
          backgroundColor: rowBg,
          textColor: '#8A6D07',
          fontWeight: 'bold',
          fontSize: 10,
          alignVertical: 'center',
          wrap: true,
          borderColor: '#DCE3E0',
          borderStyle: 'thin',
          height: 24,
        },
        {
          value: item.value,
          type: String,
          columnSpan: 3,
          backgroundColor: rowBg,
          textColor: item.editableHint ? '#0B5345' : '#0F1E1A',
          fontWeight: 'bold',
          fontSize: 10,
          alignVertical: 'center',
          wrap: true,
          borderColor: '#DCE3E0',
          borderStyle: 'thin',
          height: Math.max(24, estimateWrappedRowHeight(item.value, 62)),
        },
        null,
        null,
      ]);
    });
  }

  // Signatories
  if (payload.signatories.length > 0) {
    rows.push([{ value: '', height: 12 }]);
    rows.push([
      {
        value: 'Yours Faithfully, FOR: DAURA ZONE PROGRESSIVE FORUM (DZPF)',
        type: String,
        columnSpan: 4,
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 10,
        height: 22,
      },
      null,
      null,
      null,
    ]);

    for (let i = 0; i < payload.signatories.length; i += 2) {
      const left = payload.signatories[i];
      const right = payload.signatories[i + 1];

      rows.push([
        {
          value: '____________________________',
          type: String,
          columnSpan: 2,
          textColor: '#0B5345',
          height: 26,
          alignVertical: 'bottom',
        },
        null,
        right
          ? {
              value: '____________________________',
              type: String,
              columnSpan: 2,
              textColor: '#0B5345',
              height: 26,
              alignVertical: 'bottom',
            }
          : null,
        null,
      ]);

      rows.push([
        {
          value: left.name.toUpperCase(),
          type: String,
          columnSpan: 2,
          textColor: '#0B5345',
          fontWeight: 'bold',
          fontSize: 11,
          height: 18,
        },
        null,
        right
          ? {
              value: right.name.toUpperCase(),
              type: String,
              columnSpan: 2,
              textColor: '#0B5345',
              fontWeight: 'bold',
              fontSize: 11,
              height: 18,
            }
          : null,
        null,
      ]);

      rows.push([
        {
          value: left.role,
          type: String,
          columnSpan: 2,
          textColor: '#52635D',
          fontStyle: 'italic',
          fontSize: 10,
          height: 18,
        },
        null,
        right
          ? {
              value: right.role,
              type: String,
              columnSpan: 2,
              textColor: '#52635D',
              fontStyle: 'italic',
              fontSize: 10,
              height: 18,
            }
          : null,
        null,
      ]);
    }
  }

  // Footer Band
  rows.push([{ value: '', height: 10 }]);
  rows.push([
    {
      value:
        'Daura Zone · 12 Local Government Areas of Katsina North Senatorial District\nDaura · Baure · Zango · Mai\'adua · Sandamu · Mashi · Mani · Dutsi · Ingawa · Kusada · Kankia · Bindawa',
      type: String,
      columnSpan: 4,
      backgroundColor: '#0B5345',
      textColor: '#FCF6DE',
      fontWeight: 'bold',
      fontSize: 9,
      align: 'center',
      alignVertical: 'center',
      wrap: true,
      topBorderColor: '#D4AC0D',
      topBorderStyle: 'thick',
      height: 32,
    },
    null,
    null,
    null,
  ]);

  // Attach Fill-and-Send-Back Reply Form directly below the invitation letter on Sheet 1
  // so mobile viewers (WhatsApp/Drive/WPS) always see it attached without switching tabs.
  if (payload.rsvpReply?.includeSlip) {
    rows.push([{ value: '', height: 14 }]);
    rows.push([
      {
        value: '✂  ATTACHED COPY — FILL-AND-SEND-BACK REPLY FORM  (COMPLETE BELOW & RETURN)',
        type: String,
        columnSpan: 4,
        backgroundColor: '#FCF6DE',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        topBorderColor: '#8A6D07',
        topBorderStyle: 'dashed',
        bottomBorderColor: '#8A6D07',
        bottomBorderStyle: 'dashed',
        height: 26,
      },
      null,
      null,
      null,
    ]);
    rows.push([{ value: '', height: 6 }]);
    rows.push(...buildReplySlipExcelRows(payload));
  }

  return rows;
}

export function buildReplySlipExcelRows(payload: PrintableLetterPayload): Row[] {
  const rsvpPhone = payload.rsvpReply?.phone?.trim() || '08034415491';
  const rsvpEmail = payload.rsvpReply?.email?.trim() || 'ismailyahaya4real@gmail.com';
  const contactLabel = payload.rsvpReply?.contactLabel?.trim() || 'Coordinator, DZPF';
  const isRoyal = Boolean(payload.rsvpReply?.isTraditionalRuler);

  return [
    [
      {
        value: 'DAURA ZONE PROGRESSIVE FORUM (DZPF) — OFFICIAL VISIT REPLY / RSVP FORM',
        type: String,
        columnSpan: 4,
        backgroundColor: '#0B5345',
        textColor: '#FCF6DE',
        fontWeight: 'bold',
        fontSize: 12,
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        height: 38,
        bottomBorderColor: '#D4AC0D',
        bottomBorderStyle: 'thick',
      },
      null,
      null,
      null,
    ],
    [
      {
        value: isRoyal
          ? 'Please kindly enter your preferred Date & Time in the cream boxes below, then return this file or send the date & time to our Secretariat via WhatsApp / Email.'
          : 'Please type your confirmed Date & Time in the cream boxes below, then send this file (or a photo/WhatsApp message) back to DZPF Secretariat.',
        type: String,
        columnSpan: 4,
        backgroundColor: '#F2F7F5',
        textColor: '#0F1E1A',
        fontStyle: 'italic',
        fontSize: 10,
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        height: 34,
        bottomBorderColor: '#DCE3E0',
        bottomBorderStyle: 'thin',
      },
      null,
      null,
      null,
    ],
    [{ value: '', height: 8 }],
    [
      {
        value: 'REFERENCE NUMBER:',
        type: String,
        backgroundColor: '#F6FAF8',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#DCE3E0',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 24,
      },
      {
        value: payload.refNumber,
        type: String,
        columnSpan: 3,
        backgroundColor: '#F6FAF8',
        textColor: '#0F1E1A',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#DCE3E0',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: isRoyal ? 'FROM (ROYAL OFFICE):' : 'FROM (DIGNITARY):',
        type: String,
        backgroundColor: '#F6FAF8',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#DCE3E0',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 24,
      },
      {
        value: payload.recipientName,
        type: String,
        columnSpan: 3,
        backgroundColor: '#F6FAF8',
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 11,
        borderColor: '#DCE3E0',
        borderStyle: 'thin',
        alignVertical: 'center',
        wrap: true,
      },
      null,
      null,
    ],
    ...(payload.recipientAddress
      ? ([
          [
            {
              value: isRoyal ? 'PALACE / ADDRESS:' : 'OFFICE / ADDRESS:',
              type: String,
              backgroundColor: '#F6FAF8',
              textColor: '#8A6D07',
              fontWeight: 'bold',
              fontSize: 10,
              borderColor: '#DCE3E0',
              borderStyle: 'thin',
              alignVertical: 'center',
              height: 24,
            },
            {
              value: payload.recipientAddress,
              type: String,
              columnSpan: 3,
              backgroundColor: '#F6FAF8',
              textColor: '#3C504A',
              fontStyle: 'italic',
              fontSize: 10,
              borderColor: '#DCE3E0',
              borderStyle: 'thin',
              alignVertical: 'center',
              wrap: true,
            },
            null,
            null,
          ],
        ] as Row[])
      : []),
    [{ value: '', height: 10 }],
    [
      {
        value: 'TO BE COMPLETED BY RECIPIENT / PERSONAL ASSISTANT / PALACE SECRETARY',
        type: String,
        columnSpan: 4,
        backgroundColor: '#0B5345',
        textColor: '#FCF6DE',
        fontWeight: 'bold',
        fontSize: 10,
        align: 'left',
        alignVertical: 'center',
        height: 24,
      },
      null,
      null,
      null,
    ],
    [
      {
        value: 'CONFIRMED VISIT DATE *',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 30,
      },
      {
        value: '____ / ____ / 202__',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: 'CONFIRMED VISIT TIME *',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 30,
      },
      {
        value: '____ : ____  AM / PM',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0B5345',
        fontWeight: 'bold',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: isRoyal ? 'PALACE / MEETING VENUE' : 'CONFIRMED VENUE / OFFICE',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 30,
      },
      {
        value: '',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0F1E1A',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: isRoyal ? 'PALACE SECRETARY / REP' : 'CONTACT OFFICER / PA NAME',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 28,
      },
      {
        value: '',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0F1E1A',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: 'REPLY PHONE / WHATSAPP',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 28,
      },
      {
        value: '',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0F1E1A',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
      },
      null,
      null,
    ],
    [
      {
        value: 'PROTOCOL NOTES / INSTRUCTIONS',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'top',
        wrap: true,
        height: 44,
      },
      {
        value: '',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0F1E1A',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'top',
        wrap: true,
      },
      null,
      null,
    ],
    [
      {
        value: 'SIGNATURE & OFFICIAL STAMP',
        type: String,
        backgroundColor: '#FFFDF2',
        textColor: '#8A6D07',
        fontWeight: 'bold',
        fontSize: 10,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'center',
        height: 36,
      },
      {
        value: '',
        type: String,
        columnSpan: 3,
        backgroundColor: '#FFFDF2',
        textColor: '#0F1E1A',
        fontSize: 11,
        borderColor: '#D4AC0D',
        borderStyle: 'thin',
        alignVertical: 'bottom',
      },
      null,
      null,
    ],
    [{ value: '', height: 10 }],
    [
      {
        value: `RETURN COMPLETED FORM TO:  ${contactLabel}  |  WHATSAPP / TEL: ${rsvpPhone}  |  EMAIL: ${rsvpEmail}`,
        type: String,
        columnSpan: 4,
        backgroundColor: '#0B5345',
        textColor: '#FCF6DE',
        fontWeight: 'bold',
        fontSize: 10,
        align: 'center',
        alignVertical: 'center',
        wrap: true,
        topBorderColor: '#D4AC0D',
        topBorderStyle: 'thick',
        height: 32,
      },
      null,
      null,
      null,
    ],
  ];
}

export async function buildLetterExcelBlob(
  payload: PrintableLetterPayload
): Promise<Blob> {
  const rows = buildLetterExcelRows(payload);
  const logoImage = await resolveLogoExcelImage(payload.logoSrc);
  const cols = [{ width: 24 }, { width: 32 }, { width: 22 }, { width: 32 }];

  if (payload.rsvpReply?.includeSlip) {
    const replyRows = buildReplySlipExcelRows(payload);
    const result = await writeXlsxFile([
      {
        data: rows,
        sheet: sanitizeSheetName(payload.sheetName || payload.refNumber),
        showGridLines: true,
        columns: cols,
        ...(logoImage ? { images: [logoImage] } : {}),
      },
      {
        data: replyRows,
        sheet: 'RSVP Reply Form',
        showGridLines: true,
        columns: cols,
      },
    ]);
    return result.toBlob();
  }

  const result = await writeXlsxFile(rows, {
    sheet: sanitizeSheetName(payload.sheetName || payload.refNumber),
    showGridLines: true,
    columns: cols,
    ...(logoImage ? { images: [logoImage] } : {}),
  });
  return result.toBlob();
}

export async function downloadLetterAsExcel(
  payload: PrintableLetterPayload
): Promise<void> {
  const blob = await buildLetterExcelBlob(payload);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.download = `${sanitizeFilename(payload.filename)}.xlsx`;
  document.body.appendChild(link);
  try {
    link.click();
  } catch {
    window.open(url, '_blank');
  }
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function buildPrintableLetterHtml(
  payload: PrintableLetterPayload,
  logoDataUrl: string
): string {
  const logoUrl = escapeHtml(logoDataUrl);
  const safeRef = escapeHtml(payload.refNumber);
  const safeDate = escapeHtml(payload.dateLabel);
  const safeRecipient = escapeHtml(payload.recipientName);
  const safeAddress = payload.recipientAddress
    ? `<div class="addr">${escapeHtml(payload.recipientAddress)}</div>`
    : '';
  const safeSubject = escapeHtml(payload.subject);
  const safeBody = escapeHtml(payload.bodyText);
  const safeScheduleTitle = escapeHtml(
    payload.scheduleTitle || 'Visit Details & Scheduling'
  );

  const includeSlip = Boolean(payload.rsvpReply?.includeSlip);
  const rsvpPhoneRaw = payload.rsvpReply?.phone?.trim() || '08034415491';
  const rsvpEmailRaw = payload.rsvpReply?.email?.trim() || 'ismailyahaya4real@gmail.com';
  const rsvpContactLabel = payload.rsvpReply?.contactLabel?.trim() || 'Coordinator, DZPF';
  const isRoyal = Boolean(payload.rsvpReply?.isTraditionalRuler);
  const waDigits = normalizeWhatsAppDigits(rsvpPhoneRaw);

  const safeRsvpPhone = escapeHtml(rsvpPhoneRaw);
  const safeRsvpEmail = escapeHtml(rsvpEmailRaw);
  const safeRsvpLabel = escapeHtml(rsvpContactLabel);

  const scheduleHtml =
    payload.scheduleRows && payload.scheduleRows.length > 0
      ? `
      <div class="schedule">
        <div class="schedule-head">${safeScheduleTitle}</div>
        <table>
          <tbody>
            ${payload.scheduleRows
              .map(
                (r, idx) =>
                  `<tr class="${idx % 2 === 0 ? 'alt' : ''}">
                    <td class="lbl">${escapeHtml(r.label)}</td>
                    <td class="val" ${
                      /date/i.test(r.label)
                        ? 'id="letter-date-cell"'
                        : /time/i.test(r.label)
                          ? 'id="letter-time-cell"'
                          : ''
                    }>${escapeHtml(r.value)}</td>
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

  const replySlipHtml = includeSlip
    ? `
    <div class="reply-slip">
      <div class="cut-line"><span>&#9986; OFFICIAL RESPONSE &amp; VISIT CONFIRMATION SLIP — KINDLY COMPLETE &amp; RETURN</span></div>
      <div class="reply-card">
        <div class="reply-head">
          <span>${isRoyal ? 'ROYAL PALACE / OFFICE' : 'RECIPIENT'} SCHEDULE CONFIRMATION</span>
          <span class="mono">REF: ${safeRef}</span>
        </div>
        <table class="reply-table">
          <tbody>
            <tr>
              <td class="rlbl">${isRoyal ? 'From (Royal Office)' : 'From (Dignitary)'}</td>
              <td class="rval" colspan="3">${safeRecipient}</td>
            </tr>
            <tr>
              <td class="rlbl">Confirmed Date</td>
              <td class="rval"><span id="slip-date">____ / ____ / 202__</span></td>
              <td class="rlbl">Confirmed Time</td>
              <td class="rval"><span id="slip-time">____ : ____ AM/PM</span></td>
            </tr>
            <tr>
              <td class="rlbl">${isRoyal ? 'Palace / Venue' : 'Confirmed Venue'}</td>
              <td class="rval" colspan="3"><span id="slip-venue">&nbsp;</span></td>
            </tr>
            <tr>
              <td class="rlbl">${isRoyal ? 'Palace Secretary / Rep' : 'PA / Contact Officer'}</td>
              <td class="rval"><span id="slip-officer">&nbsp;</span></td>
              <td class="rlbl">Phone / WhatsApp</td>
              <td class="rval"><span id="slip-phone">&nbsp;</span></td>
            </tr>
            <tr>
              <td class="rlbl">Protocol Notes</td>
              <td class="rval" colspan="3"><span id="slip-notes">&nbsp;</span></td>
            </tr>
            <tr>
              <td class="rlbl">Signature &amp; Stamp</td>
              <td class="rval sig-box" colspan="3">&nbsp;</td>
            </tr>
          </tbody>
        </table>
        <div class="reply-foot">
          Kindly return to <strong>${safeRsvpLabel}</strong> · WhatsApp/Tel: <strong>${safeRsvpPhone}</strong> · Email: <strong>${safeRsvpEmail}</strong>
        </div>
      </div>
    </div>`
    : '';

  const interactiveWidgetHtml = includeSlip
    ? `
    <section class="interactive-rsvp" id="interactive-rsvp" aria-label="Reply with Date and Time">
      <div class="ir-head">
        <strong>Reply Back With Your Preferred Date &amp; Time</strong>
        <span>(Screen only — automatically hidden when printing or saving as PDF)</span>
      </div>
      <p class="ir-desc">
        ${isRoyal ? 'Your Royal Highness / Palace Secretary' : 'Honourable / Distinguished Recipient / Personal Assistant'}:
        pick a convenient date and time below, then tap <strong>Send via WhatsApp</strong> or <strong>Send via Email</strong> to notify DZPF immediately — or tap <strong>Apply to Letter &amp; Print/PDF</strong>.
      </p>
      <div class="ir-grid">
        <label>
          <span>Confirmed Date *</span>
          <input type="date" id="rsvp-date-input" />
        </label>
        <label>
          <span>Confirmed Time *</span>
          <input type="time" id="rsvp-time-input" />
        </label>
        <label class="ir-span2">
          <span>${isRoyal ? 'Palace / Meeting Venue' : 'Office / Meeting Venue'}</span>
          <input type="text" id="rsvp-venue-input" placeholder="${escapeHtml(payload.recipientAddress || 'Enter venue or office address')}" />
        </label>
        <label>
          <span>${isRoyal ? 'Palace Secretary / Rep Name' : 'Responding Officer / PA Name'}</span>
          <input type="text" id="rsvp-officer-input" placeholder="Optional" />
        </label>
        <label>
          <span>Reply Contact Phone</span>
          <input type="tel" id="rsvp-phone-input" placeholder="Optional" />
        </label>
        <label class="ir-span2">
          <span>Additional Note / Protocol Instruction</span>
          <textarea id="rsvp-notes-input" rows="2" placeholder="Optional note (e.g., arrive 15 mins early, ask for PA)"></textarea>
        </label>
      </div>
      <div class="ir-actions">
        <button type="button" class="btn-wa" id="btn-send-wa">Send Date &amp; Time via WhatsApp</button>
        <button type="button" class="btn-mail" id="btn-send-mail">Send via Email</button>
        <button type="button" class="btn-apply" id="btn-apply-print">Apply to Letter &amp; Print / Save PDF</button>
      </div>
      <div class="ir-status" id="ir-status" role="status"></div>
    </section>
    <script id="dzpf-rsvp-config" type="application/json">${escapeJsonForScript({
      refNumber: payload.refNumber,
      recipientName: payload.recipientName,
      defaultVenue: payload.recipientAddress || '',
      waDigits,
      replyPhone: rsvpPhoneRaw,
      replyEmail: rsvpEmailRaw,
    })}</script>
    <script>
      (function () {
        var cfgEl = document.getElementById('dzpf-rsvp-config');
        if (!cfgEl) return;
        var cfg = JSON.parse(cfgEl.textContent || '{}');
        var dIn = document.getElementById('rsvp-date-input');
        var tIn = document.getElementById('rsvp-time-input');
        var vIn = document.getElementById('rsvp-venue-input');
        var oIn = document.getElementById('rsvp-officer-input');
        var pIn = document.getElementById('rsvp-phone-input');
        var nIn = document.getElementById('rsvp-notes-input');
        var statusEl = document.getElementById('ir-status');

        function formatDate(val) {
          if (!val) return '';
          var dt = new Date(val + 'T00:00:00');
          if (isNaN(dt.getTime())) return val;
          return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        }

        function formatTime(val) {
          if (!val) return '';
          var parts = val.split(':');
          if (parts.length < 2) return val;
          var h = parseInt(parts[0], 10);
          var m = parts[1];
          var ampm = h >= 12 ? 'PM' : 'AM';
          h = h % 12 || 12;
          return h + ':' + m + ' ' + ampm;
        }

        function syncSlip() {
          var fDate = formatDate(dIn.value) || '____ / ____ / 202__';
          var fTime = formatTime(tIn.value) || '____ : ____ AM/PM';
          var venue = vIn.value.trim() || cfg.defaultVenue || ' ';
          var officer = oIn.value.trim() || ' ';
          var phone = pIn.value.trim() || ' ';
          var notes = nIn.value.trim() || ' ';

          var sDate = document.getElementById('slip-date');
          var sTime = document.getElementById('slip-time');
          var sVenue = document.getElementById('slip-venue');
          var sOff = document.getElementById('slip-officer');
          var sPhone = document.getElementById('slip-phone');
          var sNotes = document.getElementById('slip-notes');
          if (sDate) sDate.textContent = fDate;
          if (sTime) sTime.textContent = fTime;
          if (sVenue) sVenue.textContent = venue;
          if (sOff) sOff.textContent = officer;
          if (sPhone) sPhone.textContent = phone;
          if (sNotes) sNotes.textContent = notes;

          var lDate = document.getElementById('letter-date-cell');
          var lTime = document.getElementById('letter-time-cell');
          if (dIn.value && lDate) lDate.textContent = fDate + ' (Confirmed)';
          if (tIn.value && lTime) lTime.textContent = fTime + ' (Confirmed)';
        }

        function buildMessage() {
          var fDate = formatDate(dIn.value) || '[Please enter date]';
          var fTime = formatTime(tIn.value) || '[Please enter time]';
          var lines = [
            'DZPF COURTESY VISIT CONFIRMATION',
            'Ref: ' + (cfg.refNumber || ''),
            'From: ' + (cfg.recipientName || ''),
            'Confirmed Date: ' + fDate,
            'Confirmed Time: ' + fTime,
            'Venue: ' + (vIn.value.trim() || cfg.defaultVenue || 'As addressed')
          ];
          if (oIn.value.trim()) lines.push('Responding Officer / PA: ' + oIn.value.trim());
          if (pIn.value.trim()) lines.push('Contact Phone: ' + pIn.value.trim());
          if (nIn.value.trim()) lines.push('Notes: ' + nIn.value.trim());
          return lines.join('\\n');
        }

        [dIn, tIn, vIn, oIn, pIn, nIn].forEach(function (el) {
          if (el) el.addEventListener('input', syncSlip);
        });

        document.getElementById('btn-send-wa').addEventListener('click', function () {
          syncSlip();
          if (!dIn.value || !tIn.value) {
            statusEl.textContent = 'Please select both a Date and Time first.';
            statusEl.className = 'ir-status warn';
            return;
          }
          var msg = buildMessage();
          var target = cfg.waDigits ? ('https://wa.me/' + cfg.waDigits + '?text=' + encodeURIComponent(msg)) : ('https://wa.me/?text=' + encodeURIComponent(msg));
          statusEl.textContent = 'Opening WhatsApp reply to ' + (cfg.replyPhone || 'DZPF Secretariat') + '...';
          statusEl.className = 'ir-status ok';
          var a = document.createElement('a');
          a.href = target;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          a.remove();
        });

        document.getElementById('btn-send-mail').addEventListener('click', function () {
          syncSlip();
          if (!dIn.value || !tIn.value) {
            statusEl.textContent = 'Please select both a Date and Time first.';
            statusEl.className = 'ir-status warn';
            return;
          }
          var subject = 'DZPF Visit Confirmation — ' + (cfg.refNumber || '') + ' (' + (cfg.recipientName || '') + ')';
          var mailUrl = 'mailto:' + encodeURIComponent(cfg.replyEmail || '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(buildMessage());
          statusEl.textContent = 'Opening Email reply to ' + (cfg.replyEmail || 'DZPF Secretariat') + '...';
          statusEl.className = 'ir-status ok';
          window.location.href = mailUrl;
        });

        document.getElementById('btn-apply-print').addEventListener('click', function () {
          syncSlip();
          statusEl.textContent = 'Reply slip updated! Opening print / Save as PDF...';
          statusEl.className = 'ir-status ok';
          setTimeout(function () { window.print(); }, 150);
        });
      })();
    </script>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeSubject} — DZPF</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 18px; background: #EEF2F0; font-family: Georgia, "Times New Roman", serif; color: #1A2925; }
    .toolbar { max-width: 794px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; background: #ffffff; border: 1px solid #DCE3E0; border-radius: 10px; padding: 10px 14px; font-family: system-ui, -apple-system, sans-serif; font-size: 13px; }
    .toolbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .toolbar button, .toolbar a.tb-jump { background: #0B5345; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; }
    .toolbar a.tb-jump { background: #D4AC0D; color: #07382F; }
    .interactive-rsvp { max-width: 794px; margin: 16px auto 0; background: #FFFFFF; border: 2px solid #0B5345; border-radius: 10px; padding: 16px 18px; font-family: system-ui, -apple-system, sans-serif; box-shadow: 0 6px 20px rgba(7,56,47,0.08); }
    .ir-head { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 6px; color: #0B5345; font-size: 14px; margin-bottom: 4px; }
    .ir-head span { font-size: 11px; color: #52635D; font-weight: 500; }
    .ir-desc { font-size: 12px; color: #3C504A; margin: 0 0 12px; line-height: 1.5; }
    .ir-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .ir-span2 { grid-column: span 2; }
    .ir-grid label { display: flex; flex-direction: column; gap: 4px; font-size: 11px; font-weight: 700; color: #0B5345; }
    .ir-grid input, .ir-grid textarea { width: 100%; border: 1px solid #BFCBC6; border-radius: 7px; padding: 8px 10px; font-size: 13px; font-family: inherit; color: #0F1E1A; background: #FFFDF2; }
    .ir-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .ir-actions button { border: 0; border-radius: 8px; padding: 10px 14px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-wa { background: #15803D; color: #fff; }
    .btn-mail { background: #0B5345; color: #fff; }
    .btn-apply { background: #D4AC0D; color: #07382F; }
    .ir-status { font-size: 12px; font-weight: 600; margin-top: 8px; min-height: 16px; }
    .ir-status.ok { color: #0B5345; }
    .ir-status.warn { color: #B91C1C; }
    .sheet { position: relative; max-width: 794px; margin: 0 auto; background: #fff; border: 1px solid rgba(11,83,69,0.28); border-radius: 8px; overflow: visible; box-shadow: 0 10px 28px rgba(7,56,47,0.08); }
    .watermark { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); width: 320px; height: 320px; border-radius: 50%; object-fit: cover; opacity: 0.05; pointer-events: none; }
    .header { position: relative; background: #0B5345; color: #fff; padding: 20px 26px; display: flex; align-items: center; gap: 18px; border-bottom: 4px solid #D4AC0D; border-radius: 7px 7px 0 0; font-family: system-ui, -apple-system, sans-serif; }
    .logo-ring { background: #fff; border-radius: 50%; padding: 4px; border: 2px solid #D4AC0D; flex-shrink: 0; }
    .logo-ring img { width: 70px; height: 70px; border-radius: 50%; object-fit: cover; display: block; }
    .eyebrow { font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; color: #FCF6DE; font-weight: 600; }
    .org { font-size: 19px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin: 4px 0 3px; line-height: 1.2; }
    .org span.u { border-bottom: 2px solid #D4AC0D; padding-bottom: 2px; display: inline-block; }
    .org span.gold { color: #D4AC0D; }
    .motto { font-size: 12px; font-style: italic; color: #FCF6DE; margin: 2px 0 0; }
    .meta-addr { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255,255,255,0.88); margin-top: 6px; }
    .meta-contact { font-size: 11px; font-family: ui-monospace, monospace; color: #FCF6DE; margin-top: 2px; }
    .refbar { position: relative; background: #F2F7F5; border-bottom: 1px solid #D4DFD9; padding: 9px 28px; display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 12px; font-family: system-ui, -apple-system, sans-serif; }
    .refbar b { text-transform: uppercase; letter-spacing: 0.08em; }
    .ref-lbl { color: #8A6D07; }
    .date-lbl { color: #0B5345; }
    .content { position: relative; padding: 24px 30px; font-size: 13.5px; line-height: 1.68; }
    .to-lbl { font-family: system-ui, sans-serif; font-size: 10px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #8A6D07; }
    .recipient { font-family: system-ui, sans-serif; font-size: 15px; font-weight: 800; text-transform: uppercase; color: #0B5345; margin-top: 2px; }
    .addr { font-size: 12.5px; font-style: italic; color: #3C504A; margin-top: 2px; }
    .subject { margin: 16px 0; padding: 10px 16px; background: #F6FAF8; border-top: 1px solid rgba(11,83,69,0.25); border-bottom: 1px solid rgba(11,83,69,0.25); text-align: center; font-family: system-ui, sans-serif; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #0B5345; }
    .subject .rule { width: 96px; height: 2px; background: #D4AC0D; margin: 5px auto 0; }
    .body { white-space: pre-wrap; margin: 12px 0; }
    .schedule { margin: 16px 0; border: 1px solid rgba(11,83,69,0.25); border-radius: 6px; overflow: hidden; font-family: system-ui, sans-serif; font-size: 12px; page-break-inside: avoid; }
    .schedule-head { background: #0B5345; color: #FCF6DE; padding: 6px 14px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.15em; }
    .schedule table { width: 100%; border-collapse: collapse; }
    .schedule tr.alt { background: #F9FCFA; }
    .schedule td { padding: 7px 14px; border-top: 1px solid #DCE3E0; }
    .schedule td.lbl { width: 170px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #8A6D07; }
    .schedule td.val { font-weight: 600; color: #0F1E1A; }
    .signoff { margin-top: 22px; page-break-inside: avoid; font-family: system-ui, sans-serif; }
    .signoff-head { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #52635D; margin-bottom: 14px; }
    .signoff-head span { color: #0B5345; border-bottom: 2px solid #D4AC0D; padding-bottom: 1px; }
    .sigs { display: flex; gap: 36px; flex-wrap: wrap; }
    .sig-col { flex: 1; min-width: 180px; }
    .sig-line { height: 28px; border-bottom: 1px solid rgba(11,83,69,0.65); max-width: 210px; margin-bottom: 5px; }
    .sig-name { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #0B5345; }
    .sig-role { font-size: 11px; font-style: italic; color: #52635D; }
    .reply-slip { margin-top: 24px; break-inside: avoid; page-break-inside: avoid; font-family: system-ui, -apple-system, sans-serif; }
    .cut-line { border-top: 1.5px dashed #8A6D07; text-align: center; margin-bottom: 10px; position: relative; }
    .cut-line span { display: inline-block; background: #fff; padding: 0 10px; font-size: 9.5px; font-weight: 800; letter-spacing: 0.12em; color: #8A6D07; transform: translateY(-50%); }
    .reply-card { border: 1.5px solid #0B5345; border-radius: 6px; overflow: hidden; }
    .reply-head { background: #EAF2EF; color: #0B5345; padding: 6px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; border-bottom: 1px solid rgba(11,83,69,0.25); }
    .reply-head .mono { font-family: ui-monospace, monospace; color: #0F1E1A; }
    .reply-table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .reply-table td { padding: 7px 10px; border-top: 1px solid #DCE3E0; border-right: 1px solid #DCE3E0; vertical-align: middle; }
    .reply-table td:last-child { border-right: 0; }
    .reply-table td.rlbl { width: 138px; background: #F9FCFA; font-weight: 700; color: #8A6D07; text-transform: uppercase; font-size: 9.5px; letter-spacing: 0.05em; }
    .reply-table td.rval { background: #FFFDF2; font-weight: 700; color: #0B5345; min-height: 28px; }
    .reply-table td.sig-box { height: 34px; }
    .reply-foot { background: #F2F7F5; border-top: 1px solid #DCE3E0; padding: 6px 12px; font-size: 10px; color: #3C504A; text-align: center; }
    .footer { position: relative; background: #0B5345; border-top: 3px solid #D4AC0D; border-radius: 0 0 7px 7px; padding: 10px 24px; text-align: center; color: #fff; font-family: system-ui, sans-serif; }
    .footer .t1 { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #FCF6DE; }
    .footer .t2 { font-size: 9.5px; font-style: italic; color: rgba(255,255,255,0.88); margin-top: 2px; }
    @media (max-width: 600px) {
      .ir-grid { grid-template-columns: 1fr; }
      .ir-span2 { grid-column: span 1; }
      .header { flex-direction: column; text-align: center; }
    }
    @page { size: A4; margin: 10mm; }
    @media print {
      body { padding: 0; background: #fff; }
      .toolbar, .interactive-rsvp { display: none !important; }
      .sheet { box-shadow: none; border-radius: 0; max-width: none; overflow: visible; border: 0; }
      .header, .footer { border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>DZPF Official Letter</strong>${includeSlip ? ' · Includes attached Fill-and-Send-Back Reply Slip.' : ' · Open anytime to print or save PDF.'}</span>
    <div class="toolbar-actions">
      ${includeSlip ? '<a href="#interactive-rsvp" class="tb-jump">Fill &amp; Send Reply ↓</a>' : ''}
      <button type="button" onclick="window.print()">Print / Save PDF</button>
    </div>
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
        <div class="meta-contact">TEL: ${safeRsvpPhone} &nbsp;|&nbsp; EMAIL: ${safeRsvpEmail}</div>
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
      ${replySlipHtml}
    </div>
    <div class="footer">
      <div class="t1">Daura Zone · 12 Local Government Areas of Katsina North Senatorial District</div>
      <div class="t2">Daura · Baure · Zango · Mai&rsquo;adua · Sandamu · Mashi · Mani · Dutsi · Ingawa · Kusada · Kankia · Bindawa</div>
    </div>
  </div>
  ${interactiveWidgetHtml}
</body>
</html>`;
}

export async function downloadPrintableLetterHtml(
  payload: PrintableLetterPayload
): Promise<void> {
  const logoDataUrl = await resolveLogoDataUrl(payload.logoSrc);
  const html = buildPrintableLetterHtml(payload, logoDataUrl);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.download = `${sanitizeFilename(payload.filename)}.html`;
  document.body.appendChild(link);
  try {
    link.click();
  } catch {
    window.open(url, '_blank');
  }
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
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
