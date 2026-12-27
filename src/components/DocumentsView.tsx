import { useEffect, useState } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Printer,
  Wand2,
  Plus,
  CheckSquare,
  Award,
  BookOpen,
  ScrollText,
  Loader2,
  Users,
  Landmark,
  Sparkles,
  RotateCcw,
  Copy,
  CheckCircle2,
  FolderOpen,
  ArrowLeft,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import type {
  DocumentType,
  Language,
  MemberRecord,
  RoleSession,
  VaultDocument,
  VipRecipientType,
} from '../lib/types.ts';
import { canPerformAction, fetchApiJson, generateDocRef } from '../lib/dzpfUtils.ts';
import { t } from '../lib/i18n.ts';
import { DZPF_ASSETS } from '../data/dzpfSeed.ts';
import {
  copyTextSafely,
  downloadLetterAsExcel,
  downloadPrintableLetterHtml,
} from '../lib/letterExport.ts';
import { AiRewriteButton } from './AiRewriteButton.tsx';

const VIP_PRESETS: {
  type: VipRecipientType;
  label: string;
  salutation: string;
  officePlaceholder: string;
  defaultSubject: string;
}[] = [
  {
    type: 'House of Assembly',
    label: 'Member, House of Assembly',
    salutation: 'Honourable Member',
    officePlaceholder: 'Katsina State House of Assembly, Constituency Office',
    defaultSubject: 'Courtesy Visit Request — Daura Zone Progressive Forum (DZPF)',
  },
  {
    type: 'Senate',
    label: 'Senator (Senate)',
    salutation: 'Distinguished Senator',
    officePlaceholder: 'Office of the Senator, Katsina North Senatorial District, National Assembly',
    defaultSubject: 'Request for Courtesy Visit & Community Development Briefing',
  },
  {
    type: 'LGA Chairman',
    label: 'LGA Chairman',
    salutation: 'Executive Chairman',
    officePlaceholder: 'Office of the Executive Chairman, Local Government Secretariat',
    defaultSubject: 'Courtesy Visit to Local Government Leadership — DZPF Delegation',
  },
  {
    type: 'Vice Chancellor (VC)',
    label: 'Vice Chancellor (VC)',
    salutation: 'Professor / Vice Chancellor',
    officePlaceholder: 'Office of the Vice Chancellor, University Senate Building',
    defaultSubject: 'Courtesy Visit & Educational Partnership Proposal — DZPF',
  },
  {
    type: 'Commissioner',
    label: 'Honourable Commissioner',
    salutation: 'Honourable Commissioner',
    officePlaceholder: 'Office of the Honourable Commissioner, Katsina State Ministry',
    defaultSubject: 'Courtesy Visit Request & Sector Collaboration — DZPF',
  },
  {
    type: 'Traditional Ruler / Emir',
    label: 'Traditional Ruler / Emir',
    salutation: 'Your Royal Highness',
    officePlaceholder: 'Palace Secretariat / District Head Office',
    defaultSubject: 'Humble Request for Royal Courtesy Visit & Fatherly Blessing',
  },
  {
    type: 'Other',
    label: 'Other Dignitary (Custom)',
    salutation: 'Sir / Madam',
    officePlaceholder: 'Office / Organization Address',
    defaultSubject: 'Official Courtesy Visit Invitation — DZPF',
  },
];

interface DocumentsViewProps {
  documents: VaultDocument[];
  members: MemberRecord[];
  session: RoleSession;
  language: Language;
  initialTab?: 'constitution' | 'minutes' | 'letterhead' | 'vip' | 'certificates';
  onAddDocument: (doc: Omit<VaultDocument, 'id' | 'createdAt' | 'version'>) => void;
  onBack?: () => void;
}

export function DocumentsView({
  documents,
  members,
  session,
  language,
  initialTab = 'letterhead',
  onAddDocument,
  onBack,
}: DocumentsViewProps) {
  const copy = t(language);
  const canManage = canPerformAction(session, 'manage_documents');
  type DocTab = 'constitution' | 'minutes' | 'letterhead' | 'vip' | 'saved' | 'certificates';
  const safeInitialTab: DocTab =
    !canManage && (initialTab === 'vip' || initialTab === 'letterhead')
      ? 'constitution'
      : initialTab;
  const [tab, setTab] = useState<DocTab>(safeInitialTab);

  useEffect(() => {
    if (!canManage && (tab === 'vip' || tab === 'letterhead' || tab === 'saved')) {
      setTab('constitution');
    }
  }, [canManage, tab]);
  const [selectedDoc, setSelectedDoc] = useState<VaultDocument | null>(
    documents.find((d) => d.docType === 'Constitution') || null
  );
  const [selectedSavedId, setSelectedSavedId] = useState<string>('');

  // VIP Courtesy-Visit State
  const [vipType, setVipType] = useState<VipRecipientType>('House of Assembly');
  const [vipName, setVipName] = useState('');
  const [vipOffice, setVipOffice] = useState(VIP_PRESETS[0].officePlaceholder);
  const [vipRecipientSelectsSchedule, setVipRecipientSelectsSchedule] = useState(true);
  const [vipIncludeReplySlip, setVipIncludeReplySlip] = useState(true);
  const [vipRsvpPhone, setVipRsvpPhone] = useState('08034415491');
  const [vipRsvpEmail, setVipRsvpEmail] = useState('ismailyahaya4real@gmail.com');
  const [vipVisitDate, setVipVisitDate] = useState('');
  const [vipVisitTime, setVipVisitTime] = useState('');
  const [vipDelegation, setVipDelegation] = useState('7 Executive Members led by Coordinator Ismail Yahaya');
  const [vipPurpose, setVipPurpose] = useState(
    'To introduce the leadership structure of Daura Zone Progressive Forum (DZPF), share our community development priorities across Yandoma Ward / Ingawa LGA and Katsina North, and explore areas of mutual cooperation.'
  );
  const [vipSignatory, setVipSignatory] = useState('Ismail Yahaya');
  const [vipSignatoryRole, setVipSignatoryRole] = useState('Coordinator (08034415491)');
  const [vipSecName, setVipSecName] = useState('Babangida Aliyu');
  const [vipBody, setVipBody] = useState('');
  const [vipReviewed, setVipReviewed] = useState(false);
  const [vipRewriteTarget, setVipRewriteTarget] = useState<'purpose' | 'body' | null>(null);
  const [vipRewriteNotice, setVipRewriteNotice] = useState('');
  const [vipRewriteTone, setVipRewriteTone] = useState<'success' | 'info'>('success');
  const [vipRewriteError, setVipRewriteError] = useState('');
  const [vipPrevPurpose, setVipPrevPurpose] = useState<string | null>(null);
  const [vipPrevBody, setVipPrevBody] = useState<string | null>(null);
  const [vipSaveBanner, setVipSaveBanner] = useState('');
  const [vipActionStatus, setVipActionStatus] = useState('');
  const [isExportingVip, setIsExportingVip] = useState(false);

  // Minutes editor state
  const [minutesTitle, setMinutesTitle] = useState('');
  const [minutesBody, setMinutesBody] = useState('');
  const [minutesSaveBanner, setMinutesSaveBanner] = useState('');

  // Official Letterhead & Gemini Bilingual Drafting Studio
  const [template, setTemplate] = useState<DocumentType>('Invitation');
  const [draftLang, setDraftLang] = useState<Language>(language);
  const [recipientName, setRecipientName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [venue, setVenue] = useState('');
  const [keyPoints, setKeyPoints] = useState('');
  const [signatoryName, setSignatoryName] = useState('Babangida Aliyu');
  const [signatoryRole, setSignatoryRole] = useState('Secretary General');
  const [letterBody, setLetterBody] = useState('');
  const [draftNotice, setDraftNotice] = useState('');
  const [draftNoticeTone, setDraftNoticeTone] = useState<'success' | 'info'>('success');
  const [draftError, setDraftError] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [isRewritingLetter, setIsRewritingLetter] = useState(false);
  const [letterPrevBody, setLetterPrevBody] = useState<string | null>(null);
  const [adminReviewed, setAdminReviewed] = useState(false);
  const [letterSaveBanner, setLetterSaveBanner] = useState('');
  const [letterActionStatus, setLetterActionStatus] = useState('');
  const [isExportingLetter, setIsExportingLetter] = useState(false);
  const [batchMemberIds, setBatchMemberIds] = useState<string[]>([]);
  const [savedRef, setSavedRef] = useState(generateDocRef('SEC', documents.length + 1));

  const constitutionDocs = documents.filter((d) => d.docType === 'Constitution');
  const minutesDocs = documents.filter((d) => d.docType === 'Minutes');
  const certDocs = documents.filter((d) => d.docType === 'Certificate');
  const savedLetters = documents.filter(
    (d) =>
      d.docType === 'Invitation' ||
      d.docType === 'Letter' ||
      d.docType === 'Confirmation' ||
      d.docType === 'Report'
  );

  const handleAiDraft = async () => {
    setDraftError('');
    setDraftNotice('');
    setAdminReviewed(false);
    setIsDrafting(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const res = await fetchApiJson('/api/draft-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          template,
          language: draftLang,
          recipientName,
          recipientAddress,
          subject,
          meetingDate,
          venue,
          keyPoints,
          signatoryName,
          signatoryRole,
        }),
        signal: controller.signal,
      });
      if (res.error) {
        setDraftError(res.error);
        return;
      }
      const data = res.data!;
      setLetterBody(data.draft || '');
      setDraftNoticeTone('success');
      setDraftNotice('Draft ready in the box below! Review details before saving or downloading.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setDraftError('Request took too long. Please check your internet and try again.');
      } else {
        setDraftError(
          err instanceof Error ? err.message : 'Network error calling drafting endpoint.'
        );
      }
    } finally {
      clearTimeout(timer);
      setIsDrafting(false);
    }
  };

  const runEnglishRewrite = async (
    text: string,
    context: string
  ): Promise<{ skipped?: boolean; rewritten?: string; notice?: string; error?: string }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const res = await fetchApiJson('/api/rewrite-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, context }),
        signal: controller.signal,
      });
      if (res.error) {
        return { error: res.error };
      }
      return res.data!;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { error: 'Request took too long. Please check your internet and tap AI Rewrite again.' };
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  const handleRewriteVip = async (target: 'purpose' | 'body', sourceText: string, contextLabel: string) => {
    setVipRewriteError('');
    setVipRewriteNotice('');
    if (!sourceText.trim()) {
      setVipRewriteError('Please enter a message first before using AI Rewrite.');
      return;
    }
    setVipRewriteTarget(target);
    try {
      const result = await runEnglishRewrite(sourceText, contextLabel);
      if (result.error) {
        setVipRewriteError(result.error);
        return;
      }
      if (result.skipped) {
        setVipRewriteTone('info');
        setVipRewriteNotice(result.notice || 'AI Rewrite only rewrites messages written in English.');
        return;
      }
      if (result.rewritten) {
        if (target === 'purpose') {
          setVipPrevPurpose(vipPurpose);
          setVipPurpose(result.rewritten);
        } else {
          setVipPrevBody(vipBody);
          setVipBody(result.rewritten);
        }
        setVipReviewed(false);
        setVipRewriteTone('success');
        setVipRewriteNotice(
          target === 'purpose'
            ? 'Done! Purpose of Visit rewritten in clear, simple English above.'
            : 'Done! Letter rewritten in clear, simple English in the box above.'
        );
      }
    } catch (err) {
      setVipRewriteError(
        err instanceof Error ? err.message : 'Network error calling rewrite service.'
      );
    } finally {
      setVipRewriteTarget(null);
    }
  };

  const handleRewriteLetterBody = async () => {
    setDraftError('');
    setDraftNotice('');
    if (!letterBody.trim()) {
      setDraftError('Please type or draft a message body first before rewriting with AI.');
      return;
    }
    setIsRewritingLetter(true);
    try {
      const result = await runEnglishRewrite(letterBody, `Official ${template}`);
      if (result.error) {
        setDraftError(result.error);
        return;
      }
      if (result.skipped) {
        setDraftNoticeTone('info');
        setDraftNotice(result.notice || 'AI Rewrite only rewrites messages written in English.');
        return;
      }
      if (result.rewritten) {
        setLetterPrevBody(letterBody);
        setLetterBody(result.rewritten);
        setAdminReviewed(false);
        setDraftNoticeTone('success');
        setDraftNotice('Done! Letter rewritten in clear, simple English below.');
      }
    } catch (err) {
      setDraftError(
        err instanceof Error ? err.message : 'Network error calling rewrite service.'
      );
    } finally {
      setIsRewritingLetter(false);
    }
  };

  const handleSaveLetter = () => {
    if (!adminReviewed || !letterBody.trim()) return;
    const ref = generateDocRef('SEC', documents.length + 42);
    setSavedRef(ref);
    onAddDocument({
      refNumber: ref,
      docType: template,
      language: draftLang,
      title: subject.trim() || `${template} — ${recipientName || 'Official Copy'}`,
      body: letterBody.trim(),
      recipient: recipientName.trim() || undefined,
      createdBy: session.displayName,
      adminApproved: true,
    });
    setLetterSaveBanner(`Saved to Document Vault (Ref: ${ref}).`);
  };

  const toggleBatchMember = (id: string) => {
    setBatchMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {onBack && (
        <div className="no-print">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-lg hover:bg-[#d7e8e1] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {language === 'ha' ? 'Koma Baya' : 'Back to Portal'}
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {canManage && tab === 'vip'
              ? language === 'ha'
                ? 'Wasikar Ziyara (VIP)'
                : 'VIP Visit Invitations'
              : copy.nav.documents}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {canManage && tab === 'vip'
              ? 'Courtesy-visit invitation generator where recipients select their own convenient date & time, exported cleanly to Excel (.xlsx).'
              : canManage
              ? 'Constitution (Kundin Tsarin Mulki), meeting minutes, CAC certificates, VIP visit invitations, and official Excel (.xlsx) document export.'
              : 'Constitution (Kundin Tsarin Mulki), meeting minutes, and official DZPF documents in Excel (.xlsx).'}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            const formalDate = new Date().toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });
            if (tab === 'vip') {
              const preset = VIP_PRESETS.find((p) => p.type === vipType) || VIP_PRESETS[0];
              const displayVisitDate = vipRecipientSelectsSchedule
                ? 'At your convenience (Please indicate: ____ / ____ / 202__)'
                : vipVisitDate
                  ? new Date(`${vipVisitDate}T00:00:00`).toLocaleDateString('en-GB', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'At your convenience (Please indicate: ____ / ____ / 202__)';
              const displayVisitTime = vipRecipientSelectsSchedule
                ? 'At your convenience (Please indicate: ____ : ____ AM/PM)'
                : vipVisitTime.trim() || 'At your convenience (Please indicate: ____ : ____ AM/PM)';
              const text =
                vipBody.trim() ||
                (vipRecipientSelectsSchedule
                  ? `${preset.salutation},\n\nOn behalf of the Executive Committee, Standing Committees, and entire membership of Daura Zone Progressive Forum (DZPF — Ingawa LGA, Yandoma Ward / Kwado & Katsina North Senatorial District), we write to respectfully request the honour of a courtesy visit to your esteemed office at a date and time most convenient for you.\n\nPurpose of Visit:\n${vipPurpose}\n\nVisit Details & Recipient Scheduling:\n- Visit Date: ${displayVisitDate}\n- Visit Time: ${displayVisitTime}\n- Delegation Size: ${vipDelegation}\n\nWe kindly leave the selection of date and time to your esteemed office and will gladly honour whichever slot suits your schedule best. Please let our Secretariat know your chosen date and time at your earliest convenience.\n\nAccept, ${preset.salutation}, the assurances of our highest regards.`
                  : `${preset.salutation},\n\nOn behalf of the Executive Committee, Standing Committees, and entire membership of Daura Zone Progressive Forum (DZPF — Ingawa LGA, Yandoma Ward / Kwado & Katsina North Senatorial District), we write to respectfully request a courtesy visit to your esteemed office.\n\nPurpose of Visit:\n${vipPurpose}\n\nVisit Details:\n- Visit Date: ${displayVisitDate}\n- Visit Time: ${displayVisitTime}\n- Delegation Size: ${vipDelegation}\n\nWe would be deeply honoured by your kind consideration and look forward to confirmation from your good office.\n\nAccept, ${preset.salutation}, the assurances of our highest regards.`);
              await downloadLetterAsExcel({
                filename: `dzpf-vip-invitation-${vipName || vipType}`,
                logoSrc: DZPF_ASSETS.logo,
                refNumber: savedRef,
                dateLabel: formalDate,
                recipientName: vipName || `[${preset.label} NAME]`,
                recipientAddress: vipOffice,
                subject: preset.defaultSubject,
                bodyText: text,
                scheduleTitle: vipRecipientSelectsSchedule
                  ? 'Visit Details & Recipient Scheduling'
                  : 'Visit Schedule',
                scheduleRows: vipBody.trim()
                  ? undefined
                  : [
                      {
                        label: vipRecipientSelectsSchedule ? 'Select Visit Date' : 'Visit Date',
                        value: displayVisitDate,
                        editableHint: vipRecipientSelectsSchedule,
                      },
                      {
                        label: vipRecipientSelectsSchedule ? 'Select Visit Time' : 'Visit Time',
                        value: displayVisitTime,
                        editableHint: vipRecipientSelectsSchedule,
                      },
                      { label: 'Delegation', value: vipDelegation },
                      {
                        label: 'RSVP / Contact',
                        value: `${vipRsvpPhone.trim() || '08034415491'} · ${vipSignatory}`,
                      },
                    ],
                signatories: [
                  { name: vipSignatory, role: vipSignatoryRole },
                  { name: vipSecName, role: 'Secretary General, DZPF' },
                ],
                sheetName: 'VIP Invitation',
                rsvpReply: {
                  phone: vipRsvpPhone.trim() || '08034415491',
                  email: vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com',
                  contactLabel: `${vipSignatory} · DZPF Secretariat`,
                  includeSlip: vipIncludeReplySlip,
                  isTraditionalRuler: vipType === 'Traditional Ruler / Emir',
                },
              });
              return;
            }
            if (tab === 'letterhead' && letterBody.trim()) {
              await downloadLetterAsExcel({
                filename: `dzpf-${template}-${recipientName || 'official'}`,
                logoSrc: DZPF_ASSETS.logo,
                refNumber: savedRef,
                dateLabel: formalDate,
                recipientName: recipientName || '[Recipient Name]',
                recipientAddress,
                subject: subject || `Official ${template}`,
                bodyText: letterBody,
                signatories: [{ name: signatoryName, role: `${signatoryRole}, DZPF` }],
                sheetName: template,
              });
              return;
            }
            if (tab === 'saved') {
              const active = savedLetters.find((d) => d.id === selectedSavedId) || savedLetters[0];
              if (active) {
                await downloadLetterAsExcel({
                  filename: `${active.refNumber}-${active.title}`,
                  logoSrc: DZPF_ASSETS.logo,
                  refNumber: active.refNumber,
                  dateLabel: active.createdAt,
                  recipientName: active.recipient || 'Official Recipient',
                  subject: active.title,
                  bodyText: active.body,
                  signatories: [{ name: active.createdBy, role: 'Authorized Signatory, DZPF' }],
                  sheetName: active.docType,
                });
              }
              return;
            }
            if (tab === 'constitution' && constitutionDocs[0]) {
              const cDoc = constitutionDocs[0];
              await downloadLetterAsExcel({
                filename: `${cDoc.refNumber}-constitution`,
                logoSrc: DZPF_ASSETS.logo,
                refNumber: cDoc.refNumber,
                dateLabel: cDoc.createdAt,
                recipientName: 'All Members & Officials of DZPF',
                subject: cDoc.title,
                bodyText: cDoc.body,
                signatories: [{ name: cDoc.createdBy, role: 'Custodian, DZPF' }],
                sheetName: 'Constitution',
              });
              return;
            }
            if (tab === 'minutes') {
              const mDoc =
                selectedDoc && selectedDoc.docType === 'Minutes' ? selectedDoc : minutesDocs[0];
              if (mDoc) {
                await downloadLetterAsExcel({
                  filename: `${mDoc.refNumber}-${mDoc.title}`,
                  logoSrc: DZPF_ASSETS.logo,
                  refNumber: mDoc.refNumber,
                  dateLabel: mDoc.createdAt,
                  recipientName: 'DZPF Executive & General Assembly',
                  subject: mDoc.title,
                  bodyText: mDoc.body,
                  signatories: [{ name: mDoc.createdBy, role: 'Secretary General, DZPF' }],
                  sheetName: 'Meeting Minutes',
                });
              }
              return;
            }
            if (tab === 'certificates' && certDocs[0]) {
              const cert = certDocs[0];
              await downloadLetterAsExcel({
                filename: `${cert.refNumber}-${cert.title}`,
                logoSrc: DZPF_ASSETS.logo,
                refNumber: cert.refNumber,
                dateLabel: cert.createdAt,
                recipientName: 'To Whom It May Concern',
                subject: cert.title,
                bodyText: cert.body,
                signatories: [{ name: cert.createdBy, role: 'Custodian, DZPF' }],
                sheetName: 'Certificate',
              });
            }
          }}
          className="no-print inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Download Excel (.xlsx)
        </button>
      </div>

      {/* Tabs — Admin-only tools are completely hidden from members and non-admin roles */}
      <div className="no-print flex items-center gap-1 p-1 bg-[#E6ECE9] rounded-lg overflow-x-auto max-w-full">
        {[
          ...(canManage
            ? [
                { id: 'vip', label: 'VIP Visit Invitations', icon: Landmark },
                { id: 'letterhead', label: 'Official Letterhead & AI', icon: FileText },
                {
                  id: 'saved',
                  label: `Saved Letters (${savedLetters.length})`,
                  icon: FolderOpen,
                },
              ]
            : []),
          { id: 'constitution', label: 'Constitution (Kundin Tsarin Mulki)', icon: BookOpen },
          { id: 'minutes', label: 'Meeting Minutes', icon: ScrollText },
          { id: 'certificates', label: 'CAC & Certificates', icon: Award },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#0B5345] text-white shadow-sm'
                  : 'text-[#0F1E1A]/75 hover:text-[#0F1E1A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {canManage && tab === 'vip' && (() => {
        const preset = VIP_PRESETS.find((p) => p.type === vipType) || VIP_PRESETS[0];
        const displayVisitDate = vipRecipientSelectsSchedule
          ? 'At your convenience (Please select: ____ / ____ / 202__)'
          : vipVisitDate
            ? new Date(`${vipVisitDate}T00:00:00`).toLocaleDateString('en-GB', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })
            : 'At your convenience (Please select: ____ / ____ / 202__)';
        const displayVisitTime = vipRecipientSelectsSchedule
          ? 'At your convenience (Please select: ____ : ____ AM/PM)'
          : vipVisitTime.trim() || 'At your convenience (Please select: ____ : ____ AM/PM)';

        const generatedVipText =
          vipBody.trim() ||
          (vipRecipientSelectsSchedule
            ? `${preset.salutation},\n\nOn behalf of the Executive Committee, Standing Committees, and entire membership of Daura Zone Progressive Forum (DZPF — Ingawa LGA, Yandoma Ward / Kwado & Katsina North Senatorial District), we write to respectfully request the honour of a courtesy visit to your esteemed office at a date and time most convenient for you.\n\nPurpose of Visit:\n${vipPurpose}\n\nVisit Details & Recipient Scheduling:\n- Visit Date: ${displayVisitDate}\n- Visit Time: ${displayVisitTime}\n- Delegation Size: ${vipDelegation}\n\nWe kindly leave the selection of date and time to your esteemed office and will gladly honour whichever slot suits your schedule best. Please let our Secretariat know your chosen date and time at your earliest convenience.\n\nAccept, ${preset.salutation}, the assurances of our highest regards.`
            : `${preset.salutation},\n\nOn behalf of the Executive Committee, Standing Committees, and entire membership of Daura Zone Progressive Forum (DZPF — Ingawa LGA, Yandoma Ward / Kwado & Katsina North Senatorial District), we write to respectfully request a courtesy visit to your esteemed office.\n\nPurpose of Visit:\n${vipPurpose}\n\nVisit Details:\n- Visit Date: ${displayVisitDate}\n- Visit Time: ${displayVisitTime}\n- Delegation Size: ${vipDelegation}\n\nWe would be deeply honoured by your kind consideration and look forward to confirmation from your good office.\n\nAccept, ${preset.salutation}, the assurances of our highest regards.`);

        return (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#0F1E1A]">
                  Courtesy-Visit Invitation Builder (Excel Export + Logo)
                </h3>
                <p className="text-xs text-[#52635D] mt-0.5">
                  Send formal visit letters to dignitaries with our official DZPF logo embedded automatically. Recipients choose their own convenient date &amp; time, and the letter opens directly in Excel without needing a PDF reader.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {VIP_PRESETS.map((p) => (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => {
                      setVipType(p.type);
                      setVipOffice(p.officePlaceholder);
                      setVipBody('');
                      setVipReviewed(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      vipType === p.type
                        ? 'bg-[#0B5345] text-white border-[#0B5345]'
                        : 'bg-[#F9FBFA] text-[#0F1E1A] border-[#DCE3E0] hover:bg-[#EAF2EF]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#52635D] mb-1">Dignitary Name & Title</label>
                  <input
                    value={vipName}
                    onChange={(e) => setVipName(e.target.value)}
                    placeholder={`e.g., ${preset.salutation} [Full Name]`}
                    className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#52635D] mb-1">Office / Address</label>
                  <input
                    value={vipOffice}
                    onChange={(e) => setVipOffice(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 bg-[#F6FAF8] border border-[#0B5345]/20 rounded-lg p-3 space-y-2.5">
                  <label className="flex items-start gap-2 text-xs font-semibold text-[#0B5345] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vipRecipientSelectsSchedule}
                      onChange={(e) => {
                        setVipRecipientSelectsSchedule(e.target.checked);
                        setVipBody('');
                        setVipReviewed(false);
                      }}
                      className="mt-0.5 accent-[#0B5345]"
                    />
                    <span>
                      Let recipient select their own convenient date &amp; time (Recommended)
                    </span>
                  </label>
                  {vipRecipientSelectsSchedule ? (
                    <p className="text-[11px] text-[#52635D] leading-relaxed">
                      The letter will respectfully invite the dignitary to choose any date and time that fits their schedule, with blank Date &amp; Time spaces ready for them to fill in.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block font-medium text-[#52635D] mb-1">Visit Date (Optional)</label>
                        <input
                          type="date"
                          value={vipVisitDate}
                          onChange={(e) => setVipVisitDate(e.target.value)}
                          className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#52635D] mb-1">Visit Time (Optional)</label>
                        <input
                          value={vipVisitTime}
                          onChange={(e) => setVipVisitTime(e.target.value)}
                          placeholder="e.g., 10:00 AM"
                          className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  )}
                  <label className="flex items-start gap-2 text-xs font-semibold text-[#0B5345] cursor-pointer pt-1 border-t border-[#0B5345]/15">
                    <input
                      type="checkbox"
                      checked={vipIncludeReplySlip}
                      onChange={(e) => setVipIncludeReplySlip(e.target.checked)}
                      className="mt-0.5 accent-[#0B5345]"
                    />
                    <span>
                      Include Fill-and-Send-Back Reply Slip (Date &amp; Time confirmation form)
                    </span>
                  </label>
                  {vipIncludeReplySlip && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div>
                        <label className="block font-medium text-[#52635D] mb-1">
                          Return Reply WhatsApp / Phone
                        </label>
                        <input
                          value={vipRsvpPhone}
                          onChange={(e) => setVipRsvpPhone(e.target.value)}
                          placeholder="e.g., 08034415491"
                          className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-[#52635D] mb-1">
                          Return Reply Email
                        </label>
                        <input
                          type="email"
                          value={vipRsvpEmail}
                          onChange={(e) => setVipRsvpEmail(e.target.value)}
                          placeholder="e.g., ismailyahaya4real@gmail.com"
                          className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                        />
                      </div>
                      <p className="sm:col-span-2 text-[11px] text-[#52635D] leading-relaxed">
                        The downloaded letter gives the politician / traditional ruler (or their PA / Palace Secretary) a dedicated Date &amp; Time reply form with one-tap <strong>WhatsApp</strong> &amp; <strong>Email</strong> send-back to this contact, plus a printable tear-off slip and an editable Excel reply sheet.
                      </p>
                    </div>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#52635D] mb-1">Delegation</label>
                  <input
                    value={vipDelegation}
                    onChange={(e) => setVipDelegation(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block font-medium text-[#52635D]">Purpose of Visit</label>
                    <div className="flex items-center gap-2">
                      {vipPrevPurpose !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setVipPurpose(vipPrevPurpose);
                            setVipPrevPurpose(null);
                            setVipRewriteNotice('');
                            setVipReviewed(false);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Undo
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={vipRewriteTarget !== null}
                        onClick={() =>
                          handleRewriteVip(
                            'purpose',
                            vipPurpose,
                            `VIP Courtesy Visit Invitation Purpose (${vipType})`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-md hover:bg-[#d7e8e1] disabled:opacity-50 cursor-pointer"
                      >
                        {vipRewriteTarget === 'purpose' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        AI Rewrite (English)
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    value={vipPurpose}
                    onChange={(e) => {
                      setVipPurpose(e.target.value);
                      setVipReviewed(false);
                    }}
                    className="w-full min-h-[105px] resize-y px-3 py-2 border border-[#DCE3E0] rounded-lg leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#52635D] mb-1">Coordinator / Lead Signatory</label>
                  <input
                    value={vipSignatory}
                    onChange={(e) => setVipSignatory(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#52635D] mb-1">Secretary General</label>
                  <input
                    value={vipSecName}
                    onChange={(e) => setVipSecName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block font-medium text-[#52635D]">
                      Custom Letter Body (optional override)
                    </label>
                    <div className="flex items-center gap-2">
                      {vipPrevBody !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setVipBody(vipPrevBody);
                            setVipPrevBody(null);
                            setVipRewriteNotice('');
                            setVipReviewed(false);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Undo
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={vipRewriteTarget !== null}
                        onClick={() =>
                          handleRewriteVip(
                            'body',
                            generatedVipText,
                            `VIP Courtesy Visit Invitation Letter (${vipType})`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-md hover:bg-[#d7e8e1] disabled:opacity-50 cursor-pointer"
                      >
                        {vipRewriteTarget === 'body' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        AI Rewrite (English)
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    value={vipBody}
                    onChange={(e) => {
                      setVipBody(e.target.value);
                      setVipReviewed(false);
                    }}
                    placeholder="Leave blank to use the auto-formatted official courtesy letter, or type rough English and click AI Rewrite..."
                    className="w-full min-h-[180px] resize-y px-3 py-2.5 text-sm border border-[#DCE3E0] rounded-lg leading-relaxed"
                  />
                  {vipRewriteNotice && (
                    <div
                      className={`mt-2 flex items-start gap-2 text-xs rounded-lg px-3 py-2 border ${
                        vipRewriteTone === 'success'
                          ? 'bg-[#EAF2EF] text-[#0B5345] border-[#0B5345]/25'
                          : 'bg-[#FCF6DE] text-[#0F1E1A] border-[#D4AC0D]/40'
                      }`}
                    >
                      {vipRewriteTone === 'success' && (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0B5345]" />
                      )}
                      <span>{vipRewriteNotice}</span>
                    </div>
                  )}
                  {vipRewriteError && (
                    <div className="mt-2 text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2">
                      {vipRewriteError}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#DCE3E0]">
                <label className="flex items-start gap-2 text-xs text-[#0F1E1A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vipReviewed}
                    onChange={(e) => {
                      setVipReviewed(e.target.checked);
                      setVipSaveBanner('');
                    }}
                    className="mt-0.5 accent-[#0B5345]"
                  />
                  <span>
                    I confirm the recipient&apos;s name, title, and purpose are accurate before downloading or saving this invitation.
                  </span>
                </label>
                {!vipReviewed && (
                  <p className="text-[11px] text-[#52635D]">
                    Tick the confirmation box above to enable Save to Document Vault.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isExportingVip}
                    onClick={async () => {
                      setIsExportingVip(true);
                      setVipActionStatus('');
                      try {
                        const formalDate = new Date().toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        });
                        await downloadPrintableLetterHtml({
                          filename: `dzpf-vip-invitation-${vipName || vipType}`,
                          logoSrc: DZPF_ASSETS.logo,
                          refNumber: savedRef,
                          dateLabel: formalDate,
                          recipientName: vipName || `[${preset.label} NAME]`,
                          recipientAddress: vipOffice,
                          subject: preset.defaultSubject,
                          bodyText: generatedVipText,
                          scheduleTitle: vipRecipientSelectsSchedule
                            ? 'Visit Details & Recipient Scheduling'
                            : 'Visit Schedule',
                          scheduleRows: vipBody.trim()
                            ? undefined
                            : [
                                {
                                  label: vipRecipientSelectsSchedule ? 'Select Visit Date' : 'Visit Date',
                                  value: displayVisitDate,
                                  editableHint: vipRecipientSelectsSchedule,
                                },
                                {
                                  label: vipRecipientSelectsSchedule ? 'Select Visit Time' : 'Visit Time',
                                  value: displayVisitTime,
                                  editableHint: vipRecipientSelectsSchedule,
                                },
                                { label: 'Delegation', value: vipDelegation },
                                {
                                  label: 'RSVP / Contact',
                                  value: `${vipRsvpPhone.trim() || '08034415491'} · ${vipSignatory}`,
                                },
                              ],
                          signatories: [
                            { name: vipSignatory, role: vipSignatoryRole },
                            { name: vipSecName, role: 'Secretary General, DZPF' },
                          ],
                          rsvpReply: {
                            phone: vipRsvpPhone.trim() || '08034415491',
                            email: vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com',
                            contactLabel: `${vipSignatory} · DZPF Secretariat`,
                            includeSlip: vipIncludeReplySlip,
                            isTraditionalRuler: vipType === 'Traditional Ruler / Emir',
                          },
                        });
                        setVipActionStatus(
                          vipIncludeReplySlip
                            ? 'Downloaded Invitation Letter with official logo, colours & Fill-and-Send-Back Reply Form attached right below the letter! Recipients can open it to fill Date & Time, send via WhatsApp/Email, or print/save as PDF.'
                            : 'Downloaded printable letter with DZPF logo! Open to print or save as PDF.'
                        );
                      } catch (err) {
                        setVipActionStatus(
                          err instanceof Error ? err.message : 'Could not download letter right now.'
                        );
                      } finally {
                        setIsExportingVip(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] disabled:opacity-60 cursor-pointer"
                  >
                    {isExportingVip ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Printer className="w-3.5 h-3.5" />
                    )}
                    {vipIncludeReplySlip
                      ? 'Download Letter + Reply Form (PDF)'
                      : 'Download as PDF'}
                  </button>
                  <button
                    type="button"
                    disabled={isExportingVip}
                    onClick={async () => {
                      setIsExportingVip(true);
                      setVipActionStatus('');
                      try {
                        const formalDate = new Date().toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        });
                        await downloadLetterAsExcel({
                          filename: `dzpf-vip-invitation-${vipName || vipType}`,
                          logoSrc: DZPF_ASSETS.logo,
                          refNumber: savedRef,
                          dateLabel: formalDate,
                          recipientName: vipName || `[${preset.label} NAME]`,
                          recipientAddress: vipOffice,
                          subject: preset.defaultSubject,
                          bodyText: generatedVipText,
                          scheduleTitle: vipRecipientSelectsSchedule
                            ? 'Visit Details & Recipient Scheduling'
                            : 'Visit Schedule',
                          scheduleRows: vipBody.trim()
                            ? undefined
                            : [
                                {
                                  label: vipRecipientSelectsSchedule ? 'Select Visit Date' : 'Visit Date',
                                  value: displayVisitDate,
                                  editableHint: vipRecipientSelectsSchedule,
                                },
                                {
                                  label: vipRecipientSelectsSchedule ? 'Select Visit Time' : 'Visit Time',
                                  value: displayVisitTime,
                                  editableHint: vipRecipientSelectsSchedule,
                                },
                                { label: 'Delegation', value: vipDelegation },
                                {
                                  label: 'RSVP / Contact',
                                  value: `${vipRsvpPhone.trim() || '08034415491'} · ${vipSignatory}`,
                                },
                              ],
                          signatories: [
                            { name: vipSignatory, role: vipSignatoryRole },
                            { name: vipSecName, role: 'Secretary General, DZPF' },
                          ],
                          sheetName: 'VIP Invitation',
                          rsvpReply: {
                            phone: vipRsvpPhone.trim() || '08034415491',
                            email: vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com',
                            contactLabel: `${vipSignatory} · DZPF Secretariat`,
                            includeSlip: vipIncludeReplySlip,
                            isTraditionalRuler: vipType === 'Traditional Ruler / Emir',
                          },
                        });
                        setVipActionStatus(
                          vipIncludeReplySlip
                            ? 'Downloaded Excel (.xlsx) with the Invitation Letter AND the Fill-and-Send-Back Reply Form attached right below it on Tab 1 (plus a standalone Tab 2 copy)!'
                            : 'Downloaded invitation as Excel (.xlsx) with DZPF logo!'
                        );
                      } catch (err) {
                        setVipActionStatus(
                          err instanceof Error ? err.message : 'Could not export Excel workbook.'
                        );
                      } finally {
                        setIsExportingVip(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#0B5345] text-[#0B5345] bg-[#EAF2EF] text-xs font-semibold rounded-lg hover:bg-[#d7e8e1] disabled:opacity-60 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    {vipIncludeReplySlip
                      ? 'Download Excel (.xlsx) + Reply Sheet'
                      : 'Download Excel (.xlsx)'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Assalamu Alaikum ${vipName || preset.salutation},\n\nPlease find attached our official Courtesy Visit Invitation Letter from Daura Zone Progressive Forum (DZPF) — Ref: ${savedRef}.\n\nWe kindly leave the choice of a convenient Date and Time to your esteemed office. You can simply open the attached letter to fill and reply with your preferred Date & Time directly to ${vipRsvpPhone.trim() || '08034415491'} (WhatsApp) or ${vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com'}.\n\nWith highest regards,\n${vipSignatory} (${vipSignatoryRole})\nDaura Zone Progressive Forum (DZPF)`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#15803D] text-white text-xs font-semibold rounded-lg hover:bg-[#166534] cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send Cover Note on WhatsApp
                    <ExternalLink className="w-3 h-3 opacity-80" />
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(generatedVipText);
                      setVipActionStatus(
                        ok
                          ? 'Letter text copied! You can paste it into WhatsApp or email.'
                          : 'Could not copy automatically — please select and copy from the box above.'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Text
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      disabled={!vipReviewed}
                      onClick={() => {
                        const ref = generateDocRef('SEC', documents.length + 51);
                        setSavedRef(ref);
                        onAddDocument({
                          refNumber: ref,
                          docType: 'Invitation',
                          language,
                          title: `Courtesy Visit (${vipType}) — ${vipName || preset.label}`,
                          body: generatedVipText,
                          recipient: vipName || preset.label,
                          createdBy: session.displayName,
                          adminApproved: true,
                        });
                        setVipSaveBanner(`Saved to Document Vault (Ref: ${ref}).`);
                      }}
                      className="px-4 py-2 border border-[#0B5345] text-[#0B5345] text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] disabled:opacity-40 cursor-pointer"
                    >
                      Save to Document Vault
                    </button>
                  )}
                </div>

                {vipActionStatus && (
                  <div className="flex items-start gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/25 rounded-lg px-3 py-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{vipActionStatus}</span>
                  </div>
                )}

                {vipSaveBanner && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/30 rounded-lg px-3 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      {vipSaveBanner}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('saved')}
                      className="font-bold underline underline-offset-2 cursor-pointer"
                    >
                      View Saved Letters →
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Live Executive Official VIP Letterhead (Excel Export Ready) */}
            {(() => {
              const nowDate = new Date();
              const formalDate = nowDate.toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              });
              const hasCustomBody = Boolean(vipBody.trim());

              return (
                <div className="print-surface relative bg-white border border-[#0B5345]/25 rounded-xl overflow-hidden shadow-md print:border-[#0B5345]/30">
                  {/* Subtle Centered Watermark Logo */}
                  <img
                    src={DZPF_ASSETS.logo}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full object-cover opacity-[0.045]"
                  />

                  {/* Institutional Header Band */}
                  <div className="relative bg-[#0B5345] text-white px-7 py-6 flex items-center gap-5 border-b-[3px] border-[#D4AC0D]">
                    <div className="rounded-full p-1 bg-white ring-2 ring-[#D4AC0D] shadow-md shrink-0">
                      <img
                        src={DZPF_ASSETS.logo}
                        alt="DZPF Official Logo"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FCF6DE]/90">
                        Official Correspondence · Katsina State, Nigeria
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold uppercase tracking-[0.04em] leading-tight mt-0.5 text-white">
                        <span className="inline-block border-b-2 border-[#D4AC0D] pb-0.5">
                          DAURA ZONE PROGRESSIVE FORUM{' '}
                          <span className="text-[#D4AC0D]">(DZPF)</span>
                        </span>
                      </h3>
                      <p className="text-xs italic font-medium text-[#FCF6DE] mt-0.5">
                        &ldquo;Unity, Progress &amp; Sustainable Grassroots Development&rdquo;
                      </p>
                      <p className="text-[10px] uppercase tracking-[0.08em] text-white/85 mt-1.5 font-medium">
                        Yandoma Ward, Ingawa LGA · Kwado · Katsina North Senatorial District
                      </p>
                      <p className="text-[11px] font-mono text-[#FCF6DE]/95 mt-0.5">
                        TEL: {vipRsvpPhone.trim() || '08034415491'} &nbsp;|&nbsp; EMAIL:{' '}
                        {vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com'}
                      </p>
                    </div>
                  </div>
                  {/* Thin Gold Sub-Rule */}
                  <div className="h-[2px] w-full bg-[#A68608]/60" />

                  {/* Reference & Date Metadata Bar */}
                  <div className="relative bg-[#F2F7F5] border-b border-[#D4DFD9] px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold uppercase tracking-[0.1em] text-[#8A6D07]">
                        Our Ref:{' '}
                      </span>
                      <span className="font-mono font-bold text-[#0F1E1A]">{savedRef}</span>
                    </div>
                    <div>
                      <span className="font-bold uppercase tracking-[0.1em] text-[#0B5345]">
                        Date:{' '}
                      </span>
                      <span className="italic font-semibold text-[#0F1E1A]">{formalDate}</span>
                    </div>
                  </div>

                  {/* Letter Content Body */}
                  <div className="relative px-8 py-7 space-y-5 text-[13.5px] text-[#1A2925]">
                    {/* Addressee Block */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8A6D07]">
                        To:
                      </div>
                      <div className="text-[15px] font-extrabold uppercase tracking-[0.02em] text-[#0B5345] leading-snug">
                        {vipName || `[${preset.label} NAME]`}
                      </div>
                      <div className="text-xs italic font-medium text-[#3C504A] max-w-md leading-relaxed">
                        {vipOffice}
                      </div>
                    </div>

                    {/* Subject Banner */}
                    <div className="border-y border-[#0B5345]/25 bg-[#F6FAF8] px-4 py-2.5 text-center">
                      <div className="text-[13px] font-extrabold uppercase tracking-[0.05em] text-[#0B5345]">
                        {preset.defaultSubject}
                      </div>
                      <div className="h-[2px] w-24 bg-[#D4AC0D] mx-auto mt-1.5" />
                    </div>

                    {/* Formatted Letter Body */}
                    {hasCustomBody ? (
                      <div className="whitespace-pre-wrap leading-[1.75] text-left sm:text-justify text-[#1A2925]">
                        {vipBody}
                      </div>
                    ) : (
                      <div className="space-y-4 leading-[1.75] text-left sm:text-justify">
                        <p className="font-bold italic text-[#0B5345] text-[14.5px]">
                          {preset.salutation},
                        </p>

                        <p>
                          On behalf of the{' '}
                          <strong className="font-bold text-[#0F1E1A]">
                            Executive Committee, Standing Committees,
                          </strong>{' '}
                          and the entire membership of the{' '}
                          <strong className="font-extrabold uppercase tracking-[0.02em] text-[#0B5345] underline decoration-[#D4AC0D] decoration-2 underline-offset-4">
                            DAURA ZONE PROGRESSIVE FORUM (DZPF)
                          </strong>{' '}
                          <span className="italic text-[#3C504A]">
                            (Yandoma Ward, Ingawa LGA · Kwado &amp; Katsina North Senatorial
                            District)
                          </span>
                          , we write to{' '}
                          <em className="italic font-semibold text-[#0F1E1A]">
                            respectfully request the honour of a courtesy visit
                          </em>{' '}
                          {vipRecipientSelectsSchedule
                            ? 'to your esteemed office at a date and time most convenient for you.'
                            : 'to your esteemed office.'}
                        </p>

                        {/* Purpose Heading */}
                        <div className="pt-1">
                          <h4 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#0B5345] border-b border-[#D4AC0D]/70 pb-1 inline-block mb-2">
                            Purpose of Visit
                          </h4>
                          <p className="text-[#1A2925]">{vipPurpose}</p>
                        </div>

                        {/* Visit Details & Recipient Scheduling Table */}
                        <div className="print-break-avoid border border-[#0B5345]/25 rounded-lg overflow-hidden my-3">
                          <div className="bg-[#0B5345] text-[#FCF6DE] px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em]">
                            {vipRecipientSelectsSchedule
                              ? 'Visit Details & Recipient Scheduling'
                              : 'Visit Schedule'}
                          </div>
                          <table className="w-full text-xs">
                            <tbody className="divide-y divide-[#DCE3E0]">
                              <tr className={vipRecipientSelectsSchedule ? 'bg-[#FFFDF2]' : 'bg-[#F9FCFA]'}>
                                <td className="py-2 px-4 font-bold uppercase tracking-[0.08em] text-[#8A6D07] w-40">
                                  {vipRecipientSelectsSchedule ? 'Select Visit Date' : 'Visit Date'}
                                </td>
                                <td className="py-2 px-4 font-bold text-[#0F1E1A]">
                                  {displayVisitDate}
                                </td>
                              </tr>
                              <tr className={vipRecipientSelectsSchedule ? 'bg-[#FFFDF2]' : 'bg-white'}>
                                <td className="py-2 px-4 font-bold uppercase tracking-[0.08em] text-[#8A6D07]">
                                  {vipRecipientSelectsSchedule ? 'Select Visit Time' : 'Visit Time'}
                                </td>
                                <td className="py-2 px-4 font-bold text-[#0B5345]">
                                  {displayVisitTime}
                                </td>
                              </tr>
                              <tr className="bg-[#F9FCFA]">
                                <td className="py-2 px-4 font-bold uppercase tracking-[0.08em] text-[#8A6D07]">
                                  Delegation
                                </td>
                                <td className="py-2 px-4 italic font-medium text-[#1A2925]">
                                  {vipDelegation}
                                </td>
                              </tr>
                              <tr className="bg-white">
                                <td className="py-2 px-4 font-bold uppercase tracking-[0.08em] text-[#8A6D07]">
                                  RSVP / Contact
                                </td>
                                <td className="py-2 px-4 font-mono font-semibold text-[#0F1E1A]">
                                  {vipRsvpPhone.trim() || '08034415491'} · {vipSignatory}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        <p>
                          {vipRecipientSelectsSchedule ? (
                            <>
                              We kindly leave the selection of date and time to your esteemed office
                              and will{' '}
                              <em className="italic font-semibold text-[#0B5345]">
                                gladly honour whichever slot
                              </em>{' '}
                              suits your schedule best. Kindly communicate your selected date and
                              time to our Secretariat via the RSVP contact above.
                            </>
                          ) : (
                            <>
                              We would be{' '}
                              <em className="italic font-semibold text-[#0B5345]">
                                deeply honoured
                              </em>{' '}
                              by your kind consideration and look forward to confirmation from your
                              good office.
                            </>
                          )}
                        </p>

                        <p className="italic text-[#1A2925] pt-1">
                          Accept,{' '}
                          <strong className="font-bold not-italic text-[#0B5345]">
                            {preset.salutation},
                          </strong>{' '}
                          the assurances of our{' '}
                          <strong className="font-bold text-[#0F1E1A]">
                            highest regards and continued esteem.
                          </strong>
                        </p>
                      </div>
                    )}

                    {/* Formal Dual Signature Block */}
                    <div className="print-break-avoid pt-6">
                      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#52635D] mb-4">
                        Yours Faithfully,{' '}
                        <span className="text-[#0B5345] underline decoration-[#D4AC0D] decoration-2 underline-offset-4">
                          FOR: DAURA ZONE PROGRESSIVE FORUM (DZPF)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-8 items-end">
                        <div>
                          <div className="h-10 border-b border-[#0B5345]/60 w-44 mb-2" />
                          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-[#0B5345]">
                            {vipSignatory}
                          </div>
                          <div className="text-[11px] italic font-medium text-[#52635D]">
                            {vipSignatoryRole}
                          </div>
                        </div>
                        <div>
                          <div className="h-10 border-b border-[#0B5345]/60 w-44 mb-2" />
                          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-[#0B5345]">
                            {vipSecName}
                          </div>
                          <div className="text-[11px] italic font-medium text-[#52635D]">
                            Secretary General, DZPF
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Official Tear-Off / Fill-and-Return Reply Slip Preview */}
                    {vipIncludeReplySlip && (
                      <div className="print-break-avoid pt-5">
                        <div className="relative border-t border-dashed border-[#8A6D07] text-center mb-3">
                          <span className="inline-block bg-white px-2.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-[#8A6D07] -translate-y-1/2">
                            &#9986; Official Response &amp; Visit Confirmation Slip — Complete &amp; Return
                          </span>
                        </div>
                        <div className="border-[1.5px] border-[#0B5345] rounded-lg overflow-hidden text-xs">
                          <div className="bg-[#EAF2EF] text-[#0B5345] px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-[0.12em] border-b border-[#0B5345]/25">
                            <span>
                              {vipType === 'Traditional Ruler / Emir'
                                ? 'Royal Palace / Office Schedule Confirmation'
                                : 'Recipient Schedule Confirmation'}
                            </span>
                            <span className="font-mono text-[#0F1E1A]">REF: {savedRef}</span>
                          </div>
                          <table className="w-full text-[11px] border-collapse">
                            <tbody>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  {vipType === 'Traditional Ruler / Emir'
                                    ? 'From (Royal Office)'
                                    : 'From (Dignitary)'}
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2 font-bold text-[#0B5345]" colSpan={3}>
                                  {vipName || `[${preset.label} NAME]`}
                                </td>
                              </tr>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="w-32 bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  Confirmed Date
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2 font-bold text-[#0B5345] border-r border-[#DCE3E0]">
                                  ____ / ____ / 202__
                                </td>
                                <td className="w-32 bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  Confirmed Time
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2 font-bold text-[#0B5345]">
                                  ____ : ____ AM/PM
                                </td>
                              </tr>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  {vipType === 'Traditional Ruler / Emir'
                                    ? 'Palace / Venue'
                                    : 'Confirmed Venue'}
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2 text-[#52635D]" colSpan={3}>
                                  &nbsp;
                                </td>
                              </tr>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  {vipType === 'Traditional Ruler / Emir'
                                    ? 'Palace Secretary'
                                    : 'PA / Officer'}
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2 border-r border-[#DCE3E0]">
                                  &nbsp;
                                </td>
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  Phone / WhatsApp
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2">&nbsp;</td>
                              </tr>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  Protocol Notes
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-2" colSpan={3}>
                                  &nbsp;
                                </td>
                              </tr>
                              <tr className="border-t border-[#DCE3E0]">
                                <td className="bg-[#F9FCFA] px-2.5 py-2 font-bold uppercase text-[9.5px] text-[#8A6D07] border-r border-[#DCE3E0]">
                                  Signature &amp; Stamp
                                </td>
                                <td className="bg-[#FFFDF2] px-2.5 py-3" colSpan={3}>
                                  &nbsp;
                                </td>
                              </tr>
                            </tbody>
                          </table>
                          <div className="bg-[#F2F7F5] border-t border-[#DCE3E0] px-3 py-1.5 text-[10px] text-[#3C504A] text-center">
                            Return to <strong>{vipSignatory}</strong> · WhatsApp/Tel:{' '}
                            <strong>{vipRsvpPhone.trim() || '08034415491'}</strong> · Email:{' '}
                            <strong>{vipRsvpEmail.trim() || 'ismailyahaya4real@gmail.com'}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Authoritative Footer Band */}
                  <div className="relative bg-[#0B5345] text-white/95 border-t-[3px] border-[#D4AC0D] px-6 py-2.5 text-center">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FCF6DE]">
                      Daura Zone · 12 Local Government Areas of Katsina North Senatorial District
                    </div>
                    <div className="text-[9px] italic text-white/85 mt-0.5">
                      Daura · Baure · Zango · Mai&rsquo;adua · Sandamu · Mashi · Mani · Dutsi ·
                      Ingawa · Kusada · Kankia · Bindawa
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        );
      })()}

      {canManage && tab === 'letterhead' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Controls */}
          <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Template</label>
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value as DocumentType)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Letter">Official Letter</option>
                  <option value="Invitation">Meeting / Event Invitation</option>
                  <option value="Confirmation">Membership Confirmation Letter</option>
                  <option value="Report">Official Report Cover</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Draft Language</label>
                <select
                  value={draftLang}
                  onChange={(e) => setDraftLang(e.target.value as Language)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="en">English</option>
                  <option value="ha">Hausa</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Recipient Name</label>
                <input
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g., Alh. Umaru Danjuma"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Recipient Address</label>
                <input
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder="LGA / Ward / Office"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#52635D] mb-1">Subject</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Invitation to Q1 Zonal Stakeholder Meeting"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">
                  Meeting Date (Optional — leave blank if recipient selects)
                </label>
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Venue</label>
                <input
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Daura Civic Hall"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#52635D]">
                    Key Facts / Message Points (AI will not invent facts)
                  </label>
                  <AiRewriteButton
                    value={keyPoints}
                    context="Official Letter Key Message Points"
                    onChange={setKeyPoints}
                  />
                </div>
                <textarea
                  rows={4}
                  value={keyPoints}
                  onChange={(e) => setKeyPoints(e.target.value)}
                  placeholder="Provide only verified facts, purpose, and time..."
                  className="w-full min-h-[100px] resize-y px-3 py-2 border border-[#DCE3E0] rounded-lg leading-relaxed"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Signatory Name</label>
                <input
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Signatory Role</label>
                <input
                  value={signatoryRole}
                  onChange={(e) => setSignatoryRole(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleAiDraft}
                disabled={isDrafting}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] disabled:opacity-60"
              >
                {isDrafting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                {draftLang === 'ha' ? 'Rubuta Daftari (Hausa)' : 'Draft with AI (Grounded)'}
              </button>
              <span className="text-[11px] text-[#52635D]">
                Strict grounding: leaves [TO BE PROVIDED] for missing facts.
              </span>
            </div>

            {draftNotice && (
              <div
                className={`flex items-start gap-2 text-xs rounded-lg px-3 py-2 border ${
                  draftNoticeTone === 'success'
                    ? 'bg-[#EAF2EF] text-[#0B5345] border-[#0B5345]/25'
                    : 'bg-[#FCF6DE] text-[#0F1E1A] border-[#D4AC0D]/40'
                }`}
              >
                {draftNoticeTone === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0B5345]" />
                )}
                <span>{draftNotice}</span>
              </div>
            )}
            {draftError && (
              <div className="text-xs bg-red-50 text-red-700 border border-red-200 rounded-lg px-3 py-2">
                {draftError}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-[#52635D]">
                  Editable Letter Body
                </label>
                {draftLang === 'en' && (
                  <div className="flex items-center gap-2">
                    {letterPrevBody !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setLetterBody(letterPrevBody);
                          setLetterPrevBody(null);
                          setDraftNotice('');
                          setAdminReviewed(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Undo
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isRewritingLetter || !letterBody.trim()}
                      onClick={handleRewriteLetterBody}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-md hover:bg-[#d7e8e1] disabled:opacity-50 cursor-pointer"
                    >
                      {isRewritingLetter ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      AI Rewrite (English)
                    </button>
                  </div>
                )}
              </div>
              <textarea
                rows={8}
                value={letterBody}
                onChange={(e) => {
                  setLetterBody(e.target.value);
                  setAdminReviewed(false);
                }}
                placeholder="Type your message directly or click Draft with AI above. For English messages, click AI Rewrite to make it clear and professional..."
                className="w-full min-h-[190px] resize-y px-3 py-2.5 text-sm border border-[#DCE3E0] rounded-lg font-sans leading-relaxed"
              />
            </div>

            {/* Batch Invitation Selector */}
            {template === 'Invitation' && (
              <div className="border-t border-[#DCE3E0] pt-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F1E1A] mb-2">
                  <Users className="w-3.5 h-3.5 text-[#0B5345]" />
                  Batch Invitation Recipients ({batchMemberIds.length} selected)
                </div>
                <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {members.slice(0, 8).map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 px-2 py-1 border border-[#DCE3E0] rounded cursor-pointer hover:bg-[#F9FBFA]"
                    >
                      <input
                        type="checkbox"
                        checked={batchMemberIds.includes(m.id)}
                        onChange={() => toggleBatchMember(m.id)}
                        className="accent-[#0B5345]"
                      />
                      <span className="truncate">{m.fullName}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Mandatory Admin Review Checkbox */}
            <div className="border-t border-[#DCE3E0] pt-3 space-y-3">
              <label className="flex items-start gap-2 text-xs text-[#0F1E1A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminReviewed}
                  onChange={(e) => {
                    setAdminReviewed(e.target.checked);
                    setLetterSaveBanner('');
                  }}
                  className="mt-0.5 accent-[#0B5345]"
                />
                <span>
                  <CheckSquare className="w-3.5 h-3.5 inline mr-1 text-[#0B5345]" />
                  I have reviewed and verified every name, date, venue, and commitment before issuing this document.
                </span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isExportingLetter || !letterBody.trim()}
                  onClick={async () => {
                    setIsExportingLetter(true);
                    setLetterActionStatus('');
                    await downloadLetterAsExcel({
                      filename: `dzpf-${template}-${recipientName || 'official'}`,
                      logoSrc: DZPF_ASSETS.logo,
                      refNumber: savedRef,
                      dateLabel: new Date().toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                      recipientName: recipientName || '[Recipient Name]',
                      recipientAddress,
                      subject: subject || `Official ${template}`,
                      bodyText: letterBody,
                      signatories: [{ name: signatoryName, role: `${signatoryRole}, DZPF` }],
                      sheetName: template,
                    });
                    setIsExportingLetter(false);
                    setLetterActionStatus(
                      'Downloaded official document as Excel (.xlsx) with DZPF logo! Opens directly without needing a PDF reader.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] disabled:opacity-40 cursor-pointer"
                >
                  {isExportingLetter ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  )}
                  Download Excel (.xlsx)
                </button>
                <button
                  type="button"
                  disabled={isExportingLetter || !letterBody.trim()}
                  onClick={async () => {
                    setIsExportingLetter(true);
                    setLetterActionStatus('');
                    await downloadPrintableLetterHtml({
                      filename: `dzpf-${template}-${recipientName || 'official'}`,
                      logoSrc: DZPF_ASSETS.logo,
                      refNumber: savedRef,
                      dateLabel: new Date().toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                      recipientName: recipientName || '[Recipient Name]',
                      recipientAddress,
                      subject: subject || `Official ${template}`,
                      bodyText: letterBody,
                      signatories: [{ name: signatoryName, role: `${signatoryRole}, DZPF` }],
                    });
                    setIsExportingLetter(false);
                    setLetterActionStatus(
                      'Downloaded printable letter as PDF / HTML with DZPF logo! Open to print or save as PDF.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#0B5345] text-[#0B5345] bg-white text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] disabled:opacity-40 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#0B5345]" />
                  Download as PDF
                </button>
                <button
                  type="button"
                  disabled={!letterBody.trim()}
                  onClick={async () => {
                    const ok = await copyTextSafely(letterBody);
                    setLetterActionStatus(
                      ok ? 'Letter text copied!' : 'Could not copy automatically — please copy from the text box.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] disabled:opacity-40 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Text
                </button>
                {canManage && (
                  <button
                    onClick={handleSaveLetter}
                    disabled={!adminReviewed || !letterBody.trim()}
                    className="px-4 py-2 border border-[#0B5345] text-[#0B5345] text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] disabled:opacity-40 cursor-pointer"
                  >
                    Approve &amp; Save to Vault
                  </button>
                )}
              </div>

              {letterActionStatus && (
                <div className="flex items-start gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/25 rounded-lg px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{letterActionStatus}</span>
                </div>
              )}

              {letterSaveBanner && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/30 rounded-lg px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {letterSaveBanner}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTab('saved')}
                    className="font-bold underline underline-offset-2 cursor-pointer"
                  >
                    View Saved Letters →
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Live Official Letterhead Preview (Printable) */}
          <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl p-8 shadow-sm space-y-6">
            <div className="flex items-center gap-4 border-b-2 border-[#0B5345] pb-4">
              <img
                src={DZPF_ASSETS.logo}
                alt="DZPF Seal"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover shrink-0"
              />
              <div>
                <h3 className="text-lg font-extrabold uppercase text-[#0B5345] tracking-[0.03em]">
                  <span className="inline-block border-b-2 border-[#D4AC0D] pb-0.5">
                    DAURA ZONE PROGRESSIVE FORUM (DZPF)
                  </span>
                </h3>
                <p className="text-xs text-[#52635D] mt-1">
                  Katsina North Senatorial District · Daura, Katsina State, Nigeria
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 text-xs font-mono text-[#52635D]">
              <span>Ref: {savedRef}</span>
              <span>Date: {new Date().toISOString().slice(0, 10)}</span>
            </div>

            <div className="text-sm text-[#0F1E1A] space-y-1">
              <div className="font-semibold">
                {batchMemberIds.length > 0
                  ? `Batch Recipients (${batchMemberIds.length} Selected Members)`
                  : recipientName || '[Recipient Name]'}
              </div>
              {recipientAddress && <div className="text-xs text-[#52635D]">{recipientAddress}</div>}
            </div>

            {subject && (
              <div className="text-sm font-bold text-[#0B5345] underline underline-offset-4">
                {subject}
              </div>
            )}

            <div className="text-sm text-[#0F1E1A] whitespace-pre-wrap leading-relaxed min-h-[200px]">
              {letterBody ||
                'Your approved official letter, invitation, or confirmation preview will appear here ready for Excel (.xlsx) export.'}
            </div>

            <div className="pt-6 border-t border-[#DCE3E0] text-sm">
              <div className="font-bold text-[#0F1E1A]">{signatoryName}</div>
              <div className="text-xs text-[#52635D]">{signatoryRole}, DZPF</div>
            </div>
          </div>
        </div>
      )}

      {canManage && tab === 'saved' && (() => {
        const activeSaved =
          savedLetters.find((d) => d.id === selectedSavedId) || savedLetters[0] || null;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="no-print space-y-2">
              {savedLetters.length === 0 ? (
                <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 text-center text-sm text-[#52635D]">
                  No saved invitations or letters yet. Create one in VIP Visit Invitations or Official Letterhead and click Save to Document Vault.
                </div>
              ) : (
                savedLetters.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedSavedId(doc.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      activeSaved?.id === doc.id
                        ? 'border-[#0B5345] bg-[#EAF2EF]'
                        : 'border-[#DCE3E0] bg-white hover:bg-[#F9FBFA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-[#0B5345]">
                        {doc.refNumber}
                      </span>
                      <span className="text-[#52635D]">{doc.docType}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#0F1E1A] mt-0.5 line-clamp-2">
                      {doc.title}
                    </div>
                    <div className="text-[11px] text-[#52635D] mt-1">
                      {doc.createdAt} · {doc.createdBy}
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="print-surface lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-6">
              {activeSaved ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE3E0] pb-4">
                    <div>
                      <div className="text-xs font-mono text-[#0B5345]">
                        {activeSaved.refNumber} · {activeSaved.docType}
                      </div>
                      <h3 className="text-lg font-bold text-[#0F1E1A] mt-0.5">
                        {activeSaved.title}
                      </h3>
                      <div className="text-xs text-[#52635D] mt-0.5">
                        Saved {activeSaved.createdAt} by {activeSaved.createdBy}
                        {activeSaved.recipient ? ` · To: ${activeSaved.recipient}` : ''}
                      </div>
                    </div>
                    <div className="no-print flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadLetterAsExcel({
                            filename: `${activeSaved.refNumber}-${activeSaved.title}`,
                            logoSrc: DZPF_ASSETS.logo,
                            refNumber: activeSaved.refNumber,
                            dateLabel: activeSaved.createdAt,
                            recipientName: activeSaved.recipient || 'Official Recipient',
                            subject: activeSaved.title,
                            bodyText: activeSaved.body,
                            signatories: [
                              { name: activeSaved.createdBy, role: 'Authorized Signatory, DZPF' },
                            ],
                            sheetName: activeSaved.docType,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Download Excel (.xlsx)
                      </button>
                      <button
                        type="button"
                        onClick={() => copyTextSafely(activeSaved.body)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DCE3E0] text-[#0F1E1A] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </button>
                    </div>
                  </div>
                  <div className="text-sm whitespace-pre-wrap leading-relaxed text-[#0F1E1A]">
                    {activeSaved.body}
                  </div>
                </div>
              ) : (
                <div className="text-sm text-[#52635D] py-12 text-center">
                  Select a saved invitation or letter to preview, download as Excel (.xlsx), or copy.
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'constitution' && (
        <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl p-8 max-w-4xl space-y-5">
          {constitutionDocs.map((doc) => (
            <div key={doc.id} className="space-y-4">
              <div className="border-b-2 border-[#D4AC0D] pb-4 flex items-center gap-3">
                <img
                  src={DZPF_ASSETS.logo}
                  alt="DZPF Seal"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover"
                />
                <div>
                  <h3 className="text-xl font-bold text-[#0B5345]">{doc.title}</h3>
                  <div className="text-xs font-mono text-[#52635D]">
                    {doc.refNumber} · Version {doc.version} · Updated {doc.createdAt}
                  </div>
                </div>
              </div>
              <div className="text-sm text-[#0F1E1A] whitespace-pre-wrap leading-relaxed">
                {doc.body}
              </div>
              {doc.changeNote && (
                <div className="text-xs text-[#52635D] border-t border-[#DCE3E0] pt-3">
                  Revision note: {doc.changeNote}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'minutes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="no-print space-y-3">
            {canManage && (
              <div className="bg-white border border-[#DCE3E0] rounded-xl p-4 space-y-3">
                <h4 className="text-sm font-bold text-[#0F1E1A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0B5345]" />
                  Add New Minutes
                </h4>
                <input
                  value={minutesTitle}
                  onChange={(e) => setMinutesTitle(e.target.value)}
                  placeholder="Meeting title & date..."
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[#52635D]">
                      Minutes Text
                    </label>
                    <AiRewriteButton
                      value={minutesBody}
                      context="Official Meeting Minutes"
                      onChange={setMinutesBody}
                    />
                  </div>
                  <textarea
                    rows={5}
                    value={minutesBody}
                    onChange={(e) => setMinutesBody(e.target.value)}
                    placeholder="Attendance, agenda items, resolutions..."
                    className="w-full min-h-[140px] resize-y px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg leading-relaxed"
                  />
                </div>
                <button
                  onClick={() => {
                    if (!minutesTitle.trim() || !minutesBody.trim()) return;
                    const ref = generateDocRef('SEC', documents.length + 50);
                    onAddDocument({
                      refNumber: ref,
                      docType: 'Minutes',
                      language,
                      title: minutesTitle.trim(),
                      body: minutesBody.trim(),
                      createdBy: session.displayName,
                      adminApproved: true,
                    });
                    setMinutesTitle('');
                    setMinutesBody('');
                    setMinutesSaveBanner(`Saved minutes (${ref}) to vault.`);
                  }}
                  className="w-full py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] cursor-pointer"
                >
                  Save Minutes
                </button>
                {minutesSaveBanner && (
                  <div className="text-xs bg-[#EAF2EF] text-[#0B5345] border border-[#0B5345]/25 rounded-lg px-3 py-2">
                    {minutesSaveBanner}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              {minutesDocs.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setSelectedDoc(d)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                    selectedDoc?.id === d.id
                      ? 'border-[#0B5345] bg-[#EAF2EF]'
                      : 'border-[#DCE3E0] bg-white hover:bg-[#F9FBFA]'
                  }`}
                >
                  <div className="text-xs font-mono text-[#0B5345]">{d.refNumber}</div>
                  <div className="text-sm font-semibold text-[#0F1E1A] mt-0.5">{d.title}</div>
                  <div className="text-[11px] text-[#52635D] mt-0.5">{d.createdAt}</div>
                </button>
              ))}
            </div>
          </div>

            <div className="print-surface lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-6">
            {selectedDoc && selectedDoc.docType === 'Minutes' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE3E0] pb-3">
                  <div>
                    <div className="text-xs font-mono text-[#0B5345]">{selectedDoc.refNumber}</div>
                    <h3 className="text-lg font-bold text-[#0F1E1A] mt-1">{selectedDoc.title}</h3>
                    <div className="text-xs text-[#52635D] mt-1">
                      Recorded by {selectedDoc.createdBy} · {selectedDoc.createdAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadLetterAsExcel({
                        filename: `${selectedDoc.refNumber}-${selectedDoc.title}`,
                        logoSrc: DZPF_ASSETS.logo,
                        refNumber: selectedDoc.refNumber,
                        dateLabel: selectedDoc.createdAt,
                        recipientName: 'DZPF Executive & General Assembly',
                        subject: selectedDoc.title,
                        bodyText: selectedDoc.body,
                        signatories: [
                          { name: selectedDoc.createdBy, role: 'Secretary General, DZPF' },
                        ],
                        sheetName: 'Meeting Minutes',
                      })
                    }
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel (.xlsx)
                  </button>
                </div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed text-[#0F1E1A]">
                  {selectedDoc.body}
                </div>
              </div>
            ) : (
              <div className="text-sm text-[#52635D] py-12 text-center">
                Select meeting minutes on the left to inspect or download as Excel (.xlsx).
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'certificates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {certDocs.map((c) => (
            <div key={c.id} className="print-surface bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-[#0B5345]">{c.refNumber}</div>
                  <h3 className="text-base font-bold text-[#0F1E1A] mt-1">{c.title}</h3>
                </div>
                <Award className="w-6 h-6 text-[#D4AC0D] shrink-0" />
              </div>
              <p className="text-xs text-[#0F1E1A] whitespace-pre-wrap leading-relaxed bg-[#F9FBFA] border border-[#DCE3E0] rounded-lg p-3.5">
                {c.body}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-[11px] text-[#52635D]">
                  Custodian: {c.createdBy} · Filed {c.createdAt}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadLetterAsExcel({
                      filename: `${c.refNumber}-${c.title}`,
                      logoSrc: DZPF_ASSETS.logo,
                      refNumber: c.refNumber,
                      dateLabel: c.createdAt,
                      recipientName: 'To Whom It May Concern',
                      subject: c.title,
                      bodyText: c.body,
                      signatories: [{ name: c.createdBy, role: 'Custodian, DZPF' }],
                      sheetName: 'Certificate',
                    })
                  }
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Download Excel (.xlsx)
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
