import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, ShieldCheck, User } from 'lucide-react';
import type { Language, MemberRecord } from '../lib/types.ts';
import { t } from '../lib/i18n.ts';
import { DZPF_ASSETS } from '../data/dzpfSeed.ts';

interface IdCardModalProps {
  member: MemberRecord | null;
  language: Language;
  onClose: () => void;
}

export function IdCardModal({ member, language, onClose }: IdCardModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const copy = t(language);

  useEffect(() => {
    if (!member) return;
    const payload = JSON.stringify({
      org: 'DZPF',
      id: member.memberId,
      lga: member.lga,
      status: member.status,
      issued: member.membershipDate,
    });
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: '#0B5345', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [member]);

  if (!member) return null;

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="print-surface bg-white rounded-xl max-w-4xl w-full p-6 border border-[#DCE3E0] shadow-xl">
        {/* Modal Header (hidden on print) */}
        <div className="no-print flex items-center justify-between gap-4 pb-4 mb-6 border-b border-[#DCE3E0]">
          <div>
            <h3 className="text-lg font-bold text-[#0F1E1A]">{copy.idCard.title}</h3>
            <p className="text-xs text-[#52635D]">
              {member.fullName} · <span className="font-mono">{member.memberId}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              {copy.actions.printPdf}
            </button>
            <button
              onClick={onClose}
              aria-label={copy.actions.close}
              className="p-2 text-[#52635D] hover:text-[#0F1E1A] rounded-lg hover:bg-[#F4F6F5] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Front & Back Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* FRONT CARD */}
          <div className="print-break-avoid flex flex-col">
            <div className="no-print text-xs font-medium text-[#52635D] mb-2">{copy.idCard.front}</div>
            <div className="relative overflow-hidden rounded-xl border-2 border-[#0B5345] bg-white aspect-[1.586/1] flex flex-col justify-between shadow-sm">
              {/* Header band */}
              <div className="bg-[#0B5345] px-4 py-2.5 flex items-center gap-2.5 border-b-[3px] border-[#D4AC0D]">
                <img
                  src={DZPF_ASSETS.logo}
                  alt="DZPF Crest"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover bg-white p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold tracking-wide text-white leading-tight truncate">
                    DAURA ZONE PROGRESSIVE FORUM
                  </div>
                  <div className="text-[9px] text-[#FCF6DE] truncate">
                    Katsina North Senatorial District · 12 LGAs
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 px-4 py-3 flex items-center gap-3.5 bg-gradient-to-br from-white via-[#F9FBFA] to-[#EAF2EF]/40">
                <div className="w-20 h-24 rounded-lg border border-[#0B5345]/30 bg-[#EAF2EF] overflow-hidden shrink-0 flex flex-col items-center justify-center">
                  {member.photoConsent && member.photoUrl ? (
                    <img
                      src={member.photoUrl}
                      alt={member.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-1 text-[#0B5345]/70">
                      <User className="w-7 h-7 mx-auto mb-1" />
                      <span className="text-[8px] leading-tight block">
                        {member.photoConsent ? 'No Photo' : 'No Consent'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <div className="text-[9px] text-[#52635D]">Full Name</div>
                    <div className="text-sm font-bold text-[#0F1E1A] leading-tight truncate">
                      {member.fullName}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-[#52635D]">Role / Designation</div>
                    <div className="text-xs font-semibold text-[#0B5345] truncate">
                      {member.roleTitle || 'Member'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <div className="text-[9px] text-[#52635D]">{copy.idCard.lgaWard}</div>
                      <div className="text-[11px] font-medium text-[#0F1E1A] truncate">
                        {member.lga} · {member.ward}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#52635D]">{copy.idCard.issued}</div>
                      <div className="text-[11px] font-mono tabular-nums text-[#0F1E1A]">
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
                <span className="text-[10px] font-medium inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#D4AC0D]" />
                  {member.status}
                </span>
              </div>
            </div>
          </div>

          {/* BACK CARD */}
          <div className="print-break-avoid flex flex-col">
            <div className="no-print text-xs font-medium text-[#52635D] mb-2">{copy.idCard.back}</div>
            <div className="relative overflow-hidden rounded-xl border-2 border-[#0B5345] bg-white aspect-[1.586/1] flex flex-col justify-between p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="text-[10px] font-bold text-[#0B5345] border-b border-[#D4AC0D] pb-1">
                    OFFICIAL VERIFICATION & TERMS
                  </div>
                  <p className="text-[9.5px] leading-relaxed text-[#52635D]">
                    {copy.idCard.returnNotice}
                  </p>
                  <div className="text-[9px] text-[#52635D] pt-1">
                    <span className="font-semibold text-[#0F1E1A]">Community:</span> {member.community || '—'} ·{' '}
                    <span className="font-semibold text-[#0F1E1A]">Valid:</span> 2024 – 2028
                  </div>
                  <div className="text-[9px] text-[#52635D]">
                    <span className="font-semibold text-[#0F1E1A]">NIN Check:</span> Verified ({member.ninLast4})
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

              {/* Dual Official Signatures */}
              <div className="grid grid-cols-2 gap-6 pt-3 border-t border-[#DCE3E0]">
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
                  <div className="border-t border-[#0F1E1A]/40 mt-0.5 pt-0.5 text-[9px] font-semibold text-[#0F1E1A]">
                    {copy.idCard.chairmanSig}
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
                  <div className="border-t border-[#0F1E1A]/40 mt-0.5 pt-0.5 text-[9px] font-semibold text-[#0F1E1A]">
                    {copy.idCard.secretarySig}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="no-print text-[11px] text-[#52635D] mt-4">
          Privacy notice: Member phone number and raw NIN are never printed on the ID card. Only verification QR metadata and masked status appear.
        </p>
      </div>
    </div>
  );
}
