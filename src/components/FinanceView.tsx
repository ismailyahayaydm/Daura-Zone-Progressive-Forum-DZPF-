import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Plus,
  Receipt,
  ShieldCheck,
  Lock,
  CheckCircle2,
  XCircle,
  X,
  Send,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type {
  BankAccountMasked,
  FinanceApprovalRequest,
  FinanceRecord,
  Language,
  LgaName,
  MemberRecord,
  RoleSession,
} from '../lib/types.ts';
import {
  DAURA_LGAS,
  canPerformAction,
  formatNgn,
  generateDocRef,
  validateDualApproval,
} from '../lib/dzpfUtils.ts';
import { t } from '../lib/i18n.ts';
import { DZPF_ASSETS } from '../data/dzpfSeed.ts';

interface FinanceViewProps {
  records: FinanceRecord[];
  members: MemberRecord[];
  bankAccount: BankAccountMasked;
  approvals: FinanceApprovalRequest[];
  session: RoleSession;
  language: Language;
  onAddRecord: (tx: Omit<FinanceRecord, 'id'>) => void;
  onUpdateTxStatus: (txId: string, status: FinanceRecord['status']) => void;
  onProposeBankUpdate: (
    summary: string,
    requestType: FinanceApprovalRequest['requestType'],
    amountNgn?: number,
    payoutMeta?: {
      recipientMemberId: string;
      recipientMemberName: string;
      recipientBankMasked: string;
    }
  ) => void;
  onDecideApproval: (reqId: string, decision: 'Approved' | 'Rejected', twoFactorConfirmed: boolean) => { allowed: boolean; reason?: string };
  openAddOnMount?: boolean;
  onConsumeOpenAdd?: () => void;
  initialPayoutMemberId?: string;
  onConsumeInitialPayoutMember?: () => void;
  onOpenMemberBankDetails?: () => void;
}

export function FinanceView({
  records,
  members,
  bankAccount,
  approvals,
  session,
  language,
  onAddRecord,
  onUpdateTxStatus,
  onProposeBankUpdate,
  onDecideApproval,
  openAddOnMount,
  onConsumeOpenAdd,
  initialPayoutMemberId,
  onConsumeInitialPayoutMember,
  onOpenMemberBankDetails,
}: FinanceViewProps) {
  const copy = t(language);
  const canView = canPerformAction(session, 'view_finance');
  const canRecord = canPerformAction(session, 'record_finance');
  const [lgaFilter, setLgaFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAdd, setShowAdd] = useState(Boolean(openAddOnMount));
  const [receiptTx, setReceiptTx] = useState<FinanceRecord | null>(null);
  const [proposalText, setProposalText] = useState('');
  const [proposalType, setProposalType] = useState<FinanceApprovalRequest['requestType']>('BankDetailUpdate');
  const [approvalFeedback, setApprovalFeedback] = useState('');
  const [twoFactorCheck, setTwoFactorCheck] = useState<Record<string, boolean>>({});
  const [payoutMemberId, setPayoutMemberId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutPurpose, setPayoutPurpose] = useState('');
  const [payout2FA, setPayout2FA] = useState(false);

  const payoutEligibleMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === 'Active' &&
          m.bankDetails?.payoutConsent &&
          m.bankDetails?.accountNumberMasked
      ),
    [members]
  );

  useEffect(() => {
    if (initialPayoutMemberId && onConsumeInitialPayoutMember) {
      setPayoutMemberId(initialPayoutMemberId);
      onConsumeInitialPayoutMember();
    }
  }, [initialPayoutMemberId, onConsumeInitialPayoutMember]);

  if (openAddOnMount && onConsumeOpenAdd) {
    setTimeout(() => {
      setShowAdd(true);
      onConsumeOpenAdd();
    }, 0);
  }

  const [form, setForm] = useState({
    type: 'Income' as 'Income' | 'Expense',
    category: 'Monthly Dues',
    amountNgn: '',
    lga: 'Daura' as LgaName | 'Zonal HQ',
    payerOrPayee: '',
    purpose: '',
    paymentMethod: 'Bank Transfer' as FinanceRecord['paymentMethod'],
    providerReference: '',
    status: 'Confirmed' as FinanceRecord['status'],
    date: new Date().toISOString().slice(0, 10),
  });

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (lgaFilter !== 'All' && r.lga !== lgaFilter) return false;
      if (typeFilter !== 'All' && r.type !== typeFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      return true;
    });
  }, [records, lgaFilter, typeFilter, statusFilter]);

  const confirmedIncome = records
    .filter((r) => r.type === 'Income' && r.status === 'Confirmed')
    .reduce((acc, r) => acc + r.amountNgn, 0);
  const confirmedExpenses = records
    .filter((r) => r.type === 'Expense' && r.status === 'Confirmed')
    .reduce((acc, r) => acc + r.amountNgn, 0);
  const netBalance = confirmedIncome - confirmedExpenses;
  const disputedCount = records.filter(
    (r) => r.status === 'Disputed' || r.status === 'PendingProvider'
  ).length;

  const chartData = [
    { name: 'Confirmed Income', amount: confirmedIncome },
    { name: 'Confirmed Expenses', amount: confirmedExpenses },
    { name: 'Net Balance', amount: Math.max(0, netBalance) },
  ];

  if (!canView) {
    return (
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-10 text-center max-w-xl mx-auto mt-6">
        <div className="w-12 h-12 mx-auto rounded-full bg-[#EAF2EF] text-[#0B5345] flex items-center justify-center mb-4">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-[#0F1E1A]">Restricted Financial Area</h3>
        <p className="text-sm text-[#52635D] mt-2">
          Your current role does not have permission to view DZPF organization balances or ledger transactions. Members may view their own contribution history inside the Member Portal.
        </p>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amountNgn);
    if (!Number.isFinite(amount) || amount <= 0) return;
    onAddRecord({
      receiptNo: generateDocRef('FIN', records.length + 1),
      type: form.type,
      category: form.category,
      amountNgn: amount,
      lga: form.lga,
      payerOrPayee: form.payerOrPayee.trim(),
      purpose: form.purpose.trim(),
      paymentMethod: form.paymentMethod,
      providerReference: form.providerReference.trim() || `REF-${Date.now().toString().slice(-5)}`,
      status: form.paymentMethod === 'Payment Provider' ? 'PendingProvider' : form.status,
      approvedBy: session.displayName,
      date: form.date,
    });
    setForm({ ...form, amountNgn: '', payerOrPayee: '', purpose: '', providerReference: '' });
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.finance}</h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Track registration fees, dues, grants, expenses, receipts, and dual-approved bank changes.
          </p>
        </div>
        <div className="no-print flex items-center gap-2 shrink-0">
          {canRecord && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {copy.actions.recordPayment}
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#DCE3E0] bg-white text-[#0F1E1A] text-sm font-medium rounded-lg hover:bg-[#F4F6F5] whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            {copy.actions.printPdf}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
          <div className="text-xs text-[#52635D]">Confirmed Income</div>
          <div className="text-2xl font-bold text-[#0B5345] font-mono tabular-nums mt-1">
            {formatNgn(confirmedIncome)}
          </div>
        </div>
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
          <div className="text-xs text-[#52635D]">Confirmed Expenses</div>
          <div className="text-2xl font-bold text-[#0F1E1A] font-mono tabular-nums mt-1">
            {formatNgn(confirmedExpenses)}
          </div>
        </div>
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
          <div className="text-xs text-[#52635D]">Available Net Balance</div>
          <div className="text-2xl font-bold text-[#0B5345] font-mono tabular-nums mt-1">
            {formatNgn(netBalance)}
          </div>
        </div>
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
          <div className="text-xs text-[#52635D]">Pending / Disputed Review</div>
          <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            {disputedCount}
          </div>
        </div>
      </div>

      {/* Budget Summary & Private Bank Dual-Approval Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0F1E1A] mb-4">Confirmed Cashflow Overview (₦)</h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE9" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52635D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635D' }} tickFormatter={(v) => `₦${(v / 1000000).toFixed(1)}M`} />
                <Tooltip formatter={(val) => formatNgn(Number(val))} />
                <Bar dataKey="amount" fill="#0B5345" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Masked Bank & Payment Provider Notice */}
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-[#0B5345]">
              <ShieldCheck className="w-5 h-5" />
              <h3 className="text-sm font-bold text-[#0F1E1A]">Private Treasury Account</h3>
            </div>
            <div className="text-xs space-y-1.5 text-[#52635D]">
              <div>
                <span className="font-medium text-[#0F1E1A]">Account:</span> {bankAccount.accountName}
              </div>
              <div>
                <span className="font-medium text-[#0F1E1A]">Bank:</span> {bankAccount.bankName}
              </div>
              <div>
                <span className="font-medium text-[#0F1E1A]">Number (masked):</span>{' '}
                <span className="font-mono text-[#0F1E1A]">{bankAccount.accountNumberMasked}</span>
              </div>
              <div>
                <span className="font-medium text-[#0F1E1A]">Payment Provider:</span>{' '}
                <span className="text-amber-700 font-medium">{bankAccount.providerStatus}</span>
              </div>
              <div className="pt-1 text-[11px]">
                Last dual approval: {bankAccount.lastApprovers} ({bankAccount.lastUpdated})
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#52635D] border-t border-[#DCE3E0] pt-3">
            PINs, passwords, OTPs, CVVs, and card numbers are never stored. Payments complete only after provider confirmation.
          </p>
        </div>
      </div>

      {/* Send Money / Member Payout Request Panel */}
      {canRecord && (
        <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F1E1A] flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0B5345]" />
                Send Money to Member (Payout Request)
              </h3>
              <p className="text-xs text-[#52635D] mt-0.5">
                Only active members with saved, consented bank details appear below. Payouts require dual approval (2 distinct officers) + 2FA confirmation before payment provider dispatch.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenMemberBankDetails && (
                <button
                  type="button"
                  onClick={onOpenMemberBankDetails}
                  className="px-2.5 py-1 text-[11px] font-semibold text-[#0B5345] bg-[#EAF2EF] rounded-md hover:bg-[#d7e8e1] cursor-pointer"
                >
                  Link Member Bank Details →
                </button>
              )}
              <span className="text-[11px] font-medium text-amber-800">
                Provider: Unselected (Awaiting Org Decision)
              </span>
            </div>
          </div>

          {payoutEligibleMembers.length === 0 ? (
            <div className="text-xs text-[#52635D] bg-[#F9FBFA] border border-[#DCE3E0] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                No members have added consented receiving bank details yet. Members can add theirs in the Member Portal (&ldquo;My Bank Details&rdquo;), or an authorized officer can link a member&apos;s bank account under Members → Bank Details.
              </span>
              {onOpenMemberBankDetails && (
                <button
                  type="button"
                  onClick={onOpenMemberBankDetails}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Link Member Bank Details →
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Linked Member Bank Accounts Table */}
              <div className="border border-[#DCE3E0] rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F4F6F5] text-[#52635D] border-b border-[#DCE3E0]">
                    <tr>
                      <th className="py-2 px-3">Member</th>
                      <th className="py-2 px-3">Nigerian Bank</th>
                      <th className="py-2 px-3">Account Name</th>
                      <th className="py-2 px-3">Masked Account</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE3E0]">
                    {payoutEligibleMembers.map((m) => (
                      <tr
                        key={m.id}
                        className={payoutMemberId === m.id ? 'bg-[#EAF2EF]/70' : 'bg-white'}
                      >
                        <td className="py-2 px-3">
                          <div className="font-semibold text-[#0F1E1A]">{m.fullName}</div>
                          <div className="font-mono text-[10px] text-[#52635D]">{m.memberId}</div>
                        </td>
                        <td className="py-2 px-3 font-medium text-[#0B5345]">
                          {m.bankDetails?.bankName}
                        </td>
                        <td className="py-2 px-3 text-[#0F1E1A]">{m.bankDetails?.accountName}</td>
                        <td className="py-2 px-3 font-mono text-[#0F1E1A]">
                          {m.bankDetails?.accountNumberMasked}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setPayoutMemberId(m.id)}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                              payoutMemberId === m.id
                                ? 'bg-[#0B5345] text-white'
                                : 'bg-[#EAF2EF] text-[#0B5345] hover:bg-[#d7e8e1]'
                            }`}
                          >
                            {payoutMemberId === m.id ? 'Selected' : 'Select'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs text-[#52635D] mb-1">Member (Consented Bank)</label>
                  <select
                    value={payoutMemberId}
                    onChange={(e) => setPayoutMemberId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
                  >
                    <option value="">Select member...</option>
                    {payoutEligibleMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({m.bankDetails?.bankName} · {m.bankDetails?.accountNumberMasked})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#52635D] mb-1">Amount (₦)</label>
                  <input
                    type="number"
                    min={1}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="e.g., 25000"
                    className="w-full px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#52635D] mb-1">Purpose</label>
                  <input
                    value={payoutPurpose}
                    onChange={(e) => setPayoutPurpose(e.target.value)}
                    placeholder="e.g., Welfare support / stipend"
                    className="w-full px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-[#52635D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payout2FA}
                      onChange={(e) => setPayout2FA(e.target.checked)}
                      className="accent-[#0B5345]"
                    />
                    Proposer 2FA verified
                  </label>
                  <button
                    type="button"
                    disabled={!payoutMemberId || !Number(payoutAmount) || !payoutPurpose.trim() || !payout2FA}
                    onClick={() => {
                      const target = payoutEligibleMembers.find((m) => m.id === payoutMemberId);
                      const amt = Number(payoutAmount);
                      if (!target || !target.bankDetails || !Number.isFinite(amt) || amt <= 0) return;
                      const masked = `${target.bankDetails.bankName} ${target.bankDetails.accountNumberMasked}`;
                      onProposeBankUpdate(
                        `Payout to ${target.fullName} — ${payoutPurpose.trim()}`,
                        'MemberPayout',
                        amt,
                        {
                          recipientMemberId: target.memberId,
                          recipientMemberName: target.fullName,
                          recipientBankMasked: masked,
                        }
                      );
                      setPayoutMemberId('');
                      setPayoutAmount('');
                      setPayoutPurpose('');
                      setPayout2FA(false);
                      setApprovalFeedback(
                        `Payout proposal for ${target.fullName} (${formatNgn(amt)}) queued. Requires a second distinct officer with 2FA to approve.`
                      );
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F] disabled:opacity-40 cursor-pointer"
                  >
                    Queue Payout Approval
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dual-Approval Governance Queue */}
      <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F1E1A]">
              Dual-Approval Queue (Bank Changes & Payouts)
            </h3>
            <p className="text-xs text-[#52635D]">
              Self-approval is blocked. Changes require a second distinct authorized officer plus 2FA confirmation.
            </p>
          </div>
        </div>

        {approvalFeedback && (
          <div className="text-xs font-medium text-[#0B5345] bg-[#EAF2EF] px-3 py-2 rounded-lg">
            {approvalFeedback}
          </div>
        )}

        <div className="space-y-3">
          {approvals.length === 0 ? (
            <div className="text-xs text-[#52635D] bg-[#F9FBFA] border border-[#DCE3E0] rounded-lg p-4">
              No pending or past approval requests recorded yet.
            </div>
          ) : (
            approvals.map((req) => {
            const checkResult = validateDualApproval(
              req,
              session.uid,
              Boolean(twoFactorCheck[req.id])
            );
            return (
              <div
                key={req.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 border border-[#DCE3E0] rounded-lg p-3.5"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-[#0F1E1A]">
                    {req.requestType} · {req.summary}
                    {req.amountNgn ? ` (${formatNgn(req.amountNgn)})` : ''}
                  </div>
                  {req.recipientBankMasked && (
                    <div className="text-[11px] font-mono text-[#0B5345]">
                      Recipient: {req.recipientMemberName} ({req.recipientMemberId}) → {req.recipientBankMasked}
                    </div>
                  )}
                  <div className="text-[#52635D]">
                    Proposed by {req.proposedByName} · Status:{' '}
                    <span className="font-semibold text-[#0F1E1A]">{req.status}</span>
                    {req.approverName ? ` · Approved by ${req.approverName}` : ''}
                  </div>
                </div>

                {req.status === 'Pending' && canRecord && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#52635D]">
                      <input
                        type="checkbox"
                        checked={Boolean(twoFactorCheck[req.id])}
                        onChange={(e) =>
                          setTwoFactorCheck({ ...twoFactorCheck, [req.id]: e.target.checked })
                        }
                        className="accent-[#0B5345]"
                      />
                      2FA confirmed
                    </label>
                    <button
                      onClick={() => {
                        const res = onDecideApproval(
                          req.id,
                          'Approved',
                          Boolean(twoFactorCheck[req.id])
                        );
                        setApprovalFeedback(
                          res.allowed
                            ? 'Approval completed and logged in immutable Audit Trail.'
                            : res.reason || 'Approval blocked.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#0B5345] text-white rounded-md hover:bg-[#07382F]"
                      title={!checkResult.allowed ? checkResult.reason : 'Approve'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      onClick={() => {
                        const res = onDecideApproval(req.id, 'Rejected', true);
                        setApprovalFeedback(
                          res.allowed ? 'Request rejected and logged.' : res.reason || 'Blocked.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-red-200 text-red-700 rounded-md hover:bg-red-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })
          )}
        </div>

        {canRecord && (
          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#DCE3E0]">
            <select
              value={proposalType}
              onChange={(e) => setProposalType(e.target.value as FinanceApprovalRequest['requestType'])}
              className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="BankDetailUpdate">Propose Bank Detail Update</option>
              <option value="MemberPayout">Propose Member Payout</option>
              <option value="LargeExpense">Propose Large Expense</option>
            </select>
            <input
              value={proposalText}
              onChange={(e) => setProposalText(e.target.value)}
              placeholder="Summary (never enter PINs, CVVs, or full card numbers)..."
              className="flex-1 px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg"
            />
            <button
              onClick={() => {
                if (!proposalText.trim()) return;
                onProposeBankUpdate(proposalText.trim(), proposalType);
                setProposalText('');
                setApprovalFeedback('Proposal added. A second distinct approver must sign off.');
              }}
              className="px-4 py-2 text-xs font-medium bg-[#0B5345] text-white rounded-lg hover:bg-[#07382F] whitespace-nowrap"
            >
              Submit Proposal
            </button>
          </div>
        )}
      </div>

      {/* Ledger Table */}
      <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
        <div className="no-print p-4 border-b border-[#DCE3E0] flex flex-wrap items-center gap-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
          >
            <option value="All">Income & Expenses</option>
            <option value="Income">Income Only</option>
            <option value="Expense">Expenses Only</option>
          </select>
          <select
            value={lgaFilter}
            onChange={(e) => setLgaFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
          >
            <option value="All">All LGAs + Zonal HQ</option>
            <option value="Zonal HQ">Zonal HQ</option>
            {DAURA_LGAS.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="PendingProvider">Pending Provider</option>
            <option value="Disputed">Disputed</option>
            <option value="Failed">Failed</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F4F6F5] text-xs text-[#52635D] border-b border-[#DCE3E0]">
              <tr>
                <th className="py-3 px-4 font-semibold">Receipt / Date</th>
                <th className="py-3 px-4 font-semibold">Category & Purpose</th>
                <th className="py-3 px-4 font-semibold">LGA</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Amount (₦)</th>
                <th className="no-print py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3E0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#52635D]">
                    No financial transactions recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#F9FBFA]">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono text-xs font-medium text-[#0B5345]">{tx.receiptNo}</div>
                    <div className="text-[11px] font-mono text-[#52635D]">{tx.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#0F1E1A]">
                      {tx.type} · {tx.category}
                    </div>
                    <div className="text-xs text-[#52635D]">{tx.purpose}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#0F1E1A] whitespace-nowrap">{tx.lga}</td>
                  <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        tx.status === 'Confirmed'
                          ? 'text-[#0B5345]'
                          : tx.status === 'Disputed' || tx.status === 'Failed'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.type === 'Income' ? 'text-[#0B5345]' : 'text-[#0F1E1A]'
                    }`}
                  >
                    {tx.type === 'Income' ? '+' : '-'}
                    {formatNgn(tx.amountNgn)}
                  </td>
                  <td className="no-print py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => setReceiptTx(tx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0B5345] bg-[#EAF2EF] rounded-md hover:bg-[#d7e8e1]"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Receipt
                      </button>
                      {canRecord && (tx.status === 'PendingProvider' || tx.status === 'Disputed') && (
                        <button
                          onClick={() => onUpdateTxStatus(tx.id, 'Confirmed')}
                          className="px-2 py-1 text-[11px] font-medium border border-[#0B5345]/30 text-[#0B5345] rounded-md hover:bg-[#EAF2EF]"
                        >
                          Mark Confirmed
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

      {/* Record Transaction Modal */}
      {showAdd && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#0F1E1A]">Record Financial Entry</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs text-[#52635D] mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as 'Income' | 'Expense' })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Income">Income</option>
                  <option value="Expense">Expense</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52635D] mb-1">Amount (₦)</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.amountNgn}
                  onChange={(e) => setForm({ ...form, amountNgn: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#52635D] mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option>Membership Registration Fees</option>
                  <option>Monthly Dues</option>
                  <option>Donations & Grants</option>
                  <option>Community Projects</option>
                  <option>Events & Townhalls</option>
                  <option>Administration & Printing</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52635D] mb-1">LGA</label>
                <select
                  value={form.lga}
                  onChange={(e) => setForm({ ...form, lga: e.target.value as LgaName | 'Zonal HQ' })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Zonal HQ">Zonal HQ</option>
                  {DAURA_LGAS.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52635D] mb-1">Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) =>
                    setForm({ ...form, paymentMethod: e.target.value as FinanceRecord['paymentMethod'] })
                  }
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option>Bank Transfer</option>
                  <option>Payment Provider</option>
                  <option>Cash Receipt</option>
                  <option>Cheque</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#52635D] mb-1">Payer / Payee</label>
                <input
                  required
                  value={form.payerOrPayee}
                  onChange={(e) => setForm({ ...form, payerOrPayee: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-[#52635D] mb-1">Purpose</label>
                <input
                  required
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-sm text-[#52635D]"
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

      {/* Printable Official Receipt Modal */}
      {receiptTx && (
        <div className="print-modal-backdrop fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="print-surface my-auto bg-white border-2 border-[#0B5345] rounded-xl max-w-lg w-full p-6 space-y-5 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b-2 border-[#D4AC0D] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={DZPF_ASSETS.logo}
                  alt="DZPF Logo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover"
                />
                <div>
                  <h3 className="font-bold text-[#0B5345]">Daura Zone Progressive Forum</h3>
                  <div className="text-xs text-[#52635D]">Official Financial {receiptTx.type} Receipt</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTx(null)}
                aria-label={copy.actions.close}
                className="no-print p-1.5 text-[#52635D] hover:text-[#0F1E1A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[#52635D]">Receipt No.</div>
                <div className="font-mono font-bold text-[#0F1E1A]">{receiptTx.receiptNo}</div>
              </div>
              <div>
                <div className="text-[#52635D]">Date</div>
                <div className="font-mono text-[#0F1E1A]">{receiptTx.date}</div>
              </div>
              <div>
                <div className="text-[#52635D]">Received / Paid Party</div>
                <div className="font-medium text-[#0F1E1A]">{receiptTx.payerOrPayee}</div>
              </div>
              <div>
                <div className="text-[#52635D]">LGA / Unit</div>
                <div className="font-medium text-[#0F1E1A]">{receiptTx.lga}</div>
              </div>
              <div className="col-span-2">
                <div className="text-[#52635D]">Purpose</div>
                <div className="font-medium text-[#0F1E1A]">{receiptTx.purpose}</div>
              </div>
              <div>
                <div className="text-[#52635D]">Payment Method & Ref</div>
                <div className="font-mono text-[#0F1E1A]">
                  {receiptTx.paymentMethod} · {receiptTx.providerReference}
                </div>
              </div>
              <div>
                <div className="text-[#52635D]">Verification Status</div>
                <div className="font-bold text-[#0B5345]">{receiptTx.status}</div>
              </div>
            </div>

            <div className="bg-[#EAF2EF] rounded-lg p-4 flex items-center justify-between">
              <span className="text-sm font-medium text-[#0F1E1A]">Total Amount</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#0B5345]">
                {formatNgn(receiptTx.amountNgn)}
              </span>
            </div>

            <div className="text-xs text-[#52635D] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE3E0]">
              <span>Authorized by: {receiptTx.approvedBy}</span>
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReceiptTx(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
                >
                  {copy.actions.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B5345] text-white font-medium rounded-lg hover:bg-[#07382F] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
