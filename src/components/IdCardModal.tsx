import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, ShieldCheck, User, Download, Award } from 'lucide-react';
import type { Language, MemberRecord } from '../lib/types.ts';
import { t } from '../lib/i18n.ts';
import { DZPF_ASSETS } from '../data/dzpfSeed.ts';

interface IdCardModalProps {
  member: MemberRecord | null;
  language: Language;
  onClose: () => void;
}

export async function generateMemberQrDataUrl(member: MemberRecord): Promise<string> {
  const payload = JSON.stringify({
    org: 'DZPF',
    id: member.memberId,
    name: member.fullName,
    rank: member.roleTitle || 'Member',
    lga: member.lga,
    ward: member.ward,
    status: member.status,
    idApproved: member.idCardStatus === 'Approved',
    issued: member.membershipDate,
  });
  return QRCode.toDataURL(payload, {
    width: 200,
    margin: 1,
    color: { dark: '#0B5345', light: '#FFFFFF' },
  });
}

export function compressPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxW = 360;
        const maxH = 420;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 90000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function downloadIdCardToPhone(
  member: MemberRecord,
  qrDataUrl: string
): Promise<boolean> {
  const width = 1480;
  const height = 560;
  const cardW = 690;
  const cardH = 440;
  const padX = 36;
  const topY = 76;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.fillStyle = '#F4F6F5';
  ctx.fillRect(0, 0, width, height);

  // Sheet header
  ctx.fillStyle = '#0B5345';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('DAURA ZONE PROGRESSIVE FORUM (DZPF) — OFFICIAL MEMBERSHIP ID CARD', padX, 42);
  ctx.fillStyle = '#52635D';
  ctx.font = '14px sans-serif';
  ctx.fillText('FRONT SIDE', padX, 64);
  ctx.fillText('BACK SIDE (VERIFICATION & OFFICIAL SIGNATURES)', padX + cardW + 28, 64);

  const [logoImg, photoImg, qrImg] = await Promise.all([
    loadImageElement(DZPF_ASSETS.logo),
    member.photoConsent && member.photoUrl ? loadImageElement(member.photoUrl) : Promise.resolve(null),
    qrDataUrl ? loadImageElement(qrDataUrl) : Promise.resolve(null),
  ]);

  // ── FRONT CARD ─────────────────────────────────────────────────────────────
  const fx = padX;
  const fy = topY;
  ctx.save();
  drawRoundedRect(ctx, fx, fy, cardW, cardH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0B5345';
  ctx.stroke();
  ctx.clip();

  // Top Header Band
  ctx.fillStyle = '#0B5345';
  ctx.fillRect(fx, fy, cardW, 78);
  ctx.fillStyle = '#D4AC0D';
  ctx.fillRect(fx, fy + 75, cardW, 4);

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(fx + 44, fy + 38, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, fx + 18, fy + 12, 52, 52);
    ctx.restore();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('DAURA ZONE PROGRESSIVE FORUM (DZPF)', fx + 84, fy + 34);
  ctx.fillStyle = '#FCF6DE';
  ctx.font = '13px sans-serif';
  ctx.fillText('Katsina North Senatorial District · 12 LGAs', fx + 84, fy + 56);

  // Subtle watermark
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.drawImage(logoImg, fx + cardW - 220, fy + 115, 190, 190);
    ctx.restore();
  }

  // Photo box
  const px = fx + 24;
  const py = fy + 100;
  const pw = 148;
  const ph = 186;
  drawRoundedRect(ctx, px, py, pw, ph, 10);
  ctx.fillStyle = '#EAF2EF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0B5345';
  ctx.stroke();
  if (photoImg) {
    ctx.save();
    drawRoundedRect(ctx, px + 2, py + 2, pw - 4, ph - 4, 8);
    ctx.clip();
    ctx.drawImage(photoImg, px + 2, py + 2, pw - 4, ph - 4);
    ctx.restore();
  } else {
    ctx.fillStyle = '#0B5345';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('PROFILE PHOTO', px + 24, py + 95);
  }

  // Member Details
  const dx = fx + 194;
  ctx.fillStyle = '#52635D';
  ctx.font = '12px sans-serif';
  ctx.fillText('FULL NAME', dx, fy + 112);
  ctx.fillStyle = '#0F1E1A';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(member.fullName, dx, fy + 136, 468);

  if (member.roleTitle) {
    ctx.fillStyle = '#52635D';
    ctx.font = '12px sans-serif';
    ctx.fillText('RANK / OFFICIAL TITLE', dx, fy + 164);
    ctx.fillStyle = '#0B5345';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(member.roleTitle, dx, fy + 186, 468);
  } else {
    ctx.fillStyle = '#52635D';
    ctx.font = '12px sans-serif';
    ctx.fillText('MEMBERSHIP CADRE', dx, fy + 164);
    ctx.fillStyle = '#0B5345';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('Registered Member', dx, fy + 186, 468);
  }

  const col2X = dx + 235;
  ctx.fillStyle = '#52635D';
  ctx.font = '12px sans-serif';
  ctx.fillText('LGA / WARD', dx, fy + 218);
  ctx.fillText('COMMUNITY', col2X, fy + 218);
  ctx.fillStyle = '#0F1E1A';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`${member.lga} · ${member.ward}`, dx, fy + 238, 220);
  ctx.fillText(member.community || '—', col2X, fy + 238, 220);

  ctx.fillStyle = '#52635D';
  ctx.font = '12px sans-serif';
  ctx.fillText('OCCUPATION & DEMOGRAPHICS', dx, fy + 270);
  ctx.fillText('PHONE & MEMBER SINCE', col2X, fy + 270);
  ctx.fillStyle = '#0F1E1A';
  ctx.font = '14px sans-serif';
  ctx.fillText(
    `${member.occupation || 'Member'} · ${member.gender} (${member.ageGroup})`,
    dx,
    fy + 290,
    220
  );
  ctx.fillText(
    `${member.phone || '—'} · ${member.membershipDate}`,
    col2X,
    fy + 290,
    220
  );

  // Two-signatory authorization note above footer
  ctx.fillStyle = '#52635D';
  ctx.font = '11px sans-serif';
  ctx.fillText(
    'Authorized by Coordinator Ismail Yahaya & Secretary General Babangida Aliyu',
    fx + 24,
    fy + 368
  );

  // Footer strip
  ctx.fillStyle = '#07382F';
  ctx.fillRect(fx, fy + cardH - 48, cardW, 48);
  ctx.fillStyle = '#FCF6DE';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(member.memberId, fx + 24, fy + cardH - 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 13px sans-serif';
  const statusText =
    member.idCardStatus === 'Approved'
      ? `VERIFIED · ${member.status.toUpperCase()}`
      : `${member.status.toUpperCase()} · VALID 2024–2028`;
  ctx.fillText(statusText, fx + cardW - 220, fy + cardH - 18);
  ctx.restore();

  // ── BACK CARD ──────────────────────────────────────────────────────────────
  const bx = padX + cardW + 28;
  const by = topY;
  ctx.save();
  drawRoundedRect(ctx, bx, by, cardW, cardH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0B5345';
  ctx.stroke();
  ctx.clip();

  // Top Back Header with Logo
  ctx.fillStyle = '#F4F6F5';
  ctx.fillRect(bx, by, cardW, 56);
  ctx.fillStyle = '#D4AC0D';
  ctx.fillRect(bx, by + 54, cardW, 3);
  if (logoImg) {
    ctx.drawImage(logoImg, bx + 20, by + 10, 36, 36);
  }
  ctx.fillStyle = '#0B5345';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('OFFICIAL VERIFICATION, DETAILS & AUTHORIZED SIGNATORIES', bx + 68, by + 33);

  // Terms & Details
  ctx.fillStyle = '#52635D';
  ctx.font = '13px sans-serif';
  ctx.fillText('This card remains the property of Daura Zone Progressive Forum (DZPF).', bx + 24, by + 90);
  ctx.fillText('Verify authenticity via the QR code or Zonal Secretariat in Daura.', bx + 24, by + 110);

  ctx.fillStyle = '#0F1E1A';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`Full Name: ${member.fullName}`, bx + 24, by + 148, 430);
  ctx.fillText(`Member ID: ${member.memberId}`, bx + 24, by + 170, 430);
  ctx.fillText(`Rank / Role: ${member.roleTitle || 'Member'}`, bx + 24, by + 192, 430);
  ctx.fillText(`LGA / Ward / Community: ${member.lga} · ${member.ward} · ${member.community || '—'}`, bx + 24, by + 214, 430);
  ctx.fillText(`NIN Verification: Verified (${member.ninLast4})  ·  Valid: 2024 – 2028`, bx + 24, by + 236, 430);

  if (qrImg) {
    ctx.strokeStyle = '#DCE3E0';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, bx + cardW - 180, by + 76, 152, 152, 10);
    ctx.stroke();
    ctx.drawImage(qrImg, bx + cardW - 172, by + 84, 136, 136);
    ctx.fillStyle = '#52635D';
    ctx.font = '11px monospace';
    ctx.fillText('Scan to verify', bx + cardW - 144, by + 248);
  }

  // Dual Official Signatures
  ctx.strokeStyle = '#DCE3E0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx + 24, by + 290);
  ctx.lineTo(bx + cardW - 24, by + 290);
  ctx.stroke();

  // Signature 1: Coordinator Ismail Yahaya
  const sig1X = bx + 60;
  ctx.strokeStyle = '#0B5345';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(sig1X + 20, by + 350);
  ctx.bezierCurveTo(sig1X + 55, by + 312, sig1X + 90, by + 354, sig1X + 125, by + 322);
  ctx.bezierCurveTo(sig1X + 155, by + 305, sig1X + 185, by + 352, sig1X + 220, by + 326);
  ctx.stroke();
  ctx.strokeStyle = '#52635D';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sig1X, by + 364);
  ctx.lineTo(sig1X + 240, by + 364);
  ctx.stroke();
  ctx.fillStyle = '#0F1E1A';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Ismail Yahaya', sig1X + 68, by + 386);
  ctx.fillStyle = '#0B5345';
  ctx.font = '12px sans-serif';
  ctx.fillText('Coordinator · DZPF', sig1X + 60, by + 404);

  // Signature 2: Secretary General Babangida Aliyu
  const sig2X = bx + 390;
  ctx.strokeStyle = '#0B5345';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(sig2X + 20, by + 346);
  ctx.bezierCurveTo(sig2X + 60, by + 316, sig2X + 95, by + 358, sig2X + 135, by + 318);
  ctx.bezierCurveTo(sig2X + 165, by + 308, sig2X + 195, by + 348, sig2X + 225, by + 320);
  ctx.stroke();
  ctx.strokeStyle = '#52635D';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sig2X, by + 364);
  ctx.lineTo(sig2X + 240, by + 364);
  ctx.stroke();
  ctx.fillStyle = '#0F1E1A';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Babangida Aliyu', sig2X + 58, by + 386);
  ctx.fillStyle = '#0B5345';
  ctx.font = '12px sans-serif';
  ctx.fillText('Secretary General · DZPF', sig2X + 44, by + 404);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `dzpf-id-card-${member.memberId.replace(/[^a-zA-Z0-9_-]/g, '-')}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}

export function OfficialIdCardFaces({
  member,
  language,
  qrDataUrl,
  watermarkStamp,
}: {
  member: MemberRecord;
  language: Language;
  qrDataUrl: string;
  watermarkStamp?: string;
}) {
  const copy = t(language);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
      {/* FRONT CARD */}
      <div className="print-break-avoid flex flex-col">
        <div className="no-print text-xs font-medium text-[#52635D] mb-2">{copy.idCard.front}</div>
        <div className="relative overflow-hidden rounded-xl border-2 border-[#0B5345] bg-white min-h-[260px] flex flex-col justify-between shadow-sm">
          {watermarkStamp && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-white/40">
              <span className="-rotate-12 border-2 border-amber-700 bg-amber-50/95 px-4 py-1.5 text-xs font-extrabold tracking-widest text-amber-800 rounded-md shadow-sm">
                {watermarkStamp}
              </span>
            </div>
          )}

          {/* Header band with prominent visible DZPF logo */}
          <div className="bg-[#0B5345] px-4 py-2.5 flex items-center gap-3 border-b-[3px] border-[#D4AC0D]">
            <img
              src={DZPF_ASSETS.logo}
              alt="DZPF Official Logo"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover bg-white p-0.5 border border-[#D4AC0D] shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-extrabold tracking-wide text-white leading-tight truncate">
                DAURA ZONE PROGRESSIVE FORUM (DZPF)
              </div>
              <div className="text-[9.5px] text-[#FCF6DE] truncate">
                {copy.zoneSubtitle}
              </div>
            </div>
          </div>

          {/* Subtle center emblem watermark */}
          <img
            src={DZPF_ASSETS.logo}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute right-3 bottom-12 w-28 h-28 rounded-full object-cover opacity-[0.06]"
          />

          {/* Body */}
          <div className="relative z-10 flex-1 px-4 py-3 flex items-start gap-3.5 bg-gradient-to-br from-white via-[#F9FBFA] to-[#EAF2EF]/40">
            {/* Dedicated Profile Photo Space */}
            <div className="w-22 h-28 rounded-lg border-2 border-[#0B5345]/40 bg-[#EAF2EF] overflow-hidden shrink-0 flex flex-col items-center justify-center shadow-inner">
              {member.photoConsent && member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-1.5 text-[#0B5345]/75">
                  <User className="w-8 h-8 mx-auto mb-1" />
                  <span className="text-[8.5px] font-semibold leading-tight block">
                    {member.photoConsent ? 'Profile Photo Space' : 'Photo Consent Required'}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[#52635D]">Full Name</div>
                <div className="text-sm font-extrabold text-[#0F1E1A] leading-tight truncate">
                  {member.fullName}
                </div>
              </div>

              <div>
                <div className="text-[9px] uppercase tracking-wider text-[#52635D]">
                  Rank / Official Title
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-bold text-[#0B5345] truncate">
                  {member.roleTitle ? (
                    <>
                      <Award className="w-3 h-3 text-[#D4AC0D] shrink-0" />
                      <span>{member.roleTitle}</span>
                    </>
                  ) : (
                    <span>Registered Member</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5 text-[10.5px]">
                <div className="min-w-0">
                  <div className="text-[8.5px] uppercase text-[#52635D]">{copy.idCard.lgaWard}</div>
                  <div className="font-semibold text-[#0F1E1A] truncate">
                    {member.lga} · {member.ward}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[8.5px] uppercase text-[#52635D]">Community</div>
                  <div className="font-semibold text-[#0F1E1A] truncate">
                    {member.community || '—'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[8.5px] uppercase text-[#52635D]">Occupation &amp; Demo</div>
                  <div className="font-medium text-[#0F1E1A] truncate">
                    {member.occupation || 'Member'} · {member.gender}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[8.5px] uppercase text-[#52635D]">{copy.idCard.issued}</div>
                  <div className="font-mono tabular-nums text-[#0F1E1A] truncate">
                    {member.membershipDate}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer strip */}
          <div className="bg-[#07382F] px-4 py-1.5 flex items-center justify-between text-white">
            <span className="font-mono text-xs font-semibold tracking-wider text-[#FCF6DE]">
              {member.memberId}
            </span>
            <span className="text-[10px] font-semibold inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-[#D4AC0D]" />
              {member.idCardStatus === 'Approved' ? `${member.status} · Approved` : member.status}
            </span>
          </div>
        </div>
      </div>

      {/* BACK CARD */}
      <div className="print-break-avoid flex flex-col">
        <div className="no-print text-xs font-medium text-[#52635D] mb-2">{copy.idCard.back}</div>
        <div className="relative overflow-hidden rounded-xl border-2 border-[#0B5345] bg-white min-h-[260px] flex flex-col justify-between p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 border-b border-[#D4AC0D] pb-1">
                <img
                  src={DZPF_ASSETS.logo}
                  alt="DZPF Seal"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
                <span className="text-[10px] font-bold text-[#0B5345] truncate">
                  OFFICIAL VERIFICATION &amp; DETAILS
                </span>
              </div>
              <p className="text-[9.5px] leading-relaxed text-[#52635D]">
                {copy.idCard.returnNotice}
              </p>
              <div className="grid grid-cols-1 gap-0.5 text-[9.5px] text-[#52635D] pt-0.5">
                <div>
                  <span className="font-semibold text-[#0F1E1A]">Rank:</span>{' '}
                  {member.roleTitle || 'Registered Member'} ·{' '}
                  <span className="font-semibold text-[#0F1E1A]">Age Group:</span> {member.ageGroup}
                </div>
                <div>
                  <span className="font-semibold text-[#0F1E1A]">Phone:</span>{' '}
                  <span className="font-mono">{member.phone || '—'}</span> ·{' '}
                  <span className="font-semibold text-[#0F1E1A]">Valid:</span> 2024 – 2028
                </div>
                <div>
                  <span className="font-semibold text-[#0F1E1A]">NIN Check:</span> Verified ({member.ninLast4})
                </div>
              </div>
            </div>

            {/* Scannable QR Code */}
            <div className="shrink-0 text-center">
              <div className="w-[84px] h-[84px] rounded-lg border border-[#DCE3E0] bg-white p-1 flex items-center justify-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={`QR verification for ${member.memberId}`} className="w-full h-full" />
                ) : (
                  <span className="text-[9px] text-[#52635D]">QR</span>
                )}
              </div>
              <div className="text-[8px] font-mono text-[#52635D] mt-1">Scan to verify</div>
            </div>
          </div>

          {/* Dual Official Signatures: Coordinator Ismail Yahaya & Secretary General Babangida Aliyu */}
          <div className="grid grid-cols-2 gap-5 pt-2 border-t border-[#DCE3E0] mt-2">
            <div className="text-center">
              <svg viewBox="0 0 120 26" className="w-24 h-6 mx-auto text-[#0B5345]" aria-hidden="true">
                <path
                  d="M8 20 C 20 4, 34 22, 46 11 C 56 3, 66 22, 82 12 C 92 6, 102 18, 114 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <div className="border-t border-[#0F1E1A]/40 mt-0.5 pt-0.5">
                <div className="text-[9.5px] font-bold text-[#0F1E1A]">Ismail Yahaya</div>
                <div className="text-[8.5px] font-semibold text-[#0B5345]">Coordinator</div>
              </div>
            </div>
            <div className="text-center">
              <svg viewBox="0 0 120 26" className="w-24 h-6 mx-auto text-[#0B5345]" aria-hidden="true">
                <path
                  d="M10 18 C 24 8, 36 24, 52 9 C 60 2, 72 20, 88 13 C 96 9, 106 16, 112 8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <div className="border-t border-[#0F1E1A]/40 mt-0.5 pt-0.5">
                <div className="text-[9.5px] font-bold text-[#0F1E1A]">Babangida Aliyu</div>
                <div className="text-[8.5px] font-semibold text-[#0B5345]">Secretary General</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function IdCardModal({ member, language, onClose }: IdCardModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const copy = t(language);

  useEffect(() => {
    if (!member) return;
    generateMemberQrDataUrl(member)
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [member]);

  if (!member) return null;

  const handleDownloadPhone = async () => {
    setDownloading(true);
    try {
      await downloadIdCardToPhone(member, qrDataUrl);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-3 sm:p-4 overflow-y-auto">
      <div className="print-surface my-auto bg-white rounded-xl max-w-4xl w-full p-4 sm:p-6 border border-[#DCE3E0] shadow-xl max-h-[94vh] overflow-y-auto">
        {/* Modal Header (hidden on print) */}
        <div className="no-print space-y-3 pb-4 mb-5 border-b border-[#DCE3E0]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[#0F1E1A]">{copy.idCard.title}</h3>
              <p className="text-xs text-[#52635D]">
                {member.fullName} · <span className="font-mono">{member.memberId}</span>
                {member.roleTitle ? ` · ${member.roleTitle}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.actions.close}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#52635D] bg-[#F4F6F5] hover:text-[#0F1E1A] hover:bg-[#E6ECE9] rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{copy.actions.cancel}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPhone}
              disabled={downloading}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#0B5345] bg-[#EAF2EF] text-[#0B5345] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#d7e8e1] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Preparing...' : 'Download to Phone'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-[#07382F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {copy.actions.printPdf}
            </button>
          </div>
        </div>

        <OfficialIdCardFaces member={member} language={language} qrDataUrl={qrDataUrl} />

        <div className="no-print mt-5 pt-4 border-t border-[#DCE3E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[11px] text-[#52635D]">
            Authorized Signatories: Coordinator Ismail Yahaya &amp; Secretary General Babangida Aliyu. Raw NIN is masked for NDPA protection.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F1E1A] bg-[#F4F6F5] border border-[#DCE3E0] rounded-lg hover:bg-[#E6ECE9] whitespace-nowrap cursor-pointer"
          >
            {language === 'ha' ? 'Koma Baya / Soke' : 'Back / Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}
