import { useEffect, useState } from 'react';
import {
  Calendar,
  MapPin,
  Copy,
  Check,
  Plus,
  Download,
  Lock,
  Shield,
  BookMarked,
  AlertTriangle,
  Users,
  Send,
  FileCode2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AdminAccount,
  AuditLogEntry,
  ComplaintRecord,
  EventRecord,
  Language,
  LgaName,
  MemberRecord,
  NoticeRecord,
  PrivacyRequestRecord,
  RoleSession,
  UserRole,
} from '../lib/types.ts';
import {
  DAURA_LGAS,
  ROLE_LABELS,
  buildBroadcastDraft,
  canPerformAction,
  downloadTextFile,
  formatNgn,
  sanitizeCsvCell,
} from '../lib/dzpfUtils.ts';
import { t } from '../lib/i18n.ts';
import { PWAInstallButton, PushToggleButton, useOnlineStatus } from './PWAAndPush.tsx';
import { AiRewriteButton } from './AiRewriteButton.tsx';

/* ─── Events, Projects & Attendance ────────────────────────────────── */
export function EventsView({
  events,
  members,
  session,
  language,
  onAddEvent,
  onToggleAttendance,
}: {
  events: EventRecord[];
  members: MemberRecord[];
  session: RoleSession;
  language: Language;
  onAddEvent: (ev: Omit<EventRecord, 'id' | 'attendance'>) => void;
  onToggleAttendance: (eventId: string, memberId: string, state: 'Present' | 'Absent' | 'Excused') => void;
}) {
  const copy = t(language);
  const canManage = canPerformAction(session, 'manage_events');
  const [selectedId, setSelectedId] = useState(events[0]?.id || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    eventType: 'Meeting' as EventRecord['eventType'],
    lga: 'All 12 LGAs' as LgaName | 'All 12 LGAs',
    venue: '',
    date: '2027-02-10',
    time: '10:00 AM',
    agenda: '',
    budgetNgn: '',
  });

  const active = events.find((e) => e.id === selectedId) || events[0];

  const handleCopy = (ev: EventRecord) => {
    const draft = buildBroadcastDraft(ev, language);
    navigator.clipboard?.writeText(draft).catch(() => undefined);
    setCopiedId(ev.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportAttendance = (ev: EventRecord) => {
    const header = ['Member ID', 'Full Name', 'LGA', 'Attendance'].map(sanitizeCsvCell).join(',');
    const rows = members.map((m) =>
      [m.memberId, m.fullName, m.lga, ev.attendance[m.id] || 'Unmarked'].map(sanitizeCsvCell).join(',')
    );
    downloadTextFile(`dzpf-attendance-${ev.id}.csv`, [header, ...rows].join('\n'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.events}</h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Schedule Zonal/LGA meetings and projects, copy SMS/WhatsApp drafts, and record attendance.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Schedule Event / Project
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          {events.map((ev) => (
            <button
              key={ev.id}
              onClick={() => setSelectedId(ev.id)}
              className={`w-full text-left p-4 rounded-xl border transition-colors ${
                active?.id === ev.id
                  ? 'border-[#0B5345] bg-[#EAF2EF]'
                  : 'border-[#DCE3E0] bg-white hover:bg-[#F9FBFA]'
              }`}
            >
              <div className="text-xs text-[#0B5345] font-medium">
                {ev.eventType} · {ev.status}
              </div>
              <div className="text-sm font-bold text-[#0F1E1A] mt-1">{ev.title}</div>
              <div className="text-xs text-[#52635D] mt-1.5 flex items-center gap-2">
                <span className="font-mono tabular-nums">{ev.date}</span>
                <span>·</span>
                <span>{ev.lga}</span>
              </div>
            </button>
          ))}
        </div>

        {active && (
          <div className="lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-5">
            <div className="border-b border-[#DCE3E0] pb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#0B5345] font-medium">
                  {active.eventType} · {active.status} · Owner: {active.owner}
                </div>
                <h3 className="text-xl font-bold text-[#0F1E1A] mt-1">{active.title}</h3>
                <div className="text-xs text-[#52635D] mt-1.5 flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Calendar className="w-3.5 h-3.5" />
                    {active.date} ({active.time})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {active.venue} ({active.lga})
                  </span>
                  {active.budgetNgn && (
                    <span className="font-mono font-medium text-[#0B5345]">
                      Budget: {formatNgn(active.budgetNgn)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-sm text-[#0F1E1A] space-y-2">
              <div className="font-semibold text-xs text-[#52635D]">Agenda / Purpose</div>
              <p className="leading-relaxed">{active.agenda}</p>
              {active.outcomeReport && (
                <div className="bg-[#EAF2EF] rounded-lg p-3 text-xs text-[#0F1E1A] mt-2">
                  <strong>Outcome Report:</strong> {active.outcomeReport}
                </div>
              )}
            </div>

            {/* SMS / WhatsApp Broadcast Draft */}
            <div className="bg-[#F9FBFA] border border-[#DCE3E0] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F1E1A]">
                  SMS / WhatsApp Broadcast Draft ({language === 'ha' ? 'Hausa' : 'English'})
                </span>
                <button
                  onClick={() => handleCopy(active)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[#0B5345] text-white rounded-md hover:bg-[#07382F]"
                >
                  {copiedId === active.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === active.id ? 'Copied' : copy.actions.copyDraft}
                </button>
              </div>
              <pre className="text-xs whitespace-pre-wrap font-sans text-[#52635D] leading-relaxed">
                {buildBroadcastDraft(active, language)}
              </pre>
            </div>

            {/* Attendance Tracker */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#0F1E1A]">Attendance Tracker</h4>
                <button
                  onClick={() => handleExportAttendance(active)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Attendance CSV
                </button>
              </div>
              <div className="border border-[#DCE3E0] rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F4F6F5] text-[#52635D] sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Member</th>
                      <th className="py-2 px-3">LGA</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE3E0]">
                    {members.slice(0, 8).map((m) => {
                      const st = active.attendance[m.id] || 'Absent';
                      return (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-medium text-[#0F1E1A]">{m.fullName}</td>
                          <td className="py-2 px-3 text-[#52635D]">{m.lga}</td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex gap-1">
                              {(['Present', 'Excused', 'Absent'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  disabled={!canManage}
                                  onClick={() => onToggleAttendance(active.id, m.id, opt)}
                                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                                    st === opt
                                      ? opt === 'Present'
                                        ? 'bg-[#0B5345] text-white'
                                        : opt === 'Excused'
                                        ? 'bg-[#D4AC0D] text-[#0F1E1A]'
                                        : 'bg-[#DCE3E0] text-[#0F1E1A]'
                                      : 'text-[#52635D] hover:bg-[#F4F6F5]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.title.trim()) return;
              onAddEvent({
                title: form.title.trim(),
                eventType: form.eventType,
                lga: form.lga,
                venue: form.venue.trim() || 'Daura Civic Hall',
                date: form.date,
                time: form.time,
                agenda: form.agenda.trim() || 'General progress review',
                owner: session.displayName,
                status: 'Upcoming',
                budgetNgn: form.budgetNgn ? Number(form.budgetNgn) : undefined,
              });
              setForm({ ...form, title: '', venue: '', agenda: '', budgetNgn: '' });
              setShowAdd(false);
            }}
            className="bg-white border border-[#DCE3E0] rounded-xl max-w-md w-full p-6 space-y-3 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#0F1E1A]">Schedule Event / Project</h3>
            <input
              required
              placeholder="Title..."
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.eventType}
                onChange={(e) => setForm({ ...form, eventType: e.target.value as EventRecord['eventType'] })}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option>Meeting</option>
                <option>Townhall</option>
                <option>Project</option>
                <option>Training</option>
                <option>Summit</option>
              </select>
              <select
                value={form.lga}
                onChange={(e) => setForm({ ...form, lga: e.target.value as LgaName | 'All 12 LGAs' })}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="All 12 LGAs">All 12 LGAs</option>
                {DAURA_LGAS.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
              <input
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
                placeholder="10:00 AM"
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <input
              placeholder="Venue"
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
            <input
              type="number"
              placeholder="Budget (₦, optional)"
              value={form.budgetNgn}
              onChange={(e) => setForm({ ...form, budgetNgn: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg font-mono"
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#52635D]">
                  Agenda / Broadcast Purpose
                </label>
                <AiRewriteButton
                  value={form.agenda}
                  context="Event Agenda & SMS/WhatsApp Broadcast"
                  onChange={(next) => setForm({ ...form, agenda: next })}
                />
              </div>
              <textarea
                rows={3}
                placeholder="Agenda / Purpose..."
                value={form.agenda}
                onChange={(e) => setForm({ ...form, agenda: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-[#52635D]">
                {copy.actions.cancel}
              </button>
              <button type="submit" className="px-4 py-2 text-sm font-medium bg-[#0B5345] text-white rounded-lg">
                {copy.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ─── Notices & Confidential Complaints ───────────────────────────── */
export function NoticesComplaintsView({
  notices,
  complaints,
  session,
  language,
  onAddNotice,
  onAddComplaint,
}: {
  notices: NoticeRecord[];
  complaints: ComplaintRecord[];
  session: RoleSession;
  language: Language;
  onAddNotice: (n: Omit<NoticeRecord, 'id' | 'createdAt' | 'author'>) => void;
  onAddComplaint: (c: Omit<ComplaintRecord, 'id' | 'caseRef' | 'createdAt' | 'status' | 'reporterUid' | 'reporterLabel'>) => void;
}) {
  const copy = t(language);
  const canSendNotice = canPerformAction(session, 'send_notices');
  const canViewAllComplaints = canPerformAction(session, 'view_all_complaints');
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nScope, setNScope] = useState<LgaName | 'All 12 LGAs'>('All 12 LGAs');
  const [cSubject, setCSubject] = useState('');
  const [cCategory, setCCategory] = useState<ComplaintRecord['category']>('Governance');
  const [cLga, setCLga] = useState<LgaName | 'Zonal HQ'>('Zonal HQ');
  const [cDesc, setCDesc] = useState('');
  const [cDone, setCDone] = useState(false);

  const visibleComplaints = canViewAllComplaints
    ? complaints
    : complaints.filter((c) => c.reporterUid === session.uid);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.notices}</h2>
        <p className="text-sm text-[#52635D] mt-0.5">
          Targeted announcements across 12 LGAs and confidential incident reporting with restricted access.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Notices */}
        <div className="space-y-4">
          {canSendNotice && (
            <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0F1E1A]">Publish Broadcast Notice</h3>
              <input
                value={nTitle}
                onChange={(e) => setNTitle(e.target.value)}
                placeholder="Notice title..."
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
              <select
                value={nScope}
                onChange={(e) => setNScope(e.target.value as LgaName | 'All 12 LGAs')}
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="All 12 LGAs">Target: All 12 LGAs</option>
                {DAURA_LGAS.map((l) => (
                  <option key={l.name} value={l.name}>
                    Target: {l.name} LGA
                  </option>
                ))}
              </select>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#52635D]">
                    Notice Message
                  </label>
                  <AiRewriteButton
                    value={nBody}
                    context="Broadcast Notice to Members"
                    onChange={setNBody}
                  />
                </div>
                <textarea
                  rows={3}
                  value={nBody}
                  onChange={(e) => setNBody(e.target.value)}
                  placeholder="Message to members..."
                  className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <button
                onClick={() => {
                  if (!nTitle.trim() || !nBody.trim()) return;
                  onAddNotice({ title: nTitle.trim(), body: nBody.trim(), scopeLga: nScope });
                  setNTitle('');
                  setNBody('');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F]"
              >
                <Send className="w-4 h-4" />
                {copy.actions.publishNotice}
              </button>
            </div>
          )}

          <div className="space-y-3">
            {notices.map((n) => (
              <div key={n.id} className="bg-white border border-[#DCE3E0] rounded-xl p-4 space-y-1.5">
                <div className="text-xs text-[#0B5345] font-medium">
                  {n.scopeLga}
                  {n.scopeWard ? ` · ${n.scopeWard}` : ''} · {n.createdAt}
                </div>
                <h4 className="font-bold text-[#0F1E1A]">{n.title}</h4>
                <p className="text-sm text-[#52635D] leading-relaxed">{n.body}</p>
                <div className="text-[11px] text-[#52635D] pt-1">Issued by {n.author}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Confidential Complaints */}
        <div className="space-y-4">
          <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#0B5345]">
              <Lock className="w-4 h-4" />
              <h3 className="text-sm font-bold text-[#0F1E1A]">
                Confidential Complaint / Incident Report
              </h3>
            </div>
            <p className="text-xs text-[#52635D]">
              Access is strictly restricted to the reporter and the Super Admin / designated ethics officer.
            </p>
            <input
              value={cSubject}
              onChange={(e) => setCSubject(e.target.value)}
              placeholder="Subject..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value as ComplaintRecord['category'])}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option>Governance</option>
                <option>Finance</option>
                <option>Conduct</option>
                <option>Welfare</option>
                <option>Privacy</option>
              </select>
              <select
                value={cLga}
                onChange={(e) => setCLga(e.target.value as LgaName | 'Zonal HQ')}
                className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="Zonal HQ">Zonal HQ</option>
                {DAURA_LGAS.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#52635D]">
                  Report Details
                </label>
                <AiRewriteButton
                  value={cDesc}
                  context="Confidential Complaint / Incident Report"
                  onChange={setCDesc}
                />
              </div>
              <textarea
                rows={3}
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                placeholder="Provide objective details..."
                className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <button
              onClick={() => {
                if (!cSubject.trim() || !cDesc.trim()) return;
                onAddComplaint({
                  subject: cSubject.trim(),
                  category: cCategory,
                  lga: cLga,
                  description: cDesc.trim(),
                });
                setCSubject('');
                setCDesc('');
                setCDone(true);
                setTimeout(() => setCDone(false), 3000);
              }}
              className="px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F]"
            >
              Submit Confidential Report
            </button>
            {cDone && (
              <p className="text-xs font-medium text-[#0B5345]">
                Report submitted securely with restricted access.
              </p>
            )}
          </div>

          <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#0F1E1A]">
              {canViewAllComplaints ? 'Restricted Case Queue (Super Admin View)' : 'My Submitted Reports'}
            </h4>
            {visibleComplaints.length === 0 ? (
              <p className="text-xs text-[#52635D]">
                No confidential reports visible for your current role.
              </p>
            ) : (
              visibleComplaints.map((c) => (
                <div key={c.id} className="border border-[#DCE3E0] rounded-lg p-3 text-xs space-y-1">
                  <div className="flex justify-between font-mono text-[#0B5345]">
                    <span>{c.caseRef}</span>
                    <span>{c.status}</span>
                  </div>
                  <div className="font-semibold text-[#0F1E1A]">{c.subject}</div>
                  <div className="text-[#52635D]">{c.description}</div>
                  <div className="text-[11px] text-[#52635D]">
                    {c.category} · {c.lga} · {c.createdAt}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Audit Logs & NDPA Privacy ───────────────────────────────────── */
export function SecurityPrivacyView({
  auditLogs,
  privacyRequests,
  session,
  language,
  onUpdatePrivacyStatus,
}: {
  auditLogs: AuditLogEntry[];
  privacyRequests: PrivacyRequestRecord[];
  session: RoleSession;
  language: Language;
  onUpdatePrivacyStatus: (id: string, status: PrivacyRequestRecord['status']) => void;
}) {
  const copy = t(language);
  const canAudit = canPerformAction(session, 'view_audit_logs');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.security}</h2>
        <p className="text-sm text-[#52635D] mt-0.5">
          Immutable append-only audit trail (delete/edit prohibited in Firestore rules) and NDPA privacy requests.
        </p>
      </div>

      {!canAudit ? (
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-8 text-center max-w-lg mx-auto">
          <Lock className="w-8 h-8 text-[#0B5345] mx-auto mb-3" />
          <h3 className="font-bold text-[#0F1E1A]">Audit Logs Restricted</h3>
          <p className="text-sm text-[#52635D] mt-1">
            Only Super Admin, State Admin, and Auditor (Read-only) roles may inspect system audit logs.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DCE3E0] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0F1E1A] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0B5345]" />
              Immutable Audit Log ({auditLogs.length} entries)
            </h3>
            <span className="text-xs text-[#52635D]">Append-only · Regular admins cannot delete</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F6F5] text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Actor & Role</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Target</th>
                  <th className="py-2.5 px-4 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-[#52635D]">
                      No audit history recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F9FBFA]">
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap text-[#52635D]">
                        {log.timestamp}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#0F1E1A]">{log.actorName}</div>
                        <div className="text-[11px] text-[#52635D]">{log.actorRole}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#0B5345] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#52635D] whitespace-nowrap">
                        {log.targetCollection}/{log.targetId}
                      </td>
                      <td className="py-2.5 px-4 text-[#0F1E1A]">{log.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Privacy Requests Queue */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#0F1E1A]">
          NDPA Personal Data Correction / Deletion Requests
        </h3>
        {privacyRequests.length === 0 ? (
          <p className="text-xs text-[#52635D]">No privacy requests submitted yet.</p>
        ) : (
          privacyRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#DCE3E0] rounded-lg p-3 text-xs"
            >
              <div>
                <div className="font-semibold text-[#0F1E1A]">
                  {req.requestType} — {req.memberName} ({req.memberId})
                </div>
                <div className="text-[#52635D] mt-0.5">{req.details}</div>
                <div className="text-[11px] text-[#52635D] mt-0.5">
                  {req.createdAt} · Status: <strong>{req.status}</strong>
                </div>
              </div>
              {(session.role === 'super_admin' || session.role === 'secretary') && req.status === 'Open' && (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => onUpdatePrivacyStatus(req.id, 'Completed')}
                    className="px-3 py-1 bg-[#0B5345] text-white rounded-md font-medium"
                  >
                    Mark Completed
                  </button>
                  <button
                    onClick={() => onUpdatePrivacyStatus(req.id, 'Declined')}
                    className="px-3 py-1 border border-[#DCE3E0] rounded-md font-medium text-[#52635D]"
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ─── Architecture Blueprint, Legal Review & Open Decisions ─────────── */
export function BlueprintDocsView({ language }: { language: Language }) {
  const copy = t(language);
  const rolesMatrix: { role: string; members: string; finance: string; docs: string; audit: string }[] = [
    { role: 'Super Admin / Chairman', members: 'All 12 LGAs (CRUD)', finance: 'Full + Approve #2', docs: 'Full + Complaints', audit: 'Read (no delete)' },
    { role: 'State / Zonal Admin', members: 'All 12 LGAs (CRUD)', finance: 'Full + Approve #2', docs: 'Read/Write', audit: 'Read (no delete)' },
    { role: 'LGA Admin / Coordinator', members: 'Assigned LGA ONLY', finance: 'Assigned LGA View', docs: 'Approved + Events', audit: 'Denied' },
    { role: 'Ward Admin / Official', members: 'Assigned LGA+Ward ONLY', finance: 'Denied', docs: 'Approved Read', audit: 'Denied' },
    { role: 'Zonal Secretary', members: 'All 12 LGAs (CRUD)', finance: 'Denied', docs: 'Full Templates/AI', audit: 'Denied' },
    { role: 'Treasurer / Finance Sec.', members: 'Own Profile Only', finance: 'Full + Propose', docs: 'Approved Read', audit: 'Denied' },
    { role: 'Member', members: 'Own Profile + Portal', finance: 'Own Dues Only', docs: 'Approved Read', audit: 'Denied' },
    { role: 'Auditor (Read-only)', members: 'All (Read-only)', finance: 'All (Read-only)', docs: 'All (Read-only)', audit: 'Read (no write)' },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.docs}</h2>
        <p className="text-sm text-[#52635D] mt-0.5">
          System architecture, RBAC matrix, Nigeria NDPA legal checklist, hosting requirements, and decisions awaiting DZPF approval.
        </p>
      </div>

      {/* Decisions Required from DZPF */}
      <div className="bg-[#FCF6DE] border border-[#D4AC0D] rounded-xl p-5 space-y-2.5">
        <div className="flex items-center gap-2 text-[#0F1E1A] font-bold text-sm">
          <AlertTriangle className="w-4 h-4 text-[#A68608]" />
          Open Decisions Needed From DZPF Before Production Launch
        </div>
        <ul className="list-disc pl-5 text-xs text-[#0F1E1A] space-y-1.5 leading-relaxed">
          <li><strong>Payment Provider Selection:</strong> We have intentionally left the payment provider unselected. Confirm your preferred CBN-licensed processor (e.g., Paystack, Flutterwave, Remita, or Interswitch) before enabling online dues/payouts.</li>
          <li><strong>Membership Registration & Fee Rules:</strong> Confirm official registration fee amount, monthly dues schedule, approval chain (Ward → LGA → Zonal Secretary?), and renewal period.</li>
          <li><strong>Governing Constitution Interpretation:</strong> Confirm the exact quorum rules, term limits, suspension/appeal deadlines, and whether NIN verification is mandatory or optional.</li>
          <li><strong>Official Branding & Signatures:</strong> Replace sample seal/signatures, CAC registration PDF, and official bank trust account details once approved by BoT.</li>
        </ul>
      </div>

      {/* RBAC Matrix */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#DCE3E0] flex items-center gap-2 font-bold text-sm text-[#0F1E1A]">
          <Users className="w-4 h-4 text-[#0B5345]" />
          8-Role RBAC Permissions Matrix (Mirrored in firestore.rules)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F5] text-[#52635D]">
              <tr>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Members & PII Scope</th>
                <th className="py-2.5 px-4">Finance</th>
                <th className="py-2.5 px-4">Documents & Complaints</th>
                <th className="py-2.5 px-4">Audit Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3E0]">
              {rolesMatrix.map((row) => (
                <tr key={row.role}>
                  <td className="py-2.5 px-4 font-semibold text-[#0F1E1A]">{row.role}</td>
                  <td className="py-2.5 px-4 text-[#0B5345]">{row.members}</td>
                  <td className="py-2.5 px-4">{row.finance}</td>
                  <td className="py-2.5 px-4">{row.docs}</td>
                  <td className="py-2.5 px-4 text-[#52635D]">{row.audit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Architecture + NDPA Legal Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-2.5 text-xs text-[#0F1E1A]">
          <div className="flex items-center gap-2 font-bold text-sm">
            <FileCode2 className="w-4 h-4 text-[#0B5345]" />
            Technical Architecture & API Summary
          </div>
          <p className="text-[#52635D] leading-relaxed">
            React 19 + TypeScript + Vite SPA paired with an Express server (server.ts) for security headers, rate limiting, and server-side Gemini drafting (/api/draft-letter using gemini-helium with store: false). Persistence uses Cloud Firestore Enterprise Edition with split PII subcollections ({'/members/{id}/private/info'}) and immutable /auditLogs.
          </p>
          <div className="font-mono text-[11px] bg-[#F4F6F5] p-3 rounded-lg space-y-1">
            <div>GET  /api/health       — Runtime status</div>
            <div>POST /api/draft-letter — Grounded EN/HA drafting</div>
            <div>Repo: firebase-blueprint.json · firestore.rules</div>
            <div>Docs: docs/DEPLOYMENT_AND_LEGAL.md</div>
            <div>Tests: npm test (tests/rbac-and-rules.test.ts)</div>
          </div>
        </div>

        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-2.5 text-xs text-[#0F1E1A]">
          <div className="flex items-center gap-2 font-bold text-sm">
            <BookMarked className="w-4 h-4 text-[#0B5345]" />
            Nigeria Legal & Security Review Checklist
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[#52635D] leading-relaxed">
            <li><strong>NDPA 2023 Compliance (Lawyer Review):</strong> Confirm lawful basis, privacy notice, Data Protection Officer (DPO) designation, and NDPC filing thresholds for processing member names, phones, photos, and NIN last-4.</li>
            <li><strong>CAMA 2020 Part F (CAC):</strong> Verify Incorporated Trustees filing, annual returns, and constitution amendments.</li>
            <li><strong>Security Audit (Specialist Review):</strong> Conduct independent review of `firestore.rules`, enable Firebase App Check, enforce Google Workspace 2FA for admins, configure automated Firestore backups & recovery drills, and verify payment webhook HMAC signatures before launch.</li>
            <li><strong>Hosting & Domain:</strong> Custom `.org.ng` / `.ng` domain, HTTPS/TLS enforced, Cloud Run / managed Node host, environment secrets in Secret Manager (`GEMINI_API_KEY`).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ─── Settings & RBAC Sandbox Switcher ────────────────────────────── */
export function SettingsView({
  session,
  language,
  isTrueSuperAdmin,
  adminAccounts,
  onAddAdmin,
  onToggleAdminActive,
  onSwitchPreviewRole,
  onClearHistoryAndCache,
  seedingMessage,
}: {
  session: RoleSession;
  language: Language;
  isTrueSuperAdmin: boolean;
  adminAccounts: AdminAccount[];
  onAddAdmin: (admin: Omit<AdminAccount, 'id' | 'addedAt'>) => void;
  onToggleAdminActive: (id: string) => void;
  onSwitchPreviewRole: (role: UserRole, lga?: LgaName, ward?: string) => void;
  onClearHistoryAndCache: () => void;
  seedingMessage: string;
}) {
  const copy = t(language);
  const isOnline = useOnlineStatus();
  const [swReady, setSwReady] = useState<'checking' | 'active' | 'none'>('checking');
  const canManageSettings = isTrueSuperAdmin && session.role === 'super_admin';
  const [admName, setAdmName] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admRole, setAdmRole] = useState<Exclude<UserRole, 'member'>>('lga_admin');
  const [admLga, setAdmLga] = useState<LgaName>('Ingawa');
  const [admWard, setAdmWard] = useState('Yandoma');
  const [adm2fa, setAdm2fa] = useState(true);
  const [admAddedMsg, setAdmAddedMsg] = useState('');

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      setSwReady('none');
      return;
    }
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => setSwReady(regs.length > 0 ? 'active' : 'none'))
      .catch(() => setSwReady('none'));
  }, []);

  const presets: { role: UserRole; label: string; lga?: LgaName; ward?: string; desc: string }[] = [
    { role: 'super_admin', label: 'Super Admin / Chairman', desc: 'Full 12-LGA access, complaints, settings & audit read.' },
    { role: 'state_admin', label: 'State / Zonal Admin', desc: '12-LGA operations, dual approval #2, audit read.' },
    { role: 'lga_admin', label: 'LGA Admin (Ingawa)', lga: 'Ingawa', desc: 'Strictly scoped to Ingawa LGA members & finance.' },
    { role: 'ward_admin', label: 'Ward Admin (Ingawa / Yandoma)', lga: 'Ingawa', ward: 'Yandoma', desc: 'Proves Ward Admin cannot view other wards or LGAs.' },
    { role: 'secretary', label: 'Zonal Secretary', desc: 'Members, leadership, minutes, letters & AI drafts; no finance.' },
    { role: 'treasurer', label: 'Treasurer / Finance Sec.', desc: 'Finance ledger, receipts, bank proposals; cannot self-approve.' },
    { role: 'member', label: 'Member (Strict Member Portal)', desc: 'Shows ONLY Member Portal — hides ALL admin panels, balances & settings.' },
    { role: 'auditor', label: 'Auditor (Read-only)', desc: 'Read all authorized reports & audit logs; zero edits.' },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">{copy.nav.settings}</h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Add admins, enforce role boundaries, configure notifications & offline install, and test every role.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PushToggleButton language={language} />
          <PWAInstallButton language={language} compact />
        </div>
      </div>

      {/* Add & Manage Admins */}
      {canManageSettings && (
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-[#0F1E1A]">
              Manage Admins & Authorized Officers ({adminAccounts.length})
            </h3>
            <p className="text-xs text-[#52635D] mt-0.5">
              Assign specific administrative roles and LGA/Ward scopes. Regular Members never see admin panels, settings, treasury balances, or other members&apos; data.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!admName.trim() || !admEmail.trim()) return;
              onAddAdmin({
                fullName: admName.trim(),
                email: admEmail.trim().toLowerCase(),
                role: admRole,
                assignedLga: admRole === 'lga_admin' || admRole === 'ward_admin' ? admLga : undefined,
                assignedWard: admRole === 'ward_admin' ? admWard.trim() : undefined,
                twoFactorEnabled: adm2fa,
                active: true,
              });
              setAdmAddedMsg(`Added ${admName.trim()} as ${ROLE_LABELS[admRole].en}.`);
              setAdmName('');
              setAdmEmail('');
              setTimeout(() => setAdmAddedMsg(''), 3500);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-[#F9FBFA] border border-[#DCE3E0] rounded-xl p-4"
          >
            <input
              required
              value={admName}
              onChange={(e) => setAdmName(e.target.value)}
              placeholder="Admin full name *"
              className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
            />
            <input
              required
              type="email"
              value={admEmail}
              onChange={(e) => setAdmEmail(e.target.value)}
              placeholder="Verified email address *"
              className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
            />
            <select
              value={admRole}
              onChange={(e) => setAdmRole(e.target.value as Exclude<UserRole, 'member'>)}
              className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option value="super_admin">Super Admin / Chairman</option>
              <option value="state_admin">State / Zonal Admin</option>
              <option value="lga_admin">LGA Coordinator / Admin</option>
              <option value="ward_admin">Ward Admin</option>
              <option value="secretary">Zonal Secretary</option>
              <option value="treasurer">Treasurer / Finance Sec.</option>
              <option value="auditor">Auditor (Read-only)</option>
            </select>
            {(admRole === 'lga_admin' || admRole === 'ward_admin') && (
              <select
                value={admLga}
                onChange={(e) => setAdmLga(e.target.value as LgaName)}
                className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
              >
                {DAURA_LGAS.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name} LGA
                  </option>
                ))}
              </select>
            )}
            {admRole === 'ward_admin' && (
              <input
                value={admWard}
                onChange={(e) => setAdmWard(e.target.value)}
                placeholder="Assigned Ward (e.g., Yandoma)"
                className="px-3 py-2 text-xs border border-[#DCE3E0] rounded-lg bg-white"
              />
            )}
            <label className="flex items-center gap-2 text-xs text-[#0F1E1A] cursor-pointer px-1">
              <input
                type="checkbox"
                checked={adm2fa}
                onChange={(e) => setAdm2fa(e.target.checked)}
                className="accent-[#0B5345]"
              />
              Require 2FA for sensitive actions
            </label>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              + Add Admin
            </button>
          </form>

          {admAddedMsg && <p className="text-xs font-medium text-[#0B5345]">{admAddedMsg}</p>}

          <div className="overflow-x-auto border border-[#DCE3E0] rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F6F5] text-[#52635D] border-b border-[#DCE3E0]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Admin</th>
                  <th className="py-2.5 px-3 font-semibold">Role</th>
                  <th className="py-2.5 px-3 font-semibold">Scope</th>
                  <th className="py-2.5 px-3 font-semibold">2FA</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3E0]">
                {adminAccounts.map((adm) => (
                  <tr key={adm.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#0F1E1A]">{adm.fullName}</div>
                      <div className="text-[11px] text-[#52635D]">{adm.email}</div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#0B5345]">
                      {ROLE_LABELS[adm.role].en}
                    </td>
                    <td className="py-2.5 px-3 text-[#52635D]">
                      {adm.assignedLga
                        ? `${adm.assignedLga}${adm.assignedWard ? ` / ${adm.assignedWard}` : ''}`
                        : 'All 12 LGAs'}
                    </td>
                    <td className="py-2.5 px-3">{adm.twoFactorEnabled ? 'Enforced' : 'Optional'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleAdminActive(adm.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          adm.active
                            ? 'bg-[#EAF2EF] text-[#0B5345] hover:bg-[#d7e8e1]'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {adm.active ? 'Active (Disable)' : 'Disabled (Enable)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Role Scope Verifier — Strictly visible ONLY to verified Super Admin */}
      {isTrueSuperAdmin && (
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#0F1E1A]">
              Super Admin Role &amp; Scope Tester (All 8 Roles)
            </h3>
            <p className="text-xs text-[#52635D] mt-0.5">
              Active view: <strong>{ROLE_LABELS[session.role].en}</strong>
              {session.assignedLga ? ` · ${session.assignedLga}` : ''}
              {session.assignedWard ? ` / ${session.assignedWard}` : ''}. Regular members and non-super-admins never see this panel.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {presets.map((p) => {
              const active =
                session.role === p.role &&
                session.assignedLga === p.lga &&
                session.assignedWard === p.ward;
              return (
                <button
                  key={p.label}
                  onClick={() => onSwitchPreviewRole(p.role, p.lga, p.ward)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0B5345] bg-[#EAF2EF]'
                      : 'border-[#DCE3E0] bg-white hover:bg-[#F9FBFA]'
                  }`}
                >
                  <div className="text-sm font-bold text-[#0F1E1A]">{p.label}</div>
                  <div className="text-xs text-[#52635D] mt-0.5">{p.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean Reset & Firestore Cleanup */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-3">
        <h3 className="text-base font-bold text-[#0F1E1A]">Clear History &amp; Reset Cache</h3>
        <p className="text-xs text-[#52635D] leading-relaxed">
          Wipes all local session history (financial records, events, notices, complaints, audit logs, and cached browser data) and removes any previously seeded sample notice/event docs from Firestore while preserving your submitted 28 DZPF members and official structure.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onClearHistoryAndCache}
            className="px-4 py-2 bg-[#0B5345] text-white text-sm font-medium rounded-lg hover:bg-[#07382F] cursor-pointer"
          >
            Clear All History &amp; Reset Cache
          </button>
        </div>
        {seedingMessage && <p className="text-xs font-medium text-[#0B5345]">{seedingMessage}</p>}
      </div>

      {/* Offline App & Storage Status */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-2.5 text-xs text-[#52635D]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0F1E1A] flex items-center gap-2">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-[#0B5345]" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#A68608]" />
            )}
            Offline App (PWA) &amp; Local Cache Status
          </h3>
          <span
            className={`px-2.5 py-0.5 rounded-full font-semibold ${
              isOnline ? 'bg-[#EAF2EF] text-[#0B5345]' : 'bg-[#FCF6DE] text-[#856404]'
            }`}
          >
            {isOnline ? 'Online · Synced & Cached' : 'Offline Mode Active'}
          </span>
        </div>
        <p>
          <strong>Service Worker Cache:</strong>{' '}
          {swReady === 'active'
            ? 'Active — App bundle, icons, official DZPF logo, banner, and UI routes are cached locally for offline use.'
            : swReady === 'checking'
            ? 'Checking browser offline worker...'
            : 'Ready on production PWA build (installable via browser Add to Home Screen).'}
        </p>
        <p>
          <strong>Offline Data Coverage:</strong> Members, bank details (masked), ID cards &amp; PNG download/print, finance ledger, approvals, leadership, events, notices, complaints, and audit logs persist in local offline cache + Firestore IndexedDB.
        </p>
        <p>
          <strong>Requires Internet:</strong> First-time Google Sign-In popup and AI text drafting assistant.
        </p>
      </div>

      {/* Security Defaults */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-2 text-xs text-[#52635D]">
        <h3 className="text-base font-bold text-[#0F1E1A] mb-2">Security & Retention Policies</h3>
        <p><strong>Session Timeout:</strong> Configure 30-minute idle timeout in Firebase Identity / custom gateway for admin roles.</p>
        <p><strong>Data Retention:</strong> Pending rejected applications purged after 12 months; immutable financial & audit records retained 7 years per statutory guidance (confirm with legal counsel).</p>
        <p><strong>2FA Requirement:</strong> Enforced for Super Admin, State Admin, and Treasurer before bank/payout approvals.</p>
      </div>
    </div>
  );
}
