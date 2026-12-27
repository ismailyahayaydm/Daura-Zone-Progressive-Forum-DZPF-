import { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  CreditCard,
  Download,
  CheckCircle2,
  XCircle,
  Ban,
  Shield,
  History,
  Building2,
  Send,
  Landmark,
  Clock,
  X,
} from 'lucide-react';
import type {
  FinanceRecord,
  Language,
  LgaName,
  MemberBankDetails,
  MemberRecord,
  PrivacyRequestRecord,
  RoleSession,
} from '../lib/types.ts';
import {
  DAURA_LGAS,
  LGA_MAP,
  buildPrivacySafeMemberCsv,
  canPerformAction,
  downloadTextFile,
  formatNgn,
  generateMemberId,
  maskAccountNumber,
  maskNin,
} from '../lib/dzpfUtils.ts';
import { t } from '../lib/i18n.ts';
import { DZPF_ASSETS, NIGERIAN_BANKS } from '../data/dzpfSeed.ts';
import { AiRewriteButton } from './AiRewriteButton.tsx';

interface MembersViewProps {
  members: MemberRecord[];
  finance: FinanceRecord[];
  session: RoleSession;
  language: Language;
  onAddMember: (member: Omit<MemberRecord, 'id' | 'history'>) => void;
  onUpdateStatus: (memberId: string, status: MemberRecord['status'], reason?: string) => void;
  onUpdateBankDetails?: (memberDocId: string, details: MemberBankDetails) => void;
  onViewIdCard: (member: MemberRecord) => void;
  onSubmitPrivacyRequest: (req: Omit<PrivacyRequestRecord, 'id' | 'createdAt' | 'status'>) => void;
  onLogAction: (action: string, targetId: string, summary: string) => void;
  openAddOnMount?: boolean;
  onConsumeOpenAdd?: () => void;
  openBankTabOnMount?: boolean;
  onConsumeOpenBankTab?: () => void;
  openIdApprovalsOnMount?: boolean;
  onConsumeOpenIdApprovals?: () => void;
  onDecideIdCard?: (memberDocId: string, decision: 'Approved' | 'Rejected', reason?: string) => void;
  onSendMoney?: (member: MemberRecord) => void;
}

export function MembersView({
  members,
  finance,
  session,
  language,
  onAddMember,
  onUpdateStatus,
  onUpdateBankDetails,
  onViewIdCard,
  onSubmitPrivacyRequest,
  onLogAction,
  openAddOnMount,
  onConsumeOpenAdd,
  openBankTabOnMount,
  onConsumeOpenBankTab,
  openIdApprovalsOnMount,
  onConsumeOpenIdApprovals,
  onDecideIdCard,
  onSendMoney,
}: MembersViewProps) {
  const copy = t(language);
  const canManage = canPerformAction(session, 'manage_members');
  const canRecordFinance = canPerformAction(session, 'record_finance');
  const canEditBank = Boolean(onUpdateBankDetails && (canManage || canRecordFinance));
  const canExport = canPerformAction(session, 'export_csv');
  const [subTab, setSubTab] = useState<'directory' | 'bank_details' | 'id_approvals' | 'applications' | 'hierarchy' | 'portal'>(
    session.role === 'member'
      ? 'portal'
      : openBankTabOnMount
      ? 'bank_details'
      : openIdApprovalsOnMount
      ? 'id_approvals'
      : 'directory'
  );
  const [search, setSearch] = useState('');
  const [lgaFilter, setLgaFilter] = useState('All');
  const [wardFilter, setWardFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [ageFilter, setAgeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [includeContactCsv, setIncludeContactCsv] = useState(false);
  const [showAdd, setShowAdd] = useState(Boolean(openAddOnMount));
  const [suspendTarget, setSuspendTarget] = useState<MemberRecord | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [idRejectTarget, setIdRejectTarget] = useState<MemberRecord | null>(null);
  const [idRejectReason, setIdRejectReason] = useState('');
  const [historyMember, setHistoryMember] = useState<MemberRecord | null>(null);
  const [bankTarget, setBankTarget] = useState<MemberRecord | null>(null);
  const [bankProceedSend, setBankProceedSend] = useState(false);
  const [bankSelect, setBankSelect] = useState('');
  const [customBankName, setCustomBankName] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankConsent, setBankConsent] = useState(false);
  const [bankModalError, setBankModalError] = useState('');
  const [privacyType, setPrivacyType] = useState<PrivacyRequestRecord['requestType']>('Correction');
  const [privacyDetails, setPrivacyDetails] = useState('');
  const [privacySubmitted, setPrivacySubmitted] = useState(false);

  if (openAddOnMount && onConsumeOpenAdd) {
    setTimeout(() => {
      setShowAdd(true);
      onConsumeOpenAdd();
    }, 0);
  }

  if (openBankTabOnMount && onConsumeOpenBankTab) {
    setTimeout(() => {
      setSubTab('bank_details');
      onConsumeOpenBankTab();
    }, 0);
  }

  if (openIdApprovalsOnMount && onConsumeOpenIdApprovals) {
    setTimeout(() => {
      setSubTab('id_approvals');
      onConsumeOpenIdApprovals();
    }, 0);
  }

  const [form, setForm] = useState({
    fullName: '',
    gender: 'Male' as 'Male' | 'Female',
    ageGroup: 'Youth' as 'Youth' | 'Adult',
    lga: (session.assignedLga || 'Daura') as LgaName,
    ward: session.assignedWard || 'Sarkin Yara A',
    community: '',
    occupation: '',
    roleTitle: '',
    phone: '',
    email: '',
    ninRaw: '',
    photoUrl: '',
    photoConsent: false,
    dataConsent: false,
  });

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (subTab === 'applications' && m.status !== 'Pending') return false;
      if (lgaFilter !== 'All' && m.lga !== lgaFilter) return false;
      if (wardFilter !== 'All' && m.ward !== wardFilter) return false;
      if (genderFilter !== 'All' && m.gender !== genderFilter) return false;
      if (ageFilter !== 'All' && m.ageGroup !== ageFilter) return false;
      if (subTab === 'directory' && statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.ward.toLowerCase().includes(q) ||
          m.occupation.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, subTab, lgaFilter, wardFilter, genderFilter, ageFilter, statusFilter, search]);

  const wardOptions = lgaFilter !== 'All' ? LGA_MAP[lgaFilter as LgaName]?.wards || [] : [];
  const formWards = LGA_MAP[form.lga]?.wards || [];
  const pendingCount = members.filter((m) => m.status === 'Pending').length;
  const pendingIdCount = members.filter((m) => m.idCardStatus === 'PendingApproval').length;
  const linkedBankCount = members.filter(
    (m) => m.bankDetails?.payoutConsent && m.bankDetails?.accountNumberMasked
  ).length;
  const selfMember = members.find((m) => m.ownerUid === session.uid) || members[0];

  const openBankModal = (m: MemberRecord, proceedToSend = false) => {
    const existingBank = m.bankDetails?.bankName || '';
    const isListed = !existingBank || NIGERIAN_BANKS.includes(existingBank);
    setBankTarget(m);
    setBankProceedSend(proceedToSend);
    setBankSelect(isListed ? existingBank : 'Other Nigerian Bank');
    setCustomBankName(isListed ? '' : existingBank);
    setBankAccountName(m.bankDetails?.accountName || m.fullName);
    setBankAccountNumber('');
    setBankConsent(Boolean(m.bankDetails?.payoutConsent));
    setBankModalError('');
  };

  const handleSaveMemberBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankTarget || !onUpdateBankDetails) return;
    setBankModalError('');
    const finalBankName =
      bankSelect === 'Other Nigerian Bank' ? customBankName.trim() : bankSelect.trim();
    if (!finalBankName) {
      setBankModalError('Please select a Nigerian bank.');
      return;
    }
    if (!bankAccountName.trim()) {
      setBankModalError('Please enter the account holder name.');
      return;
    }
    const digits = bankAccountNumber.replace(/\D/g, '');
    if (digits && digits.length !== 10) {
      setBankModalError('Nigerian bank account numbers (NUBAN) must be exactly 10 digits.');
      return;
    }
    const masked = digits
      ? maskAccountNumber(digits)
      : bankTarget.bankDetails?.accountNumberMasked || '';
    if (!masked || masked === 'Not provided') {
      setBankModalError('Please enter the 10-digit account number.');
      return;
    }
    if (!bankConsent) {
      setBankModalError('Member consent confirmation is required before saving bank details.');
      return;
    }

    const updatedDetails: MemberBankDetails = {
      bankName: finalBankName,
      accountName: bankAccountName.trim(),
      accountNumberMasked: masked,
      payoutConsent: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    const updatedMember: MemberRecord = { ...bankTarget, bankDetails: updatedDetails };
    onUpdateBankDetails(bankTarget.id, updatedDetails);
    const shouldSend = bankProceedSend && Boolean(onSendMoney) && canRecordFinance;
    setBankTarget(null);
    setBankProceedSend(false);
    if (shouldSend && onSendMoney) {
      onSendMoney(updatedMember);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.dataConsent) return;
    const maxSeq = members.reduce((max, m) => {
      const match = m.memberId.match(/\/(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return num > max ? num : max;
    }, members.length);
    const memberId = generateMemberId(form.lga, maxSeq + 1);
    onAddMember({
      memberId,
      ownerUid: session.role === 'member' ? session.uid : undefined,
      fullName: form.fullName.trim(),
      gender: form.gender,
      ageGroup: form.ageGroup,
      lga: form.lga,
      ward: form.ward,
      community: form.community.trim(),
      occupation: form.occupation.trim(),
      roleTitle: form.roleTitle.trim(),
      membershipDate: new Date().toISOString().slice(0, 10),
      status: session.role === 'member' ? 'Pending' : 'Active',
      phone: form.phone.trim(),
      email: form.email.trim() || undefined,
      ninLast4: maskNin(form.ninRaw),
      photoUrl: form.photoConsent ? form.photoUrl || DZPF_ASSETS.avatarYouth : undefined,
      photoConsent: form.photoConsent,
      dataConsent: form.dataConsent,
    });
    setForm({
      ...form,
      fullName: '',
      community: '',
      occupation: '',
      phone: '',
      email: '',
      ninRaw: '',
      photoUrl: '',
      photoConsent: false,
      dataConsent: false,
    });
    setShowAdd(false);
  };

  const handleExportCsv = () => {
    const csv = buildPrivacySafeMemberCsv(filtered, { includeContact: includeContactCsv });
    downloadTextFile('dzpf-members-privacy-safe.csv', csv);
    onLogAction(
      'CSV_SAFE_EXPORT',
      'members-filtered',
      `Exported ${filtered.length} member records (NIN excluded; phone ${includeContactCsv ? 'included' : 'excluded'}).`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.members}</h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {session.role === 'ward_admin'
              ? `Restricted Scope: ${session.assignedLga} / ${session.assignedWard} Ward only.`
              : session.role === 'lga_admin'
              ? `Restricted Scope: ${session.assignedLga} LGA only.`
              : session.role === 'member'
              ? 'View your membership status, ID card, notices, and privacy settings.'
              : 'Search, verify applications, manage hierarchy, and issue QR-verified ID cards.'}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          {canExport && subTab !== 'portal' && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-sm font-medium rounded-lg hover:bg-[#F4F6F5] transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {copy.actions.exportCsv}
            </button>
          )}
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            {session.role === 'member' ? 'Membership Application' : copy.actions.addMember}
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="no-print flex items-center gap-1 p-1 bg-[#E6ECE9] rounded-lg overflow-x-auto w-fit max-w-full">
        {[
          { id: 'directory', label: `Directory (${members.length})` },
          { id: 'bank_details', label: `Bank Details (${linkedBankCount}/${members.length})` },
          { id: 'id_approvals', label: `ID Approvals (${pendingIdCount})` },
          { id: 'applications', label: `Pending (${pendingCount})` },
          { id: 'hierarchy', label: '12-LGA Hierarchy' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === tab.id
                ? 'bg-[#0B5345] text-white shadow-sm'
                : 'text-[#0F1E1A]/75 hover:text-[#0F1E1A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'bank_details' ? (
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DCE3E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F1E1A] flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#0B5345]" />
                Submitted Members — Bank Details &amp; Send Money
              </h3>
              <p className="text-xs text-[#52635D] mt-0.5">
                Link each member&apos;s consented Nigerian bank account (masked NUBAN only — never PIN, CVV, BVN, or OTP) so authorized finance officers can send payouts directly.
              </p>
            </div>
            <div className="relative min-w-[210px]">
              <Search className="w-4 h-4 text-[#52635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member name or ID..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#DCE3E0] rounded-lg bg-[#F9FBFA] focus:bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F6F5] text-xs text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Member ID</th>
                  <th className="py-3 px-4 font-semibold">Member &amp; Rank</th>
                  <th className="py-3 px-4 font-semibold">LGA / Ward</th>
                  <th className="py-3 px-4 font-semibold">Receiving Bank Details</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#52635D]">
                      No members match your current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((m) => {
                    const isLinked = Boolean(
                      m.bankDetails?.payoutConsent && m.bankDetails?.accountNumberMasked
                    );
                    return (
                      <tr key={m.id} className="hover:bg-[#F9FBFA]">
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#0B5345] whitespace-nowrap">
                          {m.memberId}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F1E1A]">{m.fullName}</div>
                          <div className="text-xs text-[#52635D]">
                            {m.roleTitle || <span className="italic text-[#7A8C86]">Member</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52635D]">
                          <div className="text-[#0F1E1A] font-medium">{m.lga}</div>
                          <div>{m.ward}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {isLinked ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-[#0B5345]">
                                {m.bankDetails?.bankName} ·{' '}
                                <span className="font-mono">{m.bankDetails?.accountNumberMasked}</span>
                              </div>
                              <div className="text-[#52635D] flex flex-wrap items-center gap-1.5">
                                <span>{m.bankDetails?.accountName}</span>
                                {m.bankReviewStatus === 'PendingReview' && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#FCF6DE] text-[#07382F] border border-[#D4AC0D] text-[10px] font-bold">
                                    Needs Review
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#7A8C86] italic">Not linked yet</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditBank && (
                              <button
                                type="button"
                                onClick={() => openBankModal(m, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B5345] bg-[#EAF2EF] rounded-md hover:bg-[#d7e8e1] cursor-pointer"
                              >
                                <Landmark className="w-3.5 h-3.5" />
                                {isLinked ? 'Edit Bank' : 'Link Bank'}
                              </button>
                            )}
                            {onSendMoney && canRecordFinance && m.status === 'Active' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isLinked) {
                                    onSendMoney(m);
                                  } else if (canEditBank) {
                                    openBankModal(m, true);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#07382F] bg-[#FCF6DE] border border-[#D4AC0D]/70 rounded-md hover:bg-[#f7ecc0] cursor-pointer"
                              >
                                <Send className="w-3 h-3 text-[#0B5345]" />
                                {isLinked ? 'Send Money' : 'Link & Send'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'id_approvals' ? (
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DCE3E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F1E1A] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#0B5345]" />
                Member Digital ID Card Approvals ({pendingIdCount} pending)
              </h3>
              <p className="text-xs text-[#52635D] mt-0.5">
                Review uploaded member passport photos, details, and official rank before approving ID cards for Phone Download (PNG) &amp; Print.
              </p>
            </div>
            <div className="relative min-w-[210px]">
              <Search className="w-4 h-4 text-[#52635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member name or ID..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#DCE3E0] rounded-lg bg-[#F9FBFA] focus:bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F6F5] text-xs text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Photo</th>
                  <th className="py-3 px-4 font-semibold">Member &amp; Rank</th>
                  <th className="py-3 px-4 font-semibold">Member ID &amp; Scope</th>
                  <th className="py-3 px-4 font-semibold">ID Card Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {[...filtered]
                  .sort((a, b) => {
                    const order: Record<string, number> = {
                      PendingApproval: 0,
                      Approved: 1,
                      Rejected: 2,
                      NotRequested: 3,
                    };
                    const sa = order[a.idCardStatus || 'NotRequested'] ?? 3;
                    const sb = order[b.idCardStatus || 'NotRequested'] ?? 3;
                    return sa - sb;
                  })
                  .map((m) => {
                    const cardStatus = m.idCardStatus || 'NotRequested';
                    return (
                      <tr key={m.id} className="hover:bg-[#F9FBFA]">
                        <td className="py-3 px-4">
                          {m.photoConsent && m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.fullName}
                              className="w-10 h-11 rounded-md object-cover border border-[#DCE3E0]"
                            />
                          ) : (
                            <span className="inline-flex items-center px-2 py-1 rounded bg-[#F4F6F5] text-[10px] font-medium text-[#7A8C86]">
                              No photo
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F1E1A]">{m.fullName}</div>
                          <div className="text-xs text-[#52635D]">
                            {m.roleTitle || <span className="italic text-[#7A8C86]">Member</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#52635D]">
                          <div className="font-mono font-medium text-[#0B5345]">{m.memberId}</div>
                          <div>
                            {m.lga} · {m.ward}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                              cardStatus === 'Approved'
                                ? 'bg-[#EAF2EF] text-[#0B5345]'
                                : cardStatus === 'PendingApproval'
                                ? 'bg-[#FCF6DE] text-[#856404]'
                                : cardStatus === 'Rejected'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-[#F4F6F5] text-[#52635D]'
                            }`}
                          >
                            {cardStatus === 'PendingApproval' && <Clock className="w-3 h-3" />}
                            {cardStatus === 'Approved' && <CheckCircle2 className="w-3 h-3" />}
                            {cardStatus === 'Rejected' && <XCircle className="w-3 h-3" />}
                            {cardStatus}
                          </span>
                          {m.idCardRequestedAt && (
                            <div className="text-[11px] text-[#52635D] mt-0.5">
                              Requested: {m.idCardRequestedAt}
                            </div>
                          )}
                          {cardStatus === 'Approved' && m.idCardApprovedBy && (
                            <div className="text-[11px] text-[#0B5345] mt-0.5">
                              By {m.idCardApprovedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewIdCard(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B5345] bg-[#EAF2EF] rounded-md hover:bg-[#d7e8e1] cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Preview ID
                            </button>
                            {canManage && onDecideIdCard && cardStatus !== 'Approved' && (
                              <button
                                type="button"
                                onClick={() => onDecideIdCard(m.id, 'Approved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0B5345] rounded-md hover:bg-[#07382F] cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve ID
                              </button>
                            )}
                            {canManage && onDecideIdCard && cardStatus === 'PendingApproval' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIdRejectTarget(m);
                                  setIdRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-md hover:bg-red-100 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Decline
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'hierarchy' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DAURA_LGAS.map((lga) => {
            const count = members.filter((m) => m.lga === lga.name).length;
            return (
              <div key={lga.name} className="bg-white border border-[#DCE3E0] rounded-xl p-4 space-y-2.5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0B5345]" />
                    <h3 className="font-bold text-[#0F1E1A]">{lga.name} LGA</h3>
                  </div>
                  <span className="font-mono text-xs text-[#52635D]">
                    {lga.code} · {count} registered
                  </span>
                </div>
                <div className="text-xs text-[#52635D]">
                  <span className="font-semibold text-[#0F1E1A]">Wards:</span> {lga.wards.join(', ')}
                </div>
                <div className="text-xs text-[#52635D]">
                  <span className="font-semibold text-[#0F1E1A]">Communities:</span>{' '}
                  {lga.communities.join(', ')}
                </div>
              </div>
            );
          })}
        </div>
      ) : subTab === 'portal' && selfMember ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE3E0] pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={selfMember.photoUrl || DZPF_ASSETS.avatarChairman}
                  alt={selfMember.fullName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover border border-[#DCE3E0]"
                />
                <div>
                  <h3 className="text-lg font-bold text-[#0F1E1A]">{selfMember.fullName}</h3>
                  <div className="text-xs text-[#52635D] flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-[#0B5345] font-medium">{selfMember.memberId}</span>
                    <span>·</span>
                    <span>{selfMember.roleTitle}</span>
                    <span>·</span>
                    <span>{selfMember.status}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onViewIdCard(selfMember)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4" />
                {copy.actions.generateId}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-xs text-[#52635D]">Location</div>
                <div className="font-medium text-[#0F1E1A] mt-0.5">
                  {selfMember.lga}, {selfMember.ward}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#52635D]">Community</div>
                <div className="font-medium text-[#0F1E1A] mt-0.5">{selfMember.community || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-[#52635D]">Occupation</div>
                <div className="font-medium text-[#0F1E1A] mt-0.5">{selfMember.occupation || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-[#52635D]">Member Since</div>
                <div className="font-mono tabular-nums text-[#0F1E1A] mt-0.5">
                  {selfMember.membershipDate}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#52635D]">NIN (Masked)</div>
                <div className="font-mono text-[#0F1E1A] mt-0.5">{selfMember.ninLast4}</div>
              </div>
              <div>
                <div className="text-xs text-[#52635D]">Consent Status</div>
                <div className="font-medium text-[#0B5345] mt-0.5">
                  Data: {selfMember.dataConsent ? 'Granted' : 'Pending'} · Photo:{' '}
                  {selfMember.photoConsent ? 'Granted' : 'No'}
                </div>
              </div>
            </div>

            <div className="pt-2">
              <h4 className="text-sm font-bold text-[#0F1E1A] mb-2">
                My Contribution History (Own Records Only)
              </h4>
              <div className="border border-[#DCE3E0] rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F4F6F5] text-[#52635D]">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE3E0]">
                    {finance
                      .filter((f) => f.type === 'Income' && f.lga === selfMember.lga)
                      .slice(0, 3)
                      .map((f) => (
                        <tr key={f.id}>
                          <td className="py-2 px-3 font-mono tabular-nums">{f.date}</td>
                          <td className="py-2 px-3">{f.category}</td>
                          <td className="py-2 px-3">{f.status}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                            {formatNgn(f.amountNgn)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Privacy & NDPA Self-Service */}
          <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#0B5345]">
              <Shield className="w-5 h-5" />
              <h4 className="font-bold text-[#0F1E1A]">Data Rights & Privacy</h4>
            </div>
            <p className="text-xs text-[#52635D] leading-relaxed">
              Under NDPA safeguards, you may request correction, export, consent withdrawal, or deletion of your personal records.
            </p>
            <div className="space-y-3">
              <select
                value={privacyType}
                onChange={(e) => setPrivacyType(e.target.value as PrivacyRequestRecord['requestType'])}
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="Correction">Request Data Correction</option>
                <option value="DataExport">Request Personal Data Export</option>
                <option value="WithdrawConsent">Withdraw Photo / Optional Consent</option>
                <option value="Deletion">Request Account Deletion</option>
              </select>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#52635D]">Request Message</label>
                  <AiRewriteButton
                    value={privacyDetails}
                    context="Member Privacy & Data Request"
                    onChange={setPrivacyDetails}
                  />
                </div>
                <textarea
                  rows={3}
                  value={privacyDetails}
                  onChange={(e) => setPrivacyDetails(e.target.value)}
                  placeholder="Describe the update or deletion request..."
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <button
                onClick={() => {
                  if (!privacyDetails.trim()) return;
                  onSubmitPrivacyRequest({
                    requesterUid: session.uid,
                    memberId: selfMember.memberId,
                    memberName: selfMember.fullName,
                    requestType: privacyType,
                    details: privacyDetails.trim(),
                  });
                  setPrivacyDetails('');
                  setPrivacySubmitted(true);
                  setTimeout(() => setPrivacySubmitted(false), 3500);
                }}
                className="w-full py-2 text-sm font-medium bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F]"
              >
                Submit Privacy Request
              </button>
              {privacySubmitted && (
                <p className="text-xs font-medium text-[#0B5345]">
                  Request logged for Zonal Secretary review.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          {/* Filters */}
          <div className="p-4 border-b border-[#DCE3E0] flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-4 h-4 text-[#52635D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, ID (DZPF/...), ward, or occupation..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-[#F9FBFA] focus:bg-white"
              />
            </div>
            <select
              value={lgaFilter}
              onChange={(e) => {
                setLgaFilter(e.target.value);
                setWardFilter('All');
              }}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="All">All LGAs</option>
              {DAURA_LGAS.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
            {wardOptions.length > 0 && (
              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="All">All Wards</option>
                {wardOptions.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            )}
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="All">All Genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
            <select
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="All">Youth & Adult</option>
              <option value="Youth">Youth</option>
              <option value="Adult">Adult</option>
            </select>
            {subTab === 'directory' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Suspended">Suspended</option>
                <option value="Rejected">Rejected</option>
              </select>
            )}
            {canExport && (
              <label className="inline-flex items-center gap-1.5 text-xs text-[#52635D] cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={includeContactCsv}
                  onChange={(e) => setIncludeContactCsv(e.target.checked)}
                  className="rounded border-[#DCE3E0] accent-[#0B5345]"
                />
                Include phone in CSV
              </label>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4F6F5] text-xs text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Member ID</th>
                  <th className="py-3 px-4 font-semibold">Name & Role</th>
                  <th className="py-3 px-4 font-semibold">LGA / Ward</th>
                  <th className="py-3 px-4 font-semibold">Demographics</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#52635D]">
                      No members visible within your role scope and current filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F9FBFA] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#0B5345] whitespace-nowrap">
                        {m.memberId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F1E1A]">{m.fullName}</div>
                        <div className="text-xs text-[#52635D]">
                          {m.roleTitle ? m.roleTitle : <span className="italic text-[#7A8C86]">—</span>}
                          {m.occupation ? ` · ${m.occupation}` : ''}
                          {m.bankDetails?.accountNumberMasked && m.bankDetails.payoutConsent ? (
                            <span className="ml-2 font-mono text-[11px] text-[#0B5345]">
                              Bank: {m.bankDetails.accountNumberMasked}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#0F1E1A]">{m.lga}</div>
                        <div className="text-xs text-[#52635D]">{m.ward}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52635D] whitespace-nowrap">
                        {m.gender} · {m.ageGroup}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            m.status === 'Active'
                              ? 'text-[#0B5345]'
                              : m.status === 'Pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onViewIdCard(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B5345] bg-[#EAF2EF] rounded-md hover:bg-[#d7e8e1] transition-colors"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            ID Card
                          </button>
                          {canManage && onDecideIdCard && m.idCardStatus === 'PendingApproval' && (
                            <button
                              type="button"
                              onClick={() => onDecideIdCard(m.id, 'Approved')}
                              title="Approve Digital ID Card request"
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-[#07382F] bg-[#FCF6DE] border border-[#D4AC0D]/70 rounded-md hover:bg-[#f7ecc0] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3 text-[#0B5345]" />
                              Approve ID
                            </button>
                          )}
                          {onSendMoney && canPerformAction(session, 'record_finance') && m.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (m.bankDetails?.payoutConsent && m.bankDetails?.accountNumberMasked) {
                                  onSendMoney(m);
                                } else if (canEditBank) {
                                  openBankModal(m, true);
                                }
                              }}
                              title={
                                m.bankDetails?.payoutConsent && m.bankDetails?.accountNumberMasked
                                  ? `Send money to ${m.bankDetails.bankName} ${m.bankDetails.accountNumberMasked}`
                                  : 'Link Nigerian bank details to send money'
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F1E1A] bg-[#FCF6DE] border border-[#D4AC0D]/60 rounded-md hover:bg-[#f7ecc0] transition-colors cursor-pointer"
                            >
                              <Send className="w-3 h-3 text-[#0B5345]" />
                              {m.bankDetails?.payoutConsent && m.bankDetails?.accountNumberMasked
                                ? 'Send Money'
                                : 'Bank / Send'}
                            </button>
                          )}
                          <button
                            onClick={() => setHistoryMember(m)}
                            title="View change history"
                            className="p-1.5 text-[#52635D] hover:text-[#0F1E1A] rounded-md hover:bg-[#F4F6F5]"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {canManage && m.status === 'Pending' && (
                            <>
                              <button
                                onClick={() => onUpdateStatus(m.id, 'Active', 'Application verified and approved')}
                                title="Approve member"
                                className="p-1.5 text-[#0B5345] hover:bg-[#EAF2EF] rounded-md"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => onUpdateStatus(m.id, 'Rejected', 'Application declined after verification')}
                                title="Reject member"
                                className="p-1.5 text-red-700 hover:bg-red-50 rounded-md"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {canManage && m.status === 'Active' && (
                            <button
                              onClick={() => setSuspendTarget(m)}
                              title="Suspend with recorded reason"
                              className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-md"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Apply Member Modal */}
      {showAdd && (
        <div className="no-print fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/45 p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateMember}
            className="my-auto bg-white border border-[#DCE3E0] rounded-xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DCE3E0] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F1E1A]">
                  {session.role === 'member' ? 'Membership Application Form' : 'Register New DZPF Member'}
                </h3>
                <p className="text-xs text-[#52635D]">
                  Auto-ID Preview: <span className="font-mono text-[#0B5345]">{generateMemberId(form.lga, members.length + 1)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#52635D] bg-[#F4F6F5] rounded-lg hover:bg-[#E6ECE9] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                {copy.actions.cancel}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52635D] mb-1">Full Name *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Phone Number *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0800-000-0000"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">LGA (12 Katsina North) *</label>
                <select
                  value={form.lga}
                  onChange={(e) => {
                    const nextLga = e.target.value as LgaName;
                    setForm({
                      ...form,
                      lga: nextLga,
                      ward: LGA_MAP[nextLga].wards[0] || '',
                    });
                  }}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  {DAURA_LGAS.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Ward *</label>
                <select
                  value={form.ward}
                  onChange={(e) => setForm({ ...form, ward: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  {formWards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Community</label>
                <input
                  value={form.community}
                  onChange={(e) => setForm({ ...form, community: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Occupation</label>
                <input
                  value={form.occupation}
                  onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Age Group</label>
                <select
                  value={form.ageGroup}
                  onChange={(e) => setForm({ ...form, ageGroup: e.target.value as 'Youth' | 'Adult' })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Youth">Youth</option>
                  <option value="Adult">Adult</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">
                  NIN / Voter ID (stored masked)
                </label>
                <input
                  value={form.ninRaw}
                  onChange={(e) => setForm({ ...form, ninRaw: e.target.value })}
                  placeholder="Last 4 digits only"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Rank / Title (leave blank if none)</label>
                <input
                  value={form.roleTitle}
                  onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52635D] mb-1">
                  Member Photo Upload (only with consent)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="w-full text-xs text-[#52635D] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-[#EAF2EF] file:text-[#0B5345] file:font-medium"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#DCE3E0] text-xs text-[#0F1E1A]">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  required
                  type="checkbox"
                  checked={form.dataConsent}
                  onChange={(e) => setForm({ ...form, dataConsent: e.target.checked })}
                  className="mt-0.5 accent-[#0B5345]"
                />
                <span>{copy.privacy.consentLabel}</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.photoConsent}
                  onChange={(e) => setForm({ ...form, photoConsent: e.target.checked })}
                  className="mt-0.5 accent-[#0B5345]"
                />
                <span>{copy.privacy.photoConsentLabel}</span>
              </label>
              <p className="text-[11px] text-[#52635D]">{copy.privacy.maskedNote}</p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-sm text-[#52635D] hover:text-[#0F1E1A]"
              >
                {copy.actions.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F]"
              >
                {copy.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend Reason Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F1E1A]">Suspend Member</h3>
            <p className="text-sm text-[#52635D]">
              Record an official reason for suspending <strong>{suspendTarget.fullName}</strong> ({suspendTarget.memberId}).
            </p>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#52635D]">Official Reason</label>
                <AiRewriteButton
                  value={suspendReason}
                  context="Official Member Suspension Notice"
                  onChange={setSuspendReason}
                />
              </div>
              <textarea
                rows={3}
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Reason for suspension..."
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setSuspendTarget(null);
                  setSuspendReason('');
                }}
                className="px-4 py-2 text-sm text-[#52635D]"
              >
                {copy.actions.cancel}
              </button>
              <button
                onClick={() => {
                  if (!suspendReason.trim()) return;
                  onUpdateStatus(suspendTarget.id, 'Suspended', suspendReason.trim());
                  setSuspendTarget(null);
                  setSuspendReason('');
                }}
                className="px-4 py-2 text-sm font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800"
              >
                Confirm Suspension
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change History Modal */}
      {historyMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-[#0F1E1A]">Member Change History</h3>
              <p className="text-xs text-[#52635D]">
                {historyMember.fullName} · {historyMember.memberId}
              </p>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {historyMember.history.length === 0 ? (
                <p className="text-xs text-[#52635D]">No change history recorded yet.</p>
              ) : (
                historyMember.history.map((h, i) => (
                  <div key={i} className="border border-[#DCE3E0] rounded-lg p-3 text-xs">
                    <div className="font-medium text-[#0F1E1A]">{h.note}</div>
                    <div className="text-[#52635D] mt-0.5">
                      {h.date} · {h.actor}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setHistoryMember(null)}
                className="px-4 py-2 text-sm font-medium bg-[#0B5345] text-white rounded-lg"
              >
                {copy.actions.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Bank Details Linking Modal */}
      {bankTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/45 p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveMemberBank}
            className="my-auto bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F1E1A] flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-[#0B5345]" />
                  Link Member Bank Details
                </h3>
                <p className="text-xs text-[#52635D] mt-0.5">
                  {bankTarget.fullName} ({bankTarget.memberId}) · Masked NUBAN only
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBankTarget(null);
                  setBankProceedSend(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#52635D] bg-[#F4F6F5] rounded-lg hover:bg-[#E6ECE9] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                {copy.actions.cancel}
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#52635D] mb-1">Nigerian Bank *</label>
                <select
                  required
                  value={bankSelect}
                  onChange={(e) => setBankSelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="">— Select Nigerian bank —</option>
                  {NIGERIAN_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
              </div>
              {bankSelect === 'Other Nigerian Bank' && (
                <div>
                  <label className="block font-medium text-[#52635D] mb-1">Custom Bank Name *</label>
                  <input
                    required
                    value={customBankName}
                    onChange={(e) => setCustomBankName(e.target.value)}
                    placeholder="Enter bank name"
                    className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium text-[#52635D] mb-1">Account Name *</label>
                <input
                  required
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#52635D] mb-1">
                  Account Number (10-digit NUBAN — stored masked) *
                </label>
                <input
                  required={!bankTarget.bankDetails?.accountNumberMasked}
                  inputMode="numeric"
                  maxLength={10}
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder={
                    bankTarget.bankDetails?.accountNumberMasked
                      ? `Leave blank to keep ${bankTarget.bankDetails.accountNumberMasked}`
                      : 'Enter 10 digits'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg font-mono"
                />
              </div>
              <label className="flex items-start gap-2 text-[#0F1E1A] cursor-pointer pt-1">
                <input
                  required
                  type="checkbox"
                  checked={bankConsent}
                  onChange={(e) => setBankConsent(e.target.checked)}
                  className="mt-0.5 accent-[#0B5345]"
                />
                <span>
                  Member consented to saving this masked receiving bank account for DZPF payouts (no PIN, CVV, OTP, BVN, or password recorded).
                </span>
              </label>
            </div>

            {bankModalError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {bankModalError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setBankTarget(null);
                  setBankProceedSend(false);
                }}
                className="px-4 py-2 text-xs text-[#52635D] cursor-pointer"
              >
                {copy.actions.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F] cursor-pointer"
              >
                {bankProceedSend ? 'Save Bank & Send Money →' : 'Save Bank Details'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ID Card Decline Modal */}
      {idRejectTarget && onDecideIdCard && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F1E1A]">Decline Digital ID Request</h3>
            <p className="text-sm text-[#52635D]">
              Let <strong>{idRejectTarget.fullName}</strong> ({idRejectTarget.memberId}) know why the ID card request could not be approved (e.g., unclear photo).
            </p>
            <textarea
              rows={3}
              value={idRejectReason}
              onChange={(e) => setIdRejectReason(e.target.value)}
              placeholder="e.g., Please upload a clearer passport photograph facing the camera."
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIdRejectTarget(null);
                  setIdRejectReason('');
                }}
                className="px-4 py-2 text-sm text-[#52635D] cursor-pointer"
              >
                {copy.actions.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDecideIdCard(
                    idRejectTarget.id,
                    'Rejected',
                    idRejectReason.trim() || 'Photo or profile verification required. Please re-submit.'
                  );
                  setIdRejectTarget(null);
                  setIdRejectReason('');
                }}
                className="px-4 py-2 text-sm font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 cursor-pointer"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
