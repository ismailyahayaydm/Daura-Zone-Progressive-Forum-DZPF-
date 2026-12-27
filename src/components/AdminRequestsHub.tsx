import { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  XCircle,
  UserPlus,
  CreditCard,
  Landmark,
  Wallet,
  Shield,
  Lock,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  ComplaintRecord,
  FinanceApprovalRequest,
  FinanceRecord,
  Language,
  MemberRecord,
  PrivacyRequestRecord,
  RoleSession,
} from '../lib/types.ts';
import { canPerformAction, formatNgn } from '../lib/dzpfUtils.ts';

type HubTab = 'all' | 'join' | 'id_cards' | 'bank' | 'payments' | 'privacy' | 'complaints';

interface AdminRequestsHubProps {
  members: MemberRecord[];
  finance: FinanceRecord[];
  approvals: FinanceApprovalRequest[];
  privacyRequests: PrivacyRequestRecord[];
  complaints: ComplaintRecord[];
  session: RoleSession;
  language: Language;
  cloudConnected: boolean;
  onApproveJoin: (memberDocId: string) => void;
  onRejectJoin: (memberDocId: string) => void;
  onDecideIdCard: (memberDocId: string, decision: 'Approved' | 'Rejected', reason?: string) => void;
  onViewIdCard: (member: MemberRecord) => void;
  onVerifyBank: (memberDocId: string) => void;
  onSendPayout: (member: MemberRecord) => void;
  onConfirmPayment: (txId: string) => void;
  onOpenFinance: () => void;
  onUpdatePrivacyStatus: (id: string, status: PrivacyRequestRecord['status']) => void;
  onUpdateComplaintStatus: (id: string, status: ComplaintRecord['status']) => void;
}

export function AdminRequestsHub({
  members,
  finance,
  approvals,
  privacyRequests,
  complaints,
  session,
  language,
  cloudConnected,
  onApproveJoin,
  onRejectJoin,
  onDecideIdCard,
  onViewIdCard,
  onVerifyBank,
  onSendPayout,
  onConfirmPayment,
  onOpenFinance,
  onUpdatePrivacyStatus,
  onUpdateComplaintStatus,
}: AdminRequestsHubProps) {
  const [tab, setTab] = useState<HubTab>('all');
  const [showAllBank, setShowAllBank] = useState(false);

  const canManageMembers = canPerformAction(session, 'manage_members');
  const canViewFinance = canPerformAction(session, 'view_finance');
  const canRecordFinance = canPerformAction(session, 'record_finance');
  const canViewComplaints = canPerformAction(session, 'view_all_complaints');
  const canManagePrivacy = session.role === 'super_admin' || session.role === 'secretary';

  const joinPending = useMemo(
    () => members.filter((m) => m.status === 'Pending'),
    [members]
  );

  const idPending = useMemo(
    () => members.filter((m) => m.idCardStatus === 'PendingApproval'),
    [members]
  );

  const bankPending = useMemo(
    () =>
      members.filter(
        (m) =>
          m.bankReviewStatus === 'PendingReview' ||
          (showAllBank && m.bankDetails?.accountNumberMasked)
      ),
    [members, showAllBank]
  );

  const bankPendingOnlyCount = useMemo(
    () => members.filter((m) => m.bankReviewStatus === 'PendingReview').length,
    [members]
  );

  const linkedBankTotal = useMemo(
    () => members.filter((m) => m.bankDetails?.accountNumberMasked).length,
    [members]
  );

  const paymentApprovalsPending = useMemo(
    () => (canViewFinance ? approvals.filter((a) => a.status === 'Pending') : []),
    [approvals, canViewFinance]
  );

  const paymentsFlagged = useMemo(
    () =>
      canViewFinance
        ? finance.filter((f) => f.status === 'PendingProvider' || f.status === 'Disputed')
        : [],
    [finance, canViewFinance]
  );

  const privacyOpen = useMemo(
    () => privacyRequests.filter((r) => r.status === 'Open' || r.status === 'InReview'),
    [privacyRequests]
  );

  const complaintsOpen = useMemo(
    () =>
      canViewComplaints
        ? complaints.filter((c) => c.status === 'Received' || c.status === 'UnderReview')
        : [],
    [complaints, canViewComplaints]
  );

  const totalPending =
    joinPending.length +
    idPending.length +
    bankPendingOnlyCount +
    paymentApprovalsPending.length +
    paymentsFlagged.length +
    privacyOpen.length +
    complaintsOpen.length;

  const tabs: { id: HubTab; label: string; count: number; show: boolean }[] = [
    { id: 'all', label: language === 'ha' ? 'Duka Masu Jira' : 'All Pending', count: totalPending, show: true },
    { id: 'join', label: language === 'ha' ? 'Neman Shiga' : 'Join Requests', count: joinPending.length, show: true },
    { id: 'id_cards', label: language === 'ha' ? 'Katin ID' : 'ID Approvals', count: idPending.length, show: true },
    { id: 'bank', label: language === 'ha' ? 'Banki' : 'Bank Details', count: bankPendingOnlyCount, show: true },
    {
      id: 'payments',
      label: language === 'ha' ? 'Biya & Tallafi' : 'Payments',
      count: paymentApprovalsPending.length + paymentsFlagged.length,
      show: canViewFinance,
    },
    { id: 'privacy', label: language === 'ha' ? 'Sirrin Bayani' : 'Privacy', count: privacyOpen.length, show: true },
    {
      id: 'complaints',
      label: language === 'ha' ? 'Ƙorafe-ƙorafe' : 'Complaints',
      count: complaintsOpen.length,
      show: canViewComplaints,
    },
  ];

  const showJoin = tab === 'all' || tab === 'join';
  const showIds = tab === 'all' || tab === 'id_cards';
  const showBank = tab === 'all' || tab === 'bank';
  const showPayments = canViewFinance && (tab === 'all' || tab === 'payments');
  const showPrivacy = tab === 'all' || tab === 'privacy';
  const showComplaints = canViewComplaints && (tab === 'all' || tab === 'complaints');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A] flex items-center gap-2.5">
            <BellRing className="w-6 h-6 text-[#0B5345]" />
            {language === 'ha' ? 'Cibiyar Buƙatu da Sanarwa' : 'Member Requests & Alerts Inbox'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {language === 'ha'
              ? 'Dukkan buƙatun membobi (neman shiga, katin ID, banki, biya, sirri, da ƙorafe-ƙorafe) a wuri ɗaya.'
              : 'Live cloud inbox for every member request: join applications, ID card approvals, bank updates, payments, privacy requests, and confidential reports.'}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold shrink-0 w-fit ${
            cloudConnected
              ? 'bg-[#EAF2EF] border-[#0B5345]/25 text-[#0B5345]'
              : 'bg-amber-50 border-amber-300 text-amber-800'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${cloudConnected ? '' : 'animate-spin'}`} />
          {cloudConnected ? 'Live Cloud Sync Active' : 'Connecting to Cloud...'}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Join Requests', count: joinPending.length, target: 'join' as HubTab, accent: joinPending.length > 0 },
          { label: 'ID Card Requests', count: idPending.length, target: 'id_cards' as HubTab, accent: idPending.length > 0 },
          { label: 'Bank Reviews', count: bankPendingOnlyCount, target: 'bank' as HubTab, accent: bankPendingOnlyCount > 0 },
          {
            label: 'Payments / Payouts',
            count: paymentApprovalsPending.length + paymentsFlagged.length,
            target: 'payments' as HubTab,
            accent: paymentApprovalsPending.length + paymentsFlagged.length > 0,
            hidden: !canViewFinance,
          },
          {
            label: 'Privacy & Reports',
            count: privacyOpen.length + complaintsOpen.length,
            target: (privacyOpen.length > 0 ? 'privacy' : 'complaints') as HubTab,
            accent: privacyOpen.length + complaintsOpen.length > 0,
          },
        ]
          .filter((c) => !c.hidden)
          .map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => setTab(card.target)}
              className={`text-left rounded-xl p-4 border transition-colors cursor-pointer ${
                card.accent
                  ? 'bg-[#FCF6DE] border-[#D4AC0D]'
                  : 'bg-white border-[#DCE3E0] hover:border-[#0B5345]/40'
              }`}
            >
              <div className="text-[11px] font-medium text-[#52635D]">{card.label}</div>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  card.accent ? 'text-[#07382F]' : 'text-[#0B5345]'
                }`}
              >
                {card.count}
              </div>
            </button>
          ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#E6ECE9] rounded-lg overflow-x-auto w-fit max-w-full">
        {tabs
          .filter((t) => t.show)
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#0B5345] text-white shadow-sm'
                  : 'text-[#0F1E1A]/80 hover:text-[#0F1E1A]'
              }`}
            >
              {item.label} ({item.count})
            </button>
          ))}
      </div>

      {totalPending === 0 && tab === 'all' && !showAllBank && (
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-8 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-[#0B5345] mx-auto" />
          <h3 className="text-base font-bold text-[#0F1E1A]">All Caught Up</h3>
          <p className="text-xs text-[#52635D] max-w-md mx-auto">
            There are currently no pending join applications, ID card approvals, bank detail updates, payments awaiting confirmation, or open member reports. New requests submitted on any phone will appear here automatically in real time.
          </p>
        </div>
      )}

      {/* 1. Join Requests */}
      {showJoin && (tab === 'join' || joinPending.length > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              New Member Join Requests ({joinPending.length})
            </h3>
          </div>
          {joinPending.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">No pending membership applications right now.</div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {joinPending.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    {m.photoUrl ? (
                      <img
                        src={m.photoUrl}
                        alt={m.fullName}
                        className="w-12 h-12 rounded-lg object-cover border border-[#DCE3E0] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#EAF2EF] border border-[#0B5345]/20 flex items-center justify-center text-[#0B5345] font-bold text-sm shrink-0">
                        {m.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 text-xs space-y-0.5">
                      <div className="text-sm font-bold text-[#0F1E1A] flex flex-wrap items-center gap-2">
                        <span>{m.fullName}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] px-2 py-0.5 rounded">
                          {m.memberId}
                        </span>
                      </div>
                      <div className="text-[#52635D]">
                        {m.lga} LGA · {m.ward} Ward{m.community ? ` · ${m.community}` : ''}
                      </div>
                      <div className="text-[#52635D]">
                        Tel: <span className="font-mono text-[#0F1E1A]">{m.phone}</span>
                        {m.email ? ` · ${m.email}` : ''}
                        {m.roleTitle ? ` · Rank: ${m.roleTitle}` : ''}
                      </div>
                      <div className="text-[11px] text-[#52635D]">
                        Applied: {m.membershipDate || 'Recently'} · {m.gender} · {m.ageGroup}
                        {m.occupation ? ` · ${m.occupation}` : ''}
                      </div>
                    </div>
                  </div>
                  {canManageMembers && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApproveJoin(m.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Member
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectJoin(m.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-700 bg-red-50 text-xs font-semibold rounded-lg hover:bg-red-100 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. ID Card Approvals */}
      {showIds && (tab === 'id_cards' || idPending.length > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              Digital ID Card Requests ({idPending.length})
            </h3>
          </div>
          {idPending.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">No pending ID card requests right now.</div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {idPending.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    {m.photoUrl ? (
                      <img
                        src={m.photoUrl}
                        alt={m.fullName}
                        className="w-12 h-14 rounded-lg object-cover border border-[#0B5345]/30 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-14 rounded-lg bg-[#FCF6DE] border border-[#D4AC0D] flex items-center justify-center text-[#07382F] text-[10px] font-bold text-center px-1 shrink-0">
                        No Photo
                      </div>
                    )}
                    <div className="min-w-0 text-xs space-y-0.5">
                      <div className="text-sm font-bold text-[#0F1E1A]">{m.fullName}</div>
                      <div className="font-mono text-[#0B5345] font-semibold">
                        {m.memberId} {m.roleTitle ? `· ${m.roleTitle}` : ''}
                      </div>
                      <div className="text-[#52635D]">
                        {m.lga} / {m.ward} · Requested: {m.idCardRequestedAt || m.membershipDate || 'Recently'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewIdCard(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
                    >
                      Preview Card
                    </button>
                    {canManageMembers && (
                      <>
                        <button
                          type="button"
                          onClick={() => onDecideIdCard(m.id, 'Approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve ID
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideIdCard(m.id, 'Rejected', 'Please upload a clearer passport photo and resubmit.')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-200 text-red-700 bg-red-50 text-xs font-semibold rounded-lg hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Member Bank Details Reviews */}
      {showBank && (tab === 'bank' || bankPendingOnlyCount > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <Landmark className="w-4 h-4" />
              Member Bank Details &amp; Payout Accounts ({bankPendingOnlyCount} pending · {linkedBankTotal} total)
            </h3>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F1E1A] cursor-pointer">
              <input
                type="checkbox"
                checked={showAllBank}
                onChange={(e) => setShowAllBank(e.target.checked)}
                className="accent-[#0B5345]"
              />
              Show all linked accounts
            </label>
          </div>
          {bankPending.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">
              No bank detail submissions awaiting review.
              {linkedBankTotal > 0 && ' Tick "Show all linked accounts" above to inspect verified member accounts.'}
            </div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {bankPending.map((m) => (
                <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5 min-w-0">
                    <div className="text-sm font-bold text-[#0F1E1A] flex flex-wrap items-center gap-2">
                      <span>{m.fullName}</span>
                      <span className="font-mono text-[11px] text-[#0B5345]">{m.memberId}</span>
                      {m.bankReviewStatus === 'PendingReview' && (
                        <span className="px-2 py-0.5 rounded bg-[#FCF6DE] text-[#07382F] border border-[#D4AC0D] text-[10px] font-bold">
                          Pending Review
                        </span>
                      )}
                    </div>
                    <div className="text-[#0F1E1A]">
                      <strong>{m.bankDetails?.bankName || 'Submitted (open profile to view)'}</strong>
                      {m.bankDetails?.accountNumberMasked && (
                        <>
                          {' '}· <span className="font-mono">{m.bankDetails.accountNumberMasked}</span>
                        </>
                      )}
                      {m.bankDetails?.accountName && ` · ${m.bankDetails.accountName}`}
                    </div>
                    <div className="text-[#52635D]">
                      {m.lga} / {m.ward} · Updated: {m.bankUpdatedAt || m.bankDetails?.updatedAt || 'Recently'}
                      {m.bankDetails?.payoutConsent ? ' · Payout Consent Granted' : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManageMembers && m.bankReviewStatus === 'PendingReview' && (
                      <button
                        type="button"
                        onClick={() => onVerifyBank(m.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Verified
                      </button>
                    )}
                    {canViewFinance && m.bankDetails?.accountNumberMasked && (
                      <button
                        type="button"
                        onClick={() => onSendPayout(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#0B5345] text-[#0B5345] bg-[#EAF2EF] text-xs font-semibold rounded-lg hover:bg-[#d7e8e1] cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Send Payout
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Payments & Dual-Approval Requests */}
      {showPayments && (tab === 'payments' || paymentApprovalsPending.length > 0 || paymentsFlagged.length > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8] flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <Wallet className="w-4 h-4" />
              Payment &amp; Payout Requests ({paymentApprovalsPending.length + paymentsFlagged.length})
            </h3>
            <button
              type="button"
              onClick={onOpenFinance}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5345] hover:underline cursor-pointer"
            >
              Open Finance <ExternalLink className="w-3 h-3" />
            </button>
          </div>
          {paymentApprovalsPending.length === 0 && paymentsFlagged.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">No pending payout approvals or flagged payments.</div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {paymentApprovalsPending.map((req) => (
                <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-sm text-[#0F1E1A]">
                      {req.requestType === 'MemberPayout'
                        ? 'Member Payout Request'
                        : req.requestType === 'BankDetailUpdate'
                        ? 'Forum Bank Update'
                        : 'Large Expense Approval'}
                      {req.amountNgn ? ` · ${formatNgn(req.amountNgn)}` : ''}
                    </div>
                    <div className="text-[#0F1E1A]">{req.summary}</div>
                    <div className="text-[#52635D]">
                      Proposed by {req.proposedByName}
                      {req.recipientMemberName ? ` · Recipient: ${req.recipientMemberName}` : ''}
                      {req.recipientBankMasked ? ` (${req.recipientBankMasked})` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenFinance}
                    className="px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] shrink-0 cursor-pointer"
                  >
                    Review in Finance
                  </button>
                </div>
              ))}
              {paymentsFlagged.map((tx) => (
                <div key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-sm text-[#0F1E1A]">
                      {tx.type}: {formatNgn(tx.amountNgn)} · <span className="font-mono text-[#0B5345]">{tx.receiptNo}</span>
                    </div>
                    <div className="text-[#0F1E1A]">{tx.payerOrPayee} — {tx.purpose}</div>
                    <div className="text-[#52635D]">
                      {tx.date} · {tx.lga} · Status: <strong>{tx.status}</strong>
                    </div>
                  </div>
                  {canRecordFinance && (
                    <button
                      type="button"
                      onClick={() => onConfirmPayment(tx.id)}
                      className="px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] shrink-0 cursor-pointer"
                    >
                      Mark Confirmed
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. Privacy Requests */}
      {showPrivacy && (tab === 'privacy' || privacyOpen.length > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8]">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <Shield className="w-4 h-4" />
              Data Correction / Privacy Requests ({privacyOpen.length})
            </h3>
          </div>
          {privacyOpen.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">No open privacy or data correction requests.</div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {privacyOpen.map((req) => (
                <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-sm text-[#0F1E1A]">
                      {req.requestType} — {req.memberName} ({req.memberId})
                    </div>
                    <div className="text-[#0F1E1A]">{req.details}</div>
                    <div className="text-[#52635D]">
                      Submitted: {req.createdAt || 'Recently'} · Status: <strong>{req.status}</strong>
                    </div>
                  </div>
                  {canManagePrivacy && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdatePrivacyStatus(req.id, 'Completed')}
                        className="px-3 py-1.5 bg-[#0B5345] text-white font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                      >
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePrivacyStatus(req.id, 'Declined')}
                        className="px-3 py-1.5 border border-[#DCE3E0] text-[#52635D] font-semibold rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. Confidential Complaints (Super Admin Only) */}
      {showComplaints && (tab === 'complaints' || complaintsOpen.length > 0) && (
        <section className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3E0] bg-[#F6FAF8]">
            <h3 className="text-sm font-bold text-[#0B5345] flex items-center gap-2">
              <Lock className="w-4 h-4" />
              Confidential Member Reports — Super Admin Only ({complaintsOpen.length})
            </h3>
          </div>
          {complaintsOpen.length === 0 ? (
            <div className="p-5 text-xs text-[#52635D]">No open confidential reports.</div>
          ) : (
            <div className="divide-y divide-[#DCE3E0]">
              {complaintsOpen.map((c) => (
                <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-sm text-[#0F1E1A] flex flex-wrap items-center gap-2">
                      <span>{c.subject}</span>
                      <span className="font-mono text-[11px] text-[#0B5345]">{c.caseRef}</span>
                    </div>
                    <div className="text-[#0F1E1A]">{c.description}</div>
                    <div className="text-[#52635D]">
                      {c.category} · {c.lga} · {c.createdAt || 'Recently'} · Status: <strong>{c.status}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {c.status === 'Received' && (
                      <button
                        type="button"
                        onClick={() => onUpdateComplaintStatus(c.id, 'UnderReview')}
                        className="px-3 py-1.5 border border-[#0B5345] text-[#0B5345] bg-[#EAF2EF] font-semibold rounded-lg hover:bg-[#d7e8e1] cursor-pointer"
                      >
                        Start Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdateComplaintStatus(c.id, 'Resolved')}
                      className="px-3 py-1.5 bg-[#0B5345] text-white font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
