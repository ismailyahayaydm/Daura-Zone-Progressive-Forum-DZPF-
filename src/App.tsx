import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, deleteDoc } from 'firebase/firestore';
import {
  LayoutDashboard,
  Users,
  GitBranch,
  Wallet,
  FileText,
  Calendar,
  Bell,
  BellRing,
  ShieldCheck,
  BookOpen,
  Settings,
  Menu,
  X,
  Globe,
  UserPlus,
  CreditCard,
  Plus,
  Megaphone,
  LogIn,
  LogOut,
  Landmark,
  Lock,
  Home,
  Shield,
  User,
  MessageCircle,
  ExternalLink,
  ScrollText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  auth,
  db,
  AuthActionError,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  decideFinanceApprovalDoc,
  ensureUserAccountDoc,
  saveAdminAccountDoc,
  saveAuditLogDoc,
  saveComplaintDoc,
  saveEventDoc,
  saveFinanceApprovalDoc,
  saveFinanceDoc,
  saveLeaderDoc,
  saveMemberAndPrivateDoc,
  saveNoticeDoc,
  savePrivacyRequestDoc,
  saveVaultDocumentDoc,
  subscribeToDzpfLiveCollections,
  toggleAdminAccountDoc,
  updateComplaintStatusDoc,
  updateFinanceStatusDoc,
  updateMemberFieldsDoc,
  updateMemberPrivateInfoDoc,
  updatePrivacyStatusDoc,
} from './lib/firestoreSync.ts';
import type {
  AdminAccount,
  AppSection,
  AuditLogEntry,
  BankAccountMasked,
  ComplaintRecord,
  EventRecord,
  FinanceApprovalRequest,
  FinanceRecord,
  Language,
  LeaderRecord,
  LgaName,
  MemberBankDetails,
  MemberRecord,
  NoticeRecord,
  PrivacyRequestRecord,
  RoleSession,
  UserRole,
  VaultDocument,
} from './lib/types.ts';
import {
  DAURA_LGAS,
  ROLE_LABELS,
  canPerformAction,
  filterMembersByRoleScope,
  formatNgn,
  generateMemberId,
  isAdminRole,
  validateDualApproval,
} from './lib/dzpfUtils.ts';
import { t } from './lib/i18n.ts';
import {
  DZPF_ASSETS,
  DZPF_SOCIAL_LINKS,
  INITIAL_ADMIN_ACCOUNTS,
  INITIAL_APPROVAL_REQUESTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_BANK_ACCOUNT,
  INITIAL_COMPLAINTS,
  INITIAL_DOCUMENTS,
  INITIAL_EVENTS,
  INITIAL_FINANCE,
  INITIAL_LEADERS,
  INITIAL_MEMBERS,
  INITIAL_NOTICES,
  INITIAL_PRIVACY_REQUESTS,
  LGA_BASELINE_COUNTS,
} from './data/dzpfSeed.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { IdCardModal } from './components/IdCardModal.tsx';
import { LeadershipView } from './components/LeadershipView.tsx';
import { MembersView } from './components/MembersView.tsx';
import { FinanceView } from './components/FinanceView.tsx';
import { DocumentsView } from './components/DocumentsView.tsx';
import { AdminSpeechStudioView } from './components/AdminSpeechStudioView.tsx';
import { AdminRequestsHub } from './components/AdminRequestsHub.tsx';
import {
  MemberPortalView,
  type MemberSelfProfileUpdate,
  type NewMemberIdSubmission,
} from './components/MemberPortalView.tsx';
import {
  OfflineIndicator,
  PWAInstallButton,
  PushToggleButton,
  sendLocalPushNotification,
} from './components/PWAAndPush.tsx';
import {
  BlueprintDocsView,
  EventsView,
  NoticesComplaintsView,
  SecurityPrivacyView,
  SettingsView,
} from './components/OperationsViews.tsx';

const PIE_COLORS = ['#0B5345', '#117A65', '#D4AC0D', '#1E8449', '#7D6608', '#52635D'];
const CACHE_KEY_PREFIX = 'dzpf_offline_v3_';

function clearLegacyCaches(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith('dzpf_offline_v1_') || k.startsWith('dzpf_offline_v2_'))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

clearLegacyCaches();

function loadCached<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveCached<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(`${CACHE_KEY_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

const GUEST_SESSION: RoleSession = {
  uid: 'guest-member',
  displayName: 'DZPF Member',
  email: '',
  role: 'member',
  twoFactorEnabled: false,
  isLiveAuth: false,
};

function DzpfApp() {
  const [language, setLanguage] = useState<Language>(() => loadCached('lang', 'en'));
  const [section, setSection] = useState<AppSection>('member_home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & RBAC session state — defaults strictly to least-privilege Member/Guest until live Google Auth verifies an Admin
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authPopupBlocked, setAuthPopupBlocked] = useState(false);
  const [authUnauthorizedDomain, setAuthUnauthorizedDomain] = useState('');
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [authSession, setAuthSession] = useState<RoleSession>(GUEST_SESSION);
  const [superAdminOverride, setSuperAdminOverride] = useState<{
    role: UserRole;
    assignedLga?: LgaName;
    assignedWard?: string;
    label?: string;
  } | null>(null);

  // Domain state (non-sensitive cached locally for offline-first reading; full bank numbers/PINs/OTPs/tokens NEVER stored)
  const [members, setMembers] = useState<MemberRecord[]>(() => {
    const cached = loadCached('members', INITIAL_MEMBERS);
    const seedPhones = new Map(INITIAL_MEMBERS.map((m) => [m.id, m.phone]));
    return cached.map((m) => {
      const seedPhone = seedPhones.get(m.id);
      if ((!m.phone || m.phone === '—') && seedPhone && seedPhone !== '—') {
        return { ...m, phone: seedPhone };
      }
      return m;
    });
  });
  const [leaders, setLeaders] = useState<LeaderRecord[]>(() => {
    const cached = loadCached('leaders', INITIAL_LEADERS);
    const seedPhones = new Map(INITIAL_LEADERS.map((l) => [l.id, l.phone]));
    return cached.map((l) => {
      const seedPhone = seedPhones.get(l.id);
      if ((!l.phone || l.phone === '—') && seedPhone && seedPhone !== '—') {
        return { ...l, phone: seedPhone };
      }
      return l;
    });
  });
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>(() =>
    loadCached('admins', INITIAL_ADMIN_ACCOUNTS)
  );
  const [finance, setFinance] = useState<FinanceRecord[]>(() =>
    loadCached('finance', INITIAL_FINANCE)
  );
  const [bankAccount] = useState<BankAccountMasked>(INITIAL_BANK_ACCOUNT);
  const [approvals, setApprovals] = useState<FinanceApprovalRequest[]>(() =>
    loadCached('approvals', INITIAL_APPROVAL_REQUESTS)
  );
  const [documents, setDocuments] = useState<VaultDocument[]>(() =>
    loadCached('documents', INITIAL_DOCUMENTS)
  );
  const [events, setEvents] = useState<EventRecord[]>(() => loadCached('events', INITIAL_EVENTS));
  const [notices, setNotices] = useState<NoticeRecord[]>(() =>
    loadCached('notices', INITIAL_NOTICES)
  );
  const [complaints, setComplaints] = useState<ComplaintRecord[]>(() =>
    loadCached('complaints', INITIAL_COMPLAINTS)
  );
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequestRecord[]>(() =>
    loadCached('privacyRequests', INITIAL_PRIVACY_REQUESTS)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadCached('auditLogs', INITIAL_AUDIT_LOGS)
  );

  const [idCardMember, setIdCardMember] = useState<MemberRecord | null>(null);
  const [quickOpenAddMember, setQuickOpenAddMember] = useState(false);
  const [quickOpenMemberBankTab, setQuickOpenMemberBankTab] = useState(false);
  const [quickOpenIdApprovalsTab, setQuickOpenIdApprovalsTab] = useState(false);
  const [quickOpenAddFinance, setQuickOpenAddFinance] = useState(false);
  const [payoutMemberTargetId, setPayoutMemberTargetId] = useState('');
  const [seedingMessage, setSeedingMessage] = useState('');
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<{
    id: string;
    title: string;
    detail: string;
    target: AppSection;
  } | null>(null);
  const seenRequestKeysRef = useRef<Set<string> | null>(null);

  const copy = t(language);
  const isTrueSuperAdmin = authSession.isLiveAuth && authSession.role === 'super_admin';
  const session: RoleSession = useMemo(() => {
    if (isTrueSuperAdmin && superAdminOverride) {
      return {
        ...authSession,
        role: superAdminOverride.role,
        assignedLga: superAdminOverride.assignedLga,
        assignedWard: superAdminOverride.assignedWard,
      };
    }
    return authSession;
  }, [authSession, isTrueSuperAdmin, superAdminOverride]);
  const isMemberMode = !isAdminRole(session.role);

  const adminAccountsRef = useRef(adminAccounts);
  useEffect(() => {
    adminAccountsRef.current = adminAccounts;
  }, [adminAccounts]);

  // Persist safe non-sensitive cache for complete offline support
  useEffect(() => saveCached('lang', language), [language]);
  useEffect(() => saveCached('members', members), [members]);
  useEffect(() => saveCached('leaders', leaders), [leaders]);
  useEffect(() => saveCached('admins', adminAccounts), [adminAccounts]);
  useEffect(() => saveCached('finance', finance), [finance]);
  useEffect(() => saveCached('approvals', approvals), [approvals]);
  useEffect(() => saveCached('documents', documents), [documents]);
  useEffect(() => saveCached('events', events), [events]);
  useEffect(() => saveCached('notices', notices), [notices]);
  useEffect(() => saveCached('complaints', complaints), [complaints]);
  useEffect(() => saveCached('privacyRequests', privacyRequests), [privacyRequests]);
  useEffect(() => saveCached('auditLogs', auditLogs), [auditLogs]);

  useEffect(() => {
    testFirestoreConnection().then((state) => {
      if (state === 'connected') setCloudConnected(true);
    });
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const emailLower = (firebaseUser.email || '').toLowerCase();
        const isBootstrapAdmin =
          firebaseUser.emailVerified && emailLower === 'ismailyahaya4real@gmail.com';
        if (firebaseUser.emailVerified) {
          ensureUserAccountDoc(firebaseUser, isBootstrapAdmin).catch(() => {});
        }
        const matchedAdmin = firebaseUser.emailVerified
          ? adminAccountsRef.current.find(
              (a) => a.active && a.email.toLowerCase() === emailLower
            )
          : undefined;
        const resolvedRole: UserRole = isBootstrapAdmin
          ? 'super_admin'
          : matchedAdmin
          ? matchedAdmin.role
          : 'member';
        setAuthSession({
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || firebaseUser.email || 'DZPF User',
          email: firebaseUser.email || '',
          role: resolvedRole,
          assignedLga: matchedAdmin?.assignedLga,
          assignedWard: matchedAdmin?.assignedWard,
          twoFactorEnabled: resolvedRole !== 'member',
          isLiveAuth: true,
        });
        setSuperAdminOverride(null);
        setAuthError('');
        setAuthPopupBlocked(false);
        setAuthUnauthorizedDomain('');
        setSection(resolvedRole === 'member' ? 'member_home' : 'dashboard');
      } else {
        setAuthSession(GUEST_SESSION);
        setSuperAdminOverride(null);
        setSection('member_home');
        seenRequestKeysRef.current = null;
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Real-time Firestore subscriptions across all collections (role-scoped & bounded)
  useEffect(() => {
    if (!authReady || !session.isLiveAuth || !auth.currentUser?.emailVerified) return;
    setCloudSyncError('');
    const mergeById = <T extends { id: string }>(live: T[], seed: T[]): T[] => {
      const liveIds = new Set(live.map((item) => item.id));
      return [...live, ...seed.filter((s) => !liveIds.has(s.id))];
    };
    const unsubs = subscribeToDzpfLiveCollections(session, {
      onMembers: (liveMembers, fromServer) => {
        if (fromServer) setCloudConnected(true);
        setMembers(() => {
          const liveIds = new Set(liveMembers.map((m) => m.id));
          const liveMemberIds = new Set(liveMembers.map((m) => m.memberId));
          const seedKeep = INITIAL_MEMBERS.filter(
            (s) => !liveIds.has(s.id) && !liveMemberIds.has(s.memberId)
          );
          return [...liveMembers, ...seedKeep];
        });
      },
      onLeaders: (liveLeaders) => setLeaders(mergeById(liveLeaders, INITIAL_LEADERS)),
      onFinance: (liveFinance) => setFinance(mergeById(liveFinance, INITIAL_FINANCE)),
      onApprovals: (liveApprovals) => setApprovals(liveApprovals),
      onDocuments: (liveDocs) => setDocuments(mergeById(liveDocs, INITIAL_DOCUMENTS)),
      onEvents: (liveEvents) => setEvents(mergeById(liveEvents, INITIAL_EVENTS)),
      onNotices: (liveNotices) => setNotices(mergeById(liveNotices, INITIAL_NOTICES)),
      onComplaints: (liveComplaints) => setComplaints(liveComplaints),
      onPrivacyRequests: (livePrivacy) => setPrivacyRequests(livePrivacy),
      onAuditLogs: (liveLogs) => setAuditLogs(liveLogs),
      onAdminAccounts: (liveAdmins) => setAdminAccounts(mergeById(liveAdmins, INITIAL_ADMIN_ACCOUNTS)),
      onSyncError: (msg) => setCloudSyncError(msg),
    });
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, session.isLiveAuth, session.uid, session.role, session.assignedLga, session.assignedWard]);

  // Re-evaluate live role if Super Admin updates the admin roster while a user is signed in
  useEffect(() => {
    if (!authSession.isLiveAuth || !authSession.email) return;
    const emailLower = authSession.email.toLowerCase();
    if (emailLower === 'ismailyahaya4real@gmail.com') return;
    const matched = adminAccounts.find((a) => a.active && a.email.toLowerCase() === emailLower);
    const nextRole: UserRole = matched ? matched.role : 'member';
    if (
      nextRole !== authSession.role ||
      matched?.assignedLga !== authSession.assignedLga ||
      matched?.assignedWard !== authSession.assignedWard
    ) {
      setAuthSession((prev) => ({
        ...prev,
        role: nextRole,
        assignedLga: matched?.assignedLga,
        assignedWard: matched?.assignedWard,
      }));
    }
  }, [adminAccounts, authSession.isLiveAuth, authSession.email, authSession.role, authSession.assignedLga, authSession.assignedWard]);

  const handleSignIn = async () => {
    setAuthError('');
    setAuthPopupBlocked(false);
    setAuthUnauthorizedDomain('');
    setCopiedDomain(false);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = err instanceof AuthActionError ? err.code : '';
      setAuthPopupBlocked(
        code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment'
      );
      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        setAuthUnauthorizedDomain(window.location.hostname);
      }
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setAuthPopupBlocked(false);
    setAuthBusy(true);
    setSuperAdminOverride(null);
    setMobileMenuOpen(false);
    try {
      await signOutUser();
      setAuthSession(GUEST_SESSION);
      setSection('member_home');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Enforce strict redirect if any user or role lands on an unauthorized section
  useEffect(() => {
    const memberAllowed: AppSection[] = [
      'member_home',
      'member_profile',
      'member_id_card',
      'member_bank',
      'member_contributions',
      'member_events',
      'notices',
      'documents',
      'member_complaints',
      'member_privacy',
    ];
    if (isMemberMode && !memberAllowed.includes(section)) {
      setSection('member_home');
    } else if (!isMemberMode && section.startsWith('member_')) {
      setSection('dashboard');
    } else if (
      (section === 'invitations' || section === 'ai_speech') &&
      !canPerformAction(session, 'manage_documents')
    ) {
      setSection('dashboard');
    } else if (section === 'finance' && !canPerformAction(session, 'view_finance')) {
      setSection('dashboard');
    } else if (section === 'security' && !canPerformAction(session, 'view_audit_logs')) {
      setSection('dashboard');
    } else if (section === 'settings' && !canPerformAction(session, 'manage_settings')) {
      setSection('dashboard');
    } else if (section === 'docs' && !canPerformAction(session, 'view_audit_logs')) {
      setSection('dashboard');
    }
  }, [isMemberMode, section, session]);

  const appendAudit = (action: string, targetCollection: string, targetId: string, summary: string) => {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      actorUid: session.uid,
      actorName: session.displayName,
      actorRole: session.role,
      action,
      targetCollection,
      targetId,
      summary,
      timestamp: `${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`,
    };
    setAuditLogs((prev) => [entry, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveAuditLogDoc(entry).catch(() => {});
    }
  };

  // Strict RBAC scope filtering across the entire app
  const scopedMembers = useMemo(
    () => filterMembersByRoleScope(members, session),
    [members, session]
  );

  const activeMemberSelf = useMemo(() => {
    if (isTrueSuperAdmin && superAdminOverride?.role === 'member') {
      return (
        members.find((m) => m.email?.toLowerCase() === 'ismailyahaya4real@gmail.com') ||
        members[0] ||
        null
      );
    }
    if (!session.isLiveAuth) {
      return null;
    }
    const emailLower = session.email.toLowerCase();
    return (
      members.find(
        (m) =>
          m.ownerUid === session.uid ||
          (emailLower && m.email?.toLowerCase() === emailLower)
      ) || null
    );
  }, [members, session.uid, session.email, session.isLiveAuth, isTrueSuperAdmin, superAdminOverride]);

  // KPI calculations across all 12 LGAs
  const lgaDistribution = useMemo(() => {
    return DAURA_LGAS.map((lga) => {
      const addedRows = members.filter((m) => m.lga === lga.name).length;
      const baseline = LGA_BASELINE_COUNTS[lga.name] || 0;
      return { name: lga.name, code: lga.code, count: baseline + addedRows };
    });
  }, [members]);

  const totalRegistered = useMemo(
    () => lgaDistribution.reduce((sum, item) => sum + item.count, 0),
    [lgaDistribution]
  );

  const confirmedIncome = useMemo(
    () =>
      finance
        .filter((f) => f.type === 'Income' && f.status === 'Confirmed')
        .reduce((sum, f) => sum + f.amountNgn, 0),
    [finance]
  );

  const upcomingEventsCount = useMemo(
    () => events.filter((e) => e.status === 'Upcoming' || e.status === 'Ongoing').length,
    [events]
  );

  const pendingAppsCount = useMemo(
    () => scopedMembers.filter((m) => m.status === 'Pending').length,
    [scopedMembers]
  );

  const pendingIdApprovalsCount = useMemo(
    () => scopedMembers.filter((m) => m.idCardStatus === 'PendingApproval').length,
    [scopedMembers]
  );

  const pendingBankReviewsCount = useMemo(
    () => scopedMembers.filter((m) => m.bankReviewStatus === 'PendingReview').length,
    [scopedMembers]
  );

  const pendingPaymentReviewsCount = useMemo(
    () =>
      canPerformAction(session, 'view_finance')
        ? approvals.filter((a) => a.status === 'Pending').length +
          finance.filter((f) => f.status === 'PendingProvider' || f.status === 'Disputed').length
        : 0,
    [approvals, finance, session]
  );

  const pendingPrivacyCount = useMemo(
    () => privacyRequests.filter((r) => r.status === 'Open' || r.status === 'InReview').length,
    [privacyRequests]
  );

  const pendingComplaintsCount = useMemo(
    () =>
      canPerformAction(session, 'view_all_complaints')
        ? complaints.filter((c) => c.status === 'Received' || c.status === 'UnderReview').length
        : 0,
    [complaints, session]
  );

  const totalPendingRequests =
    pendingAppsCount +
    pendingIdApprovalsCount +
    pendingBankReviewsCount +
    pendingPaymentReviewsCount +
    pendingPrivacyCount +
    pendingComplaintsCount;

  // Real-time pop-up alert toast whenever a NEW request arrives over Firestore
  useEffect(() => {
    if (isMemberMode || !cloudConnected) return;
    const items: { key: string; title: string; detail: string; target: AppSection }[] = [];
    scopedMembers
      .filter((m) => m.status === 'Pending')
      .forEach((m) =>
        items.push({
          key: `join:${m.id}`,
          title: 'New Join Request',
          detail: `${m.fullName} (${m.lga} / ${m.ward}) requested to join DZPF.`,
          target: 'requests',
        })
      );
    scopedMembers
      .filter((m) => m.idCardStatus === 'PendingApproval')
      .forEach((m) =>
        items.push({
          key: `id:${m.id}`,
          title: 'New ID Card Request',
          detail: `${m.fullName} submitted an official ID card for approval.`,
          target: 'requests',
        })
      );
    scopedMembers
      .filter((m) => m.bankReviewStatus === 'PendingReview')
      .forEach((m) =>
        items.push({
          key: `bank:${m.id}:${m.bankUpdatedAt || ''}`,
          title: 'Bank Details Updated',
          detail: `${m.fullName} submitted receiving bank details for review.`,
          target: 'requests',
        })
      );
    if (canPerformAction(session, 'view_finance')) {
      approvals
        .filter((a) => a.status === 'Pending')
        .forEach((a) =>
          items.push({
            key: `apr:${a.id}`,
            title: 'Payment / Payout Approval Needed',
            detail: a.summary,
            target: 'requests',
          })
        );
      finance
        .filter((f) => f.status === 'PendingProvider' || f.status === 'Disputed')
        .forEach((f) =>
          items.push({
            key: `tx:${f.id}`,
            title: 'Payment Pending Confirmation',
            detail: `${f.payerOrPayee} · ${formatNgn(f.amountNgn)} (${f.status})`,
            target: 'requests',
          })
        );
    }
    privacyRequests
      .filter((r) => r.status === 'Open' || r.status === 'InReview')
      .forEach((r) =>
        items.push({
          key: `prv:${r.id}`,
          title: 'Member Privacy / Data Request',
          detail: `${r.requestType} — ${r.memberName}`,
          target: 'requests',
        })
      );
    if (canPerformAction(session, 'view_all_complaints')) {
      complaints
        .filter((c) => c.status === 'Received' || c.status === 'UnderReview')
        .forEach((c) =>
          items.push({
            key: `cmp:${c.id}`,
            title: 'Confidential Member Report',
            detail: `${c.subject} (${c.lga})`,
            target: 'requests',
          })
        );
    }

    if (seenRequestKeysRef.current === null) {
      seenRequestKeysRef.current = new Set(items.map((i) => i.key));
      return;
    }

    const newlyArrived = items.filter((i) => !seenRequestKeysRef.current!.has(i.key));
    items.forEach((i) => seenRequestKeysRef.current!.add(i.key));
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      setLiveToast({ id: latest.key, title: latest.title, detail: latest.detail, target: latest.target });
      sendLocalPushNotification(`DZPF — ${latest.title}`, latest.detail);
    }
  }, [
    isMemberMode,
    cloudConnected,
    scopedMembers,
    approvals,
    finance,
    privacyRequests,
    complaints,
    session,
  ]);

  const pieData = useMemo(() => {
    const sorted = [...lgaDistribution].sort((a, b) => b.count - a.count);
    const top5 = sorted.slice(0, 5).map((i) => ({ name: i.name, value: i.count }));
    const others = sorted.slice(5).reduce((sum, i) => sum + i.count, 0);
    return [...top5, { name: 'Other 7 LGAs', value: others }];
  }, [lgaDistribution]);

  // Action Handlers (persisted live to Firestore + optimistic UI state)
  const reportSyncFailure = (label: string, err: unknown) => {
    console.error(`Firestore sync error (${label}):`, err);
    setCloudSyncError(`Could not save ${label} to cloud. Please check your internet connection and retry.`);
  };

  const handleAddMember = (newM: Omit<MemberRecord, 'id' | 'history'>) => {
    const created: MemberRecord = {
      ...newM,
      id: `mem-${Date.now()}`,
      ownerUid: newM.ownerUid || (session.role === 'member' ? session.uid : undefined),
      history: [
        {
          date: new Date().toISOString().slice(0, 10),
          note: newM.status === 'Pending' ? 'Application submitted' : 'Registered & activated',
          actor: session.displayName,
        },
      ],
    };
    setMembers((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveMemberAndPrivateDoc(created).catch((err) => reportSyncFailure('member record', err));
    }
    appendAudit('MEMBER_CREATED', 'members', created.memberId, `Registered ${created.fullName} (${created.lga}).`);
  };

  const handleUpdateMemberStatus = (
    memberDocId: string,
    status: MemberRecord['status'],
    reason?: string
  ) => {
    const target = members.find((m) => m.id === memberDocId);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId
          ? {
              ...m,
              status,
              suspensionReason: status === 'Suspended' ? reason : m.suspensionReason,
              history: [
                {
                  date: new Date().toISOString().slice(0, 10),
                  note: reason ? `${status}: ${reason}` : `Status updated to ${status}`,
                  actor: session.displayName,
                },
                ...m.history,
              ],
            }
          : m
      )
    );
    if (auth.currentUser?.emailVerified && target) {
      updateMemberFieldsDoc(memberDocId, {
        status,
        ...(status === 'Suspended' && reason ? { suspensionReason: reason.slice(0, 300) } : {}),
      }).catch((err) => reportSyncFailure('member status', err));
    }
    appendAudit('MEMBER_STATUS_CHANGED', 'members', memberDocId, `Updated status to ${status}${reason ? ` (${reason})` : ''}.`);
  };

  const handleUpdateMemberBankDetails = (memberDocId: string, details: MemberBankDetails) => {
    const today = new Date().toISOString().slice(0, 10);
    const nextReviewStatus: MemberRecord['bankReviewStatus'] = isMemberMode
      ? 'PendingReview'
      : 'Verified';
    const target = members.find((m) => m.id === memberDocId);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId
          ? {
              ...m,
              bankDetails: details,
              bankReviewStatus: nextReviewStatus,
              bankUpdatedAt: today,
              history: [
                {
                  date: today,
                  note: `Updated masked bank details (${details.bankName} ${details.accountNumberMasked}) with consent.`,
                  actor: session.displayName,
                },
                ...m.history,
              ],
            }
          : m
      )
    );
    if (auth.currentUser?.emailVerified && target) {
      updateMemberPrivateInfoDoc(target, { bankDetails: details })
        .then(() =>
          updateMemberFieldsDoc(memberDocId, {
            bankReviewStatus: nextReviewStatus,
            bankUpdatedAt: today,
          })
        )
        .catch((err) => reportSyncFailure('bank details', err));
    }
    appendAudit(
      'MEMBER_BANK_UPDATED',
      'members/private',
      memberDocId,
      `Updated consented receiving bank (${details.bankName} ${details.accountNumberMasked}).`
    );
  };

  const handleVerifyMemberBank = (memberDocId: string) => {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId ? { ...m, bankReviewStatus: 'Verified' } : m
      )
    );
    if (auth.currentUser?.emailVerified) {
      updateMemberFieldsDoc(memberDocId, { bankReviewStatus: 'Verified' }).catch((err) =>
        reportSyncFailure('bank verification', err)
      );
    }
    appendAudit('MEMBER_BANK_VERIFIED', 'members', memberDocId, 'Admin verified member bank details.');
  };

  const handleUpdateOwnProfile = (memberDocId: string, updates: MemberSelfProfileUpdate) => {
    const target = members.find((m) => m.id === memberDocId);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId
          ? {
              ...m,
              phone: updates.phone,
              occupation: updates.occupation,
              community: updates.community,
              photoConsent: updates.photoConsent,
              photoUrl: updates.photoUrl ?? m.photoUrl,
              history: [
                {
                  date: new Date().toISOString().slice(0, 10),
                  note: 'Member updated own profile details (contact / occupation / photo / consent).',
                  actor: session.displayName,
                },
                ...m.history,
              ],
            }
          : m
      )
    );
    if (auth.currentUser?.emailVerified && target) {
      updateMemberFieldsDoc(memberDocId, {
        occupation: updates.occupation.slice(0, 100),
        community: updates.community.slice(0, 100),
        photoConsent: updates.photoConsent,
        ...(updates.photoUrl && updates.photoUrl.length <= 98000 ? { photoUrl: updates.photoUrl } : {}),
      }).catch((err) => reportSyncFailure('profile update', err));
      updateMemberPrivateInfoDoc(target, { phone: updates.phone }).catch(() => {});
    }
    appendAudit(
      'MEMBER_PROFILE_UPDATED',
      'members',
      memberDocId,
      `Member updated own profile details.`
    );
  };

  const handleRequestIdCard = (memberDocId: string, photoUrl?: string, photoConsent?: boolean) => {
    const today = new Date().toISOString().slice(0, 10);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId
          ? {
              ...m,
              photoUrl: photoUrl ?? m.photoUrl,
              photoConsent: typeof photoConsent === 'boolean' ? photoConsent : m.photoConsent,
              idCardStatus: 'PendingApproval',
              idCardRequestedAt: today,
              idCardRejectionReason: undefined,
              history: [
                {
                  date: today,
                  note: 'Submitted Digital ID Card with photo & details for Admin approval.',
                  actor: session.displayName,
                },
                ...m.history,
              ],
            }
          : m
      )
    );
    if (auth.currentUser?.emailVerified) {
      updateMemberFieldsDoc(memberDocId, {
        idCardStatus: 'PendingApproval',
        idCardRequestedAt: today,
        ...(photoUrl && photoUrl.length <= 98000 ? { photoUrl } : {}),
        ...(typeof photoConsent === 'boolean' ? { photoConsent } : {}),
      }).catch((err) => reportSyncFailure('ID card request', err));
    }
    appendAudit(
      'ID_CARD_REQUESTED',
      'members',
      memberDocId,
      `Member requested official Digital ID Card approval.`
    );
  };

  const handleRegisterAndRequestIdCard = (payload: NewMemberIdSubmission) => {
    const today = new Date().toISOString().slice(0, 10);
    const maxSeq = members.reduce((max, m) => {
      const match = m.memberId.match(/\/(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return num > max ? num : max;
    }, members.length);
    const memberId = generateMemberId(payload.lga, maxSeq + 1);
    const created: MemberRecord = {
      id: `mem-${Date.now()}`,
      memberId,
      ownerUid: session.uid,
      fullName: payload.fullName,
      gender: payload.gender,
      ageGroup: payload.ageGroup,
      lga: payload.lga,
      ward: payload.ward,
      community: payload.community,
      occupation: payload.occupation,
      roleTitle: payload.roleTitle,
      membershipDate: today,
      status: 'Pending',
      phone: payload.phone,
      email: session.email || undefined,
      ninLast4: 'Not provided',
      photoUrl: payload.photoUrl,
      photoConsent: payload.photoConsent,
      dataConsent: true,
      idCardStatus: 'PendingApproval',
      idCardRequestedAt: today,
      history: [
        {
          date: today,
          note: 'Submitted membership profile and Digital ID Card request for Admin approval.',
          actor: session.displayName,
        },
      ],
    };
    setMembers((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveMemberAndPrivateDoc(created).catch((err) =>
        reportSyncFailure('membership & ID card request', err)
      );
    } else {
      setCloudSyncError('Please sign in with Google first so your join request reaches DZPF Admin.');
    }
    appendAudit(
      'MEMBER_CREATED_ID_REQUESTED',
      'members',
      created.memberId,
      `Registered ${created.fullName} (${created.lga}) and requested Digital ID Card approval.`
    );
  };

  const handleDecideIdCard = (
    memberDocId: string,
    decision: 'Approved' | 'Rejected',
    reason?: string
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const target = members.find((m) => m.id === memberDocId);
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberDocId
          ? {
              ...m,
              idCardStatus: decision,
              idCardApprovedBy: decision === 'Approved' ? session.displayName : undefined,
              idCardApprovedAt: decision === 'Approved' ? today : undefined,
              idCardRejectionReason: decision === 'Rejected' ? reason : undefined,
              history: [
                {
                  date: today,
                  note:
                    decision === 'Approved'
                      ? `Digital ID Card approved for phone download & print by ${session.displayName}.`
                      : `Digital ID Card request declined${reason ? `: ${reason}` : '.'}`,
                  actor: session.displayName,
                },
                ...m.history,
              ],
            }
          : m
      )
    );
    if (auth.currentUser?.emailVerified) {
      updateMemberFieldsDoc(memberDocId, {
        idCardStatus: decision,
        ...(decision === 'Approved'
          ? { idCardApprovedBy: session.displayName, idCardApprovedAt: today }
          : { idCardRejectionReason: (reason || '').slice(0, 300) }),
      }).catch((err) => reportSyncFailure('ID card decision', err));
    }
    appendAudit(
      `ID_CARD_${decision.toUpperCase()}`,
      'members',
      memberDocId,
      `${decision} Digital ID Card for ${target?.fullName || memberDocId}${reason ? ` (${reason})` : ''}.`
    );
    if (decision === 'Approved' && target) {
      sendLocalPushNotification(
        'DZPF ID Card Approved',
        `${target.fullName}'s official DZPF ID card is now approved for phone download & printing.`
      );
    }
  };

  const handleAddAdmin = (admin: Omit<AdminAccount, 'id' | 'addedAt'>) => {
    const created: AdminAccount = {
      ...admin,
      id: `adm-${Date.now()}`,
      addedAt: new Date().toISOString().slice(0, 10),
    };
    setAdminAccounts((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveAdminAccountDoc(created.id, admin).catch((err) => reportSyncFailure('admin account', err));
    }
    appendAudit('ADMIN_ADDED', 'users', created.id, `Added ${created.fullName} as ${created.role}.`);
  };

  const handleToggleAdminActive = (id: string) => {
    const existing = adminAccounts.find((a) => a.id === id);
    const nextActive = existing ? !existing.active : false;
    setAdminAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a))
    );
    if (auth.currentUser?.emailVerified && existing) {
      toggleAdminAccountDoc(id, nextActive).catch((err) => reportSyncFailure('admin status', err));
    }
    appendAudit('ADMIN_STATUS_TOGGLED', 'users', id, 'Toggled admin account active status.');
  };

  const handleAddLeader = (leader: Omit<LeaderRecord, 'id'>) => {
    const created: LeaderRecord = { ...leader, id: `ld-${Date.now()}` };
    setLeaders((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveLeaderDoc(created).catch((err) => reportSyncFailure('leader record', err));
    }
    appendAudit('LEADER_ADDED', 'leaders', created.id, `Added ${created.fullName} as ${created.position}.`);
  };

  const handleAddFinance = (tx: Omit<FinanceRecord, 'id'>) => {
    const created: FinanceRecord = { ...tx, id: `tx-${Date.now()}` };
    setFinance((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveFinanceDoc(created, session.uid).catch((err) => reportSyncFailure('finance entry', err));
    }
    appendAudit('FINANCE_RECORDED', 'finance', created.receiptNo, `Recorded ${created.type} of ${formatNgn(created.amountNgn)}.`);
  };

  const handleUpdateTxStatus = (txId: string, status: FinanceRecord['status']) => {
    setFinance((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, status, approvedBy: session.displayName } : tx))
    );
    if (auth.currentUser?.emailVerified) {
      updateFinanceStatusDoc(txId, status, session.displayName).catch((err) =>
        reportSyncFailure('payment status', err)
      );
    }
    appendAudit('FINANCE_STATUS_UPDATED', 'finance', txId, `Updated payment status to ${status}.`);
    if (status === 'Confirmed') {
      sendLocalPushNotification('DZPF Payment Confirmed', `Transaction ${txId} has been verified and confirmed.`);
    }
  };

  const handleProposeBankUpdate = (
    summary: string,
    requestType: FinanceApprovalRequest['requestType'],
    amountNgn?: number,
    payoutMeta?: {
      recipientMemberId: string;
      recipientMemberName: string;
      recipientBankMasked: string;
    }
  ) => {
    const req: FinanceApprovalRequest = {
      id: `apr-${Date.now()}`,
      requestType,
      summary,
      amountNgn,
      recipientMemberId: payoutMeta?.recipientMemberId,
      recipientMemberName: payoutMeta?.recipientMemberName,
      recipientBankMasked: payoutMeta?.recipientBankMasked,
      proposedByUid: session.uid,
      proposedByName: session.displayName,
      twoFactorConfirmed: true,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    setApprovals((prev) => [req, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveFinanceApprovalDoc(req).catch((err) => reportSyncFailure('approval proposal', err));
    }
    appendAudit('FINANCE_PROPOSAL_CREATED', 'financeApprovalRequests', req.id, summary);
  };

  const handleDecideApproval = (
    reqId: string,
    decision: 'Approved' | 'Rejected',
    twoFactorConfirmed: boolean
  ) => {
    const target = approvals.find((a) => a.id === reqId);
    if (!target) return { allowed: false, reason: 'Request not found.' };
    if (decision === 'Approved') {
      const check = validateDualApproval(target, session.uid, twoFactorConfirmed);
      if (!check.allowed) return check;
    }
    setApprovals((prev) =>
      prev.map((a) =>
        a.id === reqId
          ? {
              ...a,
              status: decision,
              approverUid: session.uid,
              approverName: session.displayName,
              twoFactorConfirmed,
            }
          : a
      )
    );
    if (auth.currentUser?.emailVerified) {
      decideFinanceApprovalDoc(reqId, decision, session.uid, session.displayName, twoFactorConfirmed).catch(
        (err) => reportSyncFailure('dual approval decision', err)
      );
    }
    appendAudit(
      `DUAL_APPROVAL_${decision.toUpperCase()}`,
      'financeApprovalRequests',
      reqId,
      `${decision} request by second approver (${session.displayName}).`
    );
    if (decision === 'Approved' && target.requestType === 'MemberPayout') {
      sendLocalPushNotification(
        'DZPF Payout Approved',
        `${target.recipientMemberName || 'Member'} payout (${target.amountNgn ? formatNgn(target.amountNgn) : ''}) passed dual approval and awaits payment provider confirmation.`
      );
    }
    return { allowed: true };
  };

  const handleAddDocument = (newDoc: Omit<VaultDocument, 'id' | 'createdAt' | 'version'>) => {
    const created: VaultDocument = {
      ...newDoc,
      id: `doc-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      version: 1,
    };
    setDocuments((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveVaultDocumentDoc(created, session.uid).catch((err) => reportSyncFailure('document', err));
    }
    appendAudit('DOCUMENT_APPROVED', 'documents', created.refNumber, `Saved approved ${created.docType}: ${created.title}.`);
  };

  const handleAddEvent = (ev: Omit<EventRecord, 'id' | 'attendance'>) => {
    const created: EventRecord = { ...ev, id: `evt-${Date.now()}`, attendance: {} };
    setEvents((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveEventDoc(created, session.uid).catch((err) => reportSyncFailure('event', err));
    }
    appendAudit('EVENT_SCHEDULED', 'events', created.id, `Scheduled ${created.title} (${created.lga}).`);
  };

  const handleToggleAttendance = (
    eventId: string,
    memberDocId: string,
    state: 'Present' | 'Absent' | 'Excused'
  ) => {
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? { ...ev, attendance: { ...ev.attendance, [memberDocId]: state } }
          : ev
      )
    );
  };

  const handleAddNotice = (n: Omit<NoticeRecord, 'id' | 'createdAt' | 'author'>) => {
    const created: NoticeRecord = {
      ...n,
      id: `ntc-${Date.now()}`,
      author: session.displayName,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setNotices((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveNoticeDoc(created, session.uid).catch((err) => reportSyncFailure('notice', err));
    }
    appendAudit('NOTICE_PUBLISHED', 'notices', created.id, `Published notice to ${created.scopeLga}: ${created.title}.`);
    sendLocalPushNotification(`DZPF Notice — ${created.scopeLga}`, created.title);
  };

  const handleAddComplaint = (
    c: Omit<ComplaintRecord, 'id' | 'caseRef' | 'createdAt' | 'status' | 'reporterUid' | 'reporterLabel'>
  ) => {
    const created: ComplaintRecord = {
      ...c,
      id: `cmp-${Date.now()}`,
      caseRef: `DZPF-CMP-2026-${String(complaints.length + 1).padStart(3, '0')}`,
      reporterUid: session.uid,
      reporterLabel: 'Confidential Reporter (Redacted)',
      status: 'Received',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setComplaints((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      saveComplaintDoc(created).catch((err) => reportSyncFailure('confidential report', err));
    }
    appendAudit('COMPLAINT_FILED', 'complaints', created.caseRef, 'Confidential report filed (body redacted from audit log).');
  };

  const handleUpdateComplaintStatus = (id: string, status: ComplaintRecord['status']) => {
    setComplaints((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
    if (auth.currentUser?.emailVerified) {
      updateComplaintStatusDoc(id, status).catch((err) => reportSyncFailure('complaint status', err));
    }
    appendAudit('COMPLAINT_STATUS_UPDATED', 'complaints', id, `Updated confidential case status to ${status}.`);
  };

  const handleSubmitPrivacyRequest = (
    req: Omit<PrivacyRequestRecord, 'id' | 'createdAt' | 'status'>
  ) => {
    const created: PrivacyRequestRecord = {
      ...req,
      id: `prv-${Date.now()}`,
      status: 'Open',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setPrivacyRequests((prev) => [created, ...prev]);
    if (auth.currentUser?.emailVerified) {
      savePrivacyRequestDoc(created).catch((err) => reportSyncFailure('privacy request', err));
    }
    appendAudit('PRIVACY_REQUEST_CREATED', 'privacyRequests', created.id, `${req.requestType} request for ${req.memberId}.`);
  };

  const handleUpdatePrivacyStatus = (id: string, status: PrivacyRequestRecord['status']) => {
    setPrivacyRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    if (auth.currentUser?.emailVerified) {
      updatePrivacyStatusDoc(id, status).catch((err) => reportSyncFailure('privacy status', err));
    }
    appendAudit('PRIVACY_REQUEST_UPDATED', 'privacyRequests', id, `Updated status to ${status}.`);
  };

  const handleClearHistoryAndCache = async () => {
    setSeedingMessage('Clearing history and cached records...');
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('dzpf_offline_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage access errors
    }

    setMembers(INITIAL_MEMBERS);
    setLeaders(INITIAL_LEADERS);
    setAdminAccounts(INITIAL_ADMIN_ACCOUNTS);
    setFinance(INITIAL_FINANCE);
    setApprovals(INITIAL_APPROVAL_REQUESTS);
    setDocuments(INITIAL_DOCUMENTS);
    setEvents(INITIAL_EVENTS);
    setNotices(INITIAL_NOTICES);
    setComplaints(INITIAL_COMPLAINTS);
    setPrivacyRequests(INITIAL_PRIVACY_REQUESTS);
    setAuditLogs(INITIAL_AUDIT_LOGS);

    if (auth.currentUser && isTrueSuperAdmin) {
      try {
        await deleteDoc(doc(db, 'notices', 'seed-welcome'));
        await deleteDoc(doc(db, 'events', 'seed-summit-2027'));
      } catch {
        // Ignore if sample docs were never created
      }
    }

    setSeedingMessage('All history, financial records, unsubmitted sample names, and cached entries have been cleared.');
  };

  // STRICT SEPARATION: Members NEVER see admin items, treasury, leadership editor, audit logs, or settings!
  const navItems: { id: AppSection; label: string; icon: typeof LayoutDashboard; group?: 'admin' }[] = useMemo(() => {
    if (isMemberMode) {
      return [
        { id: 'member_home', label: language === 'ha' ? 'Shafina' : 'My Portal', icon: Home },
        { id: 'member_profile', label: language === 'ha' ? 'Bayanaina' : 'My Profile', icon: User },
        { id: 'member_id_card', label: language === 'ha' ? 'Katin Shaida (ID)' : 'My ID Card', icon: CreditCard },
        { id: 'member_bank', label: language === 'ha' ? 'Bayanin Bankina' : 'My Bank Details', icon: Landmark },
        { id: 'member_contributions', label: language === 'ha' ? 'Biya da Tallafi' : 'Dues & Payouts', icon: Wallet },
        { id: 'member_events', label: language === 'ha' ? 'Taruka Masu Zuwa' : 'Events & Meetings', icon: Calendar },
        { id: 'notices', label: copy.nav.notices, icon: Bell },
        { id: 'documents', label: language === 'ha' ? 'Kundin Tsarin Mulki' : 'Documents', icon: FileText },
        { id: 'member_complaints', label: language === 'ha' ? 'Ƙorafi na Sirri' : 'Confidential Report', icon: Lock },
        { id: 'member_privacy', label: language === 'ha' ? 'Sirri da Yarjejeniya' : 'Privacy & Consent', icon: Shield },
      ];
    }

    const items: { id: AppSection; label: string; icon: typeof LayoutDashboard; group?: 'admin' }[] = [
      { id: 'dashboard', label: copy.nav.dashboard, icon: LayoutDashboard },
      {
        id: 'requests',
        label: language === 'ha' ? 'Buƙatu & Sanarwa' : 'Requests & Alerts',
        icon: BellRing,
      },
      { id: 'leadership', label: copy.nav.leadership, icon: GitBranch },
      { id: 'members', label: copy.nav.members, icon: Users },
    ];
    if (canPerformAction(session, 'view_finance')) {
      items.push({ id: 'finance', label: copy.nav.finance, icon: Wallet });
    }
    items.push({ id: 'documents', label: copy.nav.documents, icon: FileText });
    items.push({ id: 'events', label: copy.nav.events, icon: Calendar });
    items.push({ id: 'notices', label: copy.nav.notices, icon: Bell });

    // Strictly Admin-only tools gated by role permissions
    if (canPerformAction(session, 'manage_documents')) {
      items.push({
        id: 'invitations',
        label: language === 'ha' ? 'Wasikar Ziyara (VIP)' : 'VIP Visit Invitations',
        icon: Landmark,
        group: 'admin',
      });
      items.push({
        id: 'ai_speech',
        label: copy.nav.aiSpeech,
        icon: ScrollText,
        group: 'admin',
      });
    }
    if (canPerformAction(session, 'view_audit_logs')) {
      items.push({ id: 'security', label: copy.nav.security, icon: ShieldCheck, group: 'admin' });
      items.push({ id: 'docs', label: copy.nav.docs, icon: BookOpen, group: 'admin' });
    }
    if (canPerformAction(session, 'manage_settings')) {
      items.push({ id: 'settings', label: copy.nav.settings, icon: Settings, group: 'admin' });
    }
    return items;
  }, [isMemberMode, language, copy.nav, session]);

  const handleNavClick = (id: AppSection) => {
    setSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F5] text-[#0F1E1A]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B5345] text-white border-r border-[#07382F]">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <img
            src={DZPF_ASSETS.logo}
            alt="DZPF Official Logo"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-full object-cover bg-white p-0.5 shrink-0 shadow-sm"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-base tracking-tight truncate">
              {isMemberMode ? 'DZPF Portal' : 'DZPF Executive'}
            </div>
            <div className="text-[11px] text-[#FCF6DE]/90 truncate">Daura Zone · 12 LGAs</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = section === item.id;
            const showAdminHeader =
              !isMemberMode && item.group === 'admin' && navItems[idx - 1]?.group !== 'admin';
            return (
              <div key={item.id}>
                {showAdminHeader && (
                  <div className="pt-3 pb-1.5 px-3 mt-2 border-t border-white/10 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCF6DE]/75">
                    {language === 'ha' ? 'Gudanarwa' : 'Administration'}
                  </div>
                )}
                <button
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/15 text-[#FCF6DE]'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {item.id === 'requests' && totalPendingRequests > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#D4AC0D] text-[#07382F] rounded-full font-mono">
                      {totalPendingRequests}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs space-y-2">
          <div className="flex items-center gap-2.5">
            <img
              src={DZPF_ASSETS.logo}
              alt="Account emblem"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="font-semibold text-white truncate">
                {activeMemberSelf?.fullName || session.displayName}
              </div>
              <div className="text-[#FCF6DE]/80 truncate text-[11px]">
                {isMemberMode
                  ? activeMemberSelf?.memberId || (session.isLiveAuth ? session.email : 'Daura Zone Portal')
                  : ROLE_LABELS[session.role][language]}
              </div>
            </div>
          </div>

          <button
            onClick={() => (session.isLiveAuth ? handleSignOut() : handleSignIn())}
            disabled={authBusy}
            className="w-full mt-1 inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#D4AC0D] text-[#07382F] font-semibold rounded-lg hover:bg-[#c29d0c] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {session.isLiveAuth ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
            {authBusy
              ? 'Please wait...'
              : session.isLiveAuth
              ? copy.actions.signOut
              : copy.actions.signIn}
          </button>

          {/* Return control visible ONLY to verified live Super Admin when testing a view */}
          {isTrueSuperAdmin && superAdminOverride && (
            <button
              type="button"
              onClick={() => {
                setSuperAdminOverride(null);
                setSection('dashboard');
              }}
              className="w-full text-[11px] text-[#FCF6DE]/90 hover:text-[#FCF6DE] underline underline-offset-2 pt-1 cursor-pointer"
            >
              Return to Super Admin
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#0B5345] text-white flex flex-col z-10">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <img
                  src={DZPF_ASSETS.logo}
                  alt="DZPF Official Logo"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover bg-white"
                />
                <span className="font-display font-bold">
                  {isMemberMode ? 'DZPF Portal' : 'DZPF Executive'}
                </span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-white/80">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const showAdminHeader =
                  !isMemberMode && item.group === 'admin' && navItems[idx - 1]?.group !== 'admin';
                return (
                  <div key={item.id}>
                    {showAdminHeader && (
                      <div className="pt-3 pb-1.5 px-3 mt-2 border-t border-white/10 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCF6DE]/75">
                        {language === 'ha' ? 'Gudanarwa' : 'Administration'}
                      </div>
                    )}
                    <button
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        section === item.id ? 'bg-white/15 text-[#FCF6DE]' : 'text-white/85'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.id === 'requests' && totalPendingRequests > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#D4AC0D] text-[#07382F] rounded-full font-mono">
                          {totalPendingRequests}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <button
                onClick={() => (session.isLiveAuth ? handleSignOut() : handleSignIn())}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#D4AC0D] text-[#07382F] font-semibold rounded-lg text-xs disabled:opacity-60 cursor-pointer"
              >
                {session.isLiveAuth ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                {authBusy
                  ? 'Please wait...'
                  : session.isLiveAuth
                  ? copy.actions.signOut
                  : copy.actions.signIn}
              </button>
              {isTrueSuperAdmin && superAdminOverride && (
                <button
                  type="button"
                  onClick={() => {
                    setSuperAdminOverride(null);
                    setMobileMenuOpen(false);
                    setSection('dashboard');
                  }}
                  className="w-full text-[11px] text-[#FCF6DE]/90 underline underline-offset-2 cursor-pointer"
                >
                  Return to Super Admin
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-[#DCE3E0] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-[#0F1E1A] hover:bg-[#F4F6F5]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={DZPF_ASSETS.logo}
              alt="DZPF Logo"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#DCE3E0] shrink-0 lg:hidden"
            />
            <div className="font-display font-bold text-[#0B5345] text-base truncate whitespace-nowrap">
              {navItems.find((i) => i.id === section)?.label || 'DZPF Portal'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isMemberMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((prev) => !prev)}
                  aria-label="Member requests and alerts"
                  className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
                    totalPendingRequests > 0
                      ? 'bg-[#FCF6DE] border-[#D4AC0D] text-[#07382F]'
                      : 'bg-white border-[#DCE3E0] text-[#0B5345] hover:bg-[#F4F6F5]'
                  }`}
                >
                  <BellRing className="w-4 h-4" />
                  {totalPendingRequests > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center font-mono">
                      {totalPendingRequests > 99 ? '99+' : totalPendingRequests}
                    </span>
                  )}
                </button>
                {bellOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-black/25 sm:bg-transparent"
                      onClick={() => setBellOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="dialog"
                      aria-label="Pending member requests"
                      className="fixed left-1/2 -translate-x-1/2 top-[4.5rem] w-[calc(100vw-2rem)] max-w-sm max-h-[calc(100vh-6rem)] overflow-y-auto sm:absolute sm:left-auto sm:translate-x-0 sm:top-full sm:right-0 sm:mt-2 sm:w-80 bg-white border border-[#DCE3E0] rounded-xl shadow-2xl z-50 text-xs"
                    >
                      <div className="sticky top-0 px-4 py-3 bg-[#0B5345] text-white flex items-center justify-between">
                      <span className="font-bold">Pending Requests ({totalPendingRequests})</span>
                      <button
                        type="button"
                        onClick={() => setBellOpen(false)}
                        className="text-white/80 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="divide-y divide-[#DCE3E0]">
                      {[
                        { label: 'Join Requests', count: pendingAppsCount },
                        { label: 'ID Card Approvals', count: pendingIdApprovalsCount },
                        { label: 'Bank Details Reviews', count: pendingBankReviewsCount },
                        { label: 'Payment / Payout Reviews', count: pendingPaymentReviewsCount, hide: !canPerformAction(session, 'view_finance') },
                        { label: 'Privacy / Data Requests', count: pendingPrivacyCount },
                        { label: 'Confidential Reports', count: pendingComplaintsCount, hide: !canPerformAction(session, 'view_all_complaints') },
                      ]
                        .filter((r) => !r.hide)
                        .map((row) => (
                          <button
                            key={row.label}
                            type="button"
                            onClick={() => {
                              setBellOpen(false);
                              setSection('requests');
                            }}
                            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-[#F4F6F5] cursor-pointer"
                          >
                            <span className="font-medium text-[#0F1E1A]">{row.label}</span>
                            <span
                              className={`font-mono font-bold px-2 py-0.5 rounded ${
                                row.count > 0
                                  ? 'bg-[#FCF6DE] text-[#07382F] border border-[#D4AC0D]'
                                  : 'bg-[#F4F6F5] text-[#52635D]'
                              }`}
                            >
                              {row.count}
                            </span>
                          </button>
                        ))}
                    </div>
                    <div className="p-2.5 bg-[#F6FAF8] border-t border-[#DCE3E0]">
                      <button
                        type="button"
                        onClick={() => {
                          setBellOpen(false);
                          setSection('requests');
                        }}
                        className="w-full py-2 bg-[#0B5345] text-white font-bold rounded-lg hover:bg-[#07382F] cursor-pointer"
                      >
                        Open Requests &amp; Alerts Inbox →
                      </button>
                    </div>
                    </div>
                  </>
                )}
              </div>
            )}
            <PushToggleButton language={language} />
            <PWAInstallButton language={language} compact />
            <button
              onClick={() => setLanguage((prev) => (prev === 'en' ? 'ha' : 'en'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#DCE3E0] rounded-lg text-[#0F1E1A] hover:bg-[#F4F6F5] whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#0B5345]" />
              {language === 'en' ? 'HA' : 'EN'}
            </button>
            <button
              onClick={() => (session.isLiveAuth ? handleSignOut() : handleSignIn())}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#D4AC0D] text-[#07382F] rounded-lg hover:bg-[#c29d0c] disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {session.isLiveAuth ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {authBusy
                  ? 'Please wait...'
                  : session.isLiveAuth
                  ? copy.actions.signOut
                  : copy.actions.signIn}
              </span>
            </button>
          </div>
        </header>

        {/* Auth feedback banner (shown clearly if sign-in popup is blocked or domain needs authorization) */}
        {authError && (
          <div className="no-print bg-red-50 border-b border-red-200 px-4 sm:px-6 py-2.5 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <span>{authError}</span>
              {authUnauthorizedDomain && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono bg-white border border-red-200 px-2 py-0.5 rounded text-[#0F1E1A]">
                    {authUnauthorizedDomain}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(authUnauthorizedDomain);
                      setCopiedDomain(true);
                      setTimeout(() => setCopiedDomain(false), 2500);
                    }}
                    className="font-semibold text-[#0B5345] underline underline-offset-2 cursor-pointer"
                  >
                    {copiedDomain ? 'Copied!' : 'Copy Domain'}
                  </button>
                  <a
                    href="https://console.firebase.google.com/project/gen-lang-client-0800771323/authentication/settings"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#0B5345] underline underline-offset-2"
                  >
                    Open Firebase Authorized Domains →
                  </a>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              {authPopupBlocked && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#0B5345] underline underline-offset-2 whitespace-nowrap"
                >
                  Open App in New Tab to Sign In →
                </a>
              )}
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="font-semibold text-[#0B5345] hover:underline cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setAuthPopupBlocked(false);
                  setAuthUnauthorizedDomain('');
                }}
                className="font-semibold text-red-700 hover:text-red-900 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Live Cloud Sync Error Banner */}
        {cloudSyncError && (
          <div className="no-print bg-amber-50 border-b border-amber-300 px-4 sm:px-6 py-2 text-xs text-amber-900 flex items-center justify-between gap-3">
            <span>{cloudSyncError}</span>
            <button
              type="button"
              onClick={() => setCloudSyncError('')}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Return bar visible ONLY to verified live Super Admin when testing another view */}
        {isTrueSuperAdmin && superAdminOverride && (
          <div className="no-print bg-[#EAF2EF] border-b border-[#0B5345]/25 px-4 sm:px-6 py-2 text-xs text-[#0B5345] flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Viewing as: <strong>{superAdminOverride.label || ROLE_LABELS[session.role].en}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setSuperAdminOverride(null);
                setSection('dashboard');
              }}
              className="font-bold text-[#0B5345] underline underline-offset-2 whitespace-nowrap cursor-pointer"
            >
              Return to Super Admin
            </button>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {!authReady ? (
            <div className="py-16 text-center text-sm text-[#52635D]">Loading portal...</div>
          ) : isMemberMode && section === 'documents' ? (
            <DocumentsView
              key="member-docs-readonly"
              documents={documents}
              members={activeMemberSelf ? [activeMemberSelf] : []}
              session={session}
              language={language}
              initialTab="constitution"
              onAddDocument={handleAddDocument}
              onBack={() => setSection('member_home')}
            />
          ) : isMemberMode ? (
            <MemberPortalView
              section={section}
              member={activeMemberSelf}
              session={session}
              language={language}
              notices={notices}
              documents={documents}
              events={events}
              ownContributions={finance.filter(
                (f) =>
                  f.type === 'Income' &&
                  activeMemberSelf &&
                  (f.payerOrPayee.toLowerCase() === activeMemberSelf.fullName.toLowerCase() ||
                    f.purpose.includes(activeMemberSelf.memberId))
              )}
              payoutRequests={approvals}
              ownComplaints={complaints.filter((c) => c.reporterUid === session.uid)}
              onNavigate={(next) => setSection(next)}
              onViewIdCard={(m) => setIdCardMember(m)}
              onUpdateBankDetails={handleUpdateMemberBankDetails}
              onUpdateOwnProfile={handleUpdateOwnProfile}
              onRequestIdCard={handleRequestIdCard}
              onRegisterAndRequestIdCard={handleRegisterAndRequestIdCard}
              onAddComplaint={handleAddComplaint}
              onSubmitPrivacyRequest={handleSubmitPrivacyRequest}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          ) : (
            <>
              {section === 'dashboard' && (
                <div className="space-y-6">
                  {/* Institutional Hero Cover Banner with New Official Logo */}
                  <div className="relative overflow-hidden rounded-xl border border-[#DCE3E0] bg-[#0B5345] min-h-[220px] flex items-end">
                    <img
                      src={DZPF_ASSETS.heroBanner}
                      alt="Daura Zone Progressive Forum official cover banner"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-70"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#07382F]/95 via-[#0B5345]/65 to-[#0B5345]/25" />
                    <div className="relative p-6 sm:p-8 w-full flex flex-col sm:flex-row sm:items-end gap-5 text-white">
                      <img
                        src={DZPF_ASSETS.logo}
                        alt="DZPF Official Logo"
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-full object-cover border-2 border-[#D4AC0D] bg-white p-0.5 shrink-0 shadow-lg"
                      />
                      <div className="max-w-3xl space-y-2">
                        <div className="text-xs font-medium text-[#FCF6DE]">
                          {copy.dashboard.heroEyebrow} · {copy.zoneSubtitle}
                        </div>
                        <h1 className="text-2xl sm:text-4xl font-extrabold uppercase tracking-[0.02em] text-balance">
                          <span className="inline-block border-b-[3px] border-[#D4AC0D] pb-1">
                            DAURA ZONE PROGRESSIVE FORUM{' '}
                            <span className="text-[#D4AC0D]">(DZPF)</span>
                          </span>
                        </h1>
                        <p className="text-sm text-white/90 leading-relaxed max-w-2xl">
                          {copy.dashboard.heroMission}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Pending Requests Alert Banner */}
                  {totalPendingRequests > 0 && (
                    <div className="bg-[#FCF6DE] border-2 border-[#D4AC0D] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <BellRing className="w-5 h-5 text-[#0B5345] shrink-0 mt-0.5" />
                        <div className="text-xs text-[#07382F]">
                          <div className="text-sm font-bold">
                            {totalPendingRequests} Member Request{totalPendingRequests === 1 ? '' : 's'} Waiting For Your Action
                          </div>
                          <div className="mt-0.5">
                            Join: <strong>{pendingAppsCount}</strong> · ID Cards: <strong>{pendingIdApprovalsCount}</strong> · Bank Reviews: <strong>{pendingBankReviewsCount}</strong>
                            {canPerformAction(session, 'view_finance') && (
                              <> · Payments: <strong>{pendingPaymentReviewsCount}</strong></>
                            )}
                            {' '}· Privacy: <strong>{pendingPrivacyCount}</strong>
                            {canPerformAction(session, 'view_all_complaints') && (
                              <> · Reports: <strong>{pendingComplaintsCount}</strong></>
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection('requests')}
                        className="px-4 py-2 bg-[#0B5345] text-white text-xs font-bold rounded-lg hover:bg-[#07382F] whitespace-nowrap cursor-pointer"
                      >
                        Review All Requests →
                      </button>
                    </div>
                  )}

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
                      <div className="text-xs text-[#52635D]">{copy.kpi.totalMembers}</div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-[#0B5345] mt-1">
                        {totalRegistered.toLocaleString('en-NG')}
                      </div>
                      <div className="text-xs text-[#52635D] mt-1">
                        {members.length} registered roster · {pendingAppsCount} pending
                      </div>
                    </div>
                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
                      <div className="text-xs text-[#52635D]">{copy.kpi.activeLgas}</div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1E1A] mt-1">
                        12
                      </div>
                      <div className="text-xs text-[#52635D] mt-1">Katsina North Senatorial District</div>
                    </div>
                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
                      <div className="text-xs text-[#52635D]">{copy.kpi.totalFunds}</div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-[#0B5345] mt-1">
                        {canPerformAction(session, 'view_finance')
                          ? formatNgn(confirmedIncome)
                          : 'Restricted'}
                      </div>
                      <div className="text-xs text-[#52635D] mt-1">Dual-approval protected</div>
                    </div>
                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5">
                      <div className="text-xs text-[#52635D]">{copy.kpi.upcomingEvents}</div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1E1A] mt-1">
                        {upcomingEventsCount}
                      </div>
                      <div className="text-xs text-[#52635D] mt-1">Zonal & LGA schedule</div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="bg-white border border-[#DCE3E0] rounded-xl p-4 flex flex-wrap items-center gap-3">
                    <span className="text-xs font-bold text-[#52635D] mr-1">
                      {copy.dashboard.quickActions}:
                    </span>
                    <button
                      onClick={() => {
                        setQuickOpenAddMember(true);
                        setSection('members');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] whitespace-nowrap cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {copy.actions.addMember}
                    </button>
                    <button
                      onClick={() => setIdCardMember(scopedMembers[0] || members[0])}
                      className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345] text-[#0B5345] bg-[#EAF2EF] text-xs font-semibold rounded-lg hover:bg-[#d7e8e1] whitespace-nowrap cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {copy.actions.generateId}
                    </button>
                    {canPerformAction(session, 'manage_members') && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickOpenIdApprovalsTab(true);
                          setSection('members');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#D4AC0D] text-[#07382F] bg-[#FCF6DE] text-xs font-semibold rounded-lg hover:bg-[#f7ecc0] whitespace-nowrap cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-[#0B5345]" />
                        ID Approvals ({pendingIdApprovalsCount})
                      </button>
                    )}
                    {canPerformAction(session, 'manage_documents') && (
                      <>
                        <button
                          onClick={() => setSection('invitations')}
                          className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345]/30 text-[#0B5345] bg-white text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] whitespace-nowrap cursor-pointer"
                        >
                          <Landmark className="w-3.5 h-3.5" />
                          VIP Visit Invitation
                        </button>
                        <button
                          onClick={() => setSection('ai_speech')}
                          className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345] text-white bg-[#0B5345] text-xs font-semibold rounded-lg hover:bg-[#07382F] whitespace-nowrap cursor-pointer"
                        >
                          <ScrollText className="w-3.5 h-3.5 text-[#D4AC0D]" />
                          {copy.nav.aiSpeech}
                        </button>
                      </>
                    )}
                    {canPerformAction(session, 'view_finance') && (
                      <button
                        onClick={() => {
                          setQuickOpenAddFinance(true);
                          setSection('finance');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#DCE3E0] text-[#0F1E1A] bg-white text-xs font-semibold rounded-lg hover:bg-[#F4F6F5] whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#0B5345]" />
                        {copy.actions.recordPayment}
                      </button>
                    )}
                    <button
                      onClick={() => setSection('notices')}
                      className="inline-flex items-center gap-2 px-4 py-2 border border-[#D4AC0D] text-[#0F1E1A] bg-[#FCF6DE] text-xs font-semibold rounded-lg hover:bg-[#f7ecc0] whitespace-nowrap cursor-pointer"
                    >
                      <Megaphone className="w-3.5 h-3.5 text-[#A68608]" />
                      {copy.actions.publishNotice}
                    </button>
                    {isTrueSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setSuperAdminOverride({ role: 'member', label: 'Member Portal' });
                          setSection('member_home');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345]/40 text-[#0B5345] bg-white text-xs font-semibold rounded-lg hover:bg-[#EAF2EF] whitespace-nowrap cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5" />
                        Preview Member Portal &amp; Bank Details
                      </button>
                    )}
                  </div>

                  {/* Charts across 12 LGAs */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white border border-[#DCE3E0] rounded-xl p-5">
                      <h3 className="text-sm font-bold text-[#0F1E1A] mb-4">
                        {copy.dashboard.lgaDistribution}
                      </h3>
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={lgaDistribution}
                            margin={{ top: 5, right: 10, left: -10, bottom: 25 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE9" />
                            <XAxis
                              dataKey="name"
                              tick={{ fontSize: 10, fill: '#52635D' }}
                              angle={-30}
                              textAnchor="end"
                              interval={0}
                            />
                            <YAxis tick={{ fontSize: 11, fill: '#52635D' }} />
                            <Tooltip />
                            <Bar dataKey="count" name="Members" fill="#0B5345" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 flex flex-col">
                      <h3 className="text-sm font-bold text-[#0F1E1A] mb-2">
                        {copy.dashboard.lgaShare}
                      </h3>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={pieData}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={45}
                              outerRadius={80}
                              paddingAngle={2}
                            >
                              {pieData.map((entry, idx) => (
                                <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#52635D] mt-2">
                        {pieData.map((entry, idx) => (
                          <div key={entry.name} className="flex items-center gap-1.5 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                            />
                            <span className="truncate">{entry.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Snapshot */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0F1E1A]">
                          {copy.dashboard.recentActivity}
                        </h3>
                        <button
                          onClick={() => setSection('events')}
                          className="text-xs font-semibold text-[#0B5345] cursor-pointer"
                        >
                          View all
                        </button>
                      </div>
                      {events.length === 0 ? (
                        <p className="text-xs text-[#52635D] py-2">
                          No events or meetings recorded yet.
                        </p>
                      ) : (
                        events.slice(0, 3).map((ev) => (
                          <div key={ev.id} className="border-b border-[#DCE3E0] last:border-0 pb-3 last:pb-0">
                            <div className="text-sm font-semibold text-[#0F1E1A]">{ev.title}</div>
                            <div className="text-xs text-[#52635D] mt-0.5">
                              {ev.date} · {ev.venue} · {ev.lga}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0F1E1A]">
                          Registered Members (Ingawa / Yandoma)
                        </h3>
                        <button
                          onClick={() => setSection('members')}
                          className="text-xs font-semibold text-[#0B5345] cursor-pointer"
                        >
                          View all ({scopedMembers.length})
                        </button>
                      </div>
                      {scopedMembers.slice(0, 4).map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between border-b border-[#DCE3E0] last:border-0 pb-2.5 last:pb-0 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#0F1E1A]">{m.fullName}</div>
                            <div className="text-[#52635D]">
                              <span className="font-mono">{m.memberId}</span>
                              {m.roleTitle ? ` · ${m.roleTitle}` : ''}
                            </div>
                          </div>
                          <button
                            onClick={() => setIdCardMember(m)}
                            className="px-2.5 py-1 text-[11px] font-medium bg-[#EAF2EF] text-[#0B5345] rounded-md cursor-pointer"
                          >
                            ID Card
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Official DZPF Community Links */}
                  <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F1E1A]">
                        Official DZPF Community Channels
                      </h3>
                      <p className="text-xs text-[#52635D] mt-0.5">
                        Share notices and engage members on the verified WhatsApp and Facebook groups.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href={DZPF_SOCIAL_LINKS.whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp Group
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                      <a
                        href={DZPF_SOCIAL_LINKS.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345] text-[#0B5345] bg-[#EAF2EF] text-xs font-semibold rounded-lg hover:bg-[#d7e8e1] whitespace-nowrap"
                      >
                        Facebook Group
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {section === 'requests' && (
                <AdminRequestsHub
                  members={scopedMembers}
                  finance={finance}
                  approvals={approvals}
                  privacyRequests={privacyRequests}
                  complaints={complaints}
                  session={session}
                  language={language}
                  cloudConnected={cloudConnected}
                  onApproveJoin={(id) => handleUpdateMemberStatus(id, 'Active')}
                  onRejectJoin={(id) => handleUpdateMemberStatus(id, 'Rejected')}
                  onDecideIdCard={handleDecideIdCard}
                  onViewIdCard={(m) => setIdCardMember(m)}
                  onVerifyBank={handleVerifyMemberBank}
                  onSendPayout={(m) => {
                    setPayoutMemberTargetId(m.id);
                    setSection('finance');
                  }}
                  onConfirmPayment={(txId) => handleUpdateTxStatus(txId, 'Confirmed')}
                  onOpenFinance={() => setSection('finance')}
                  onUpdatePrivacyStatus={handleUpdatePrivacyStatus}
                  onUpdateComplaintStatus={handleUpdateComplaintStatus}
                />
              )}

              {section === 'leadership' && (
                <LeadershipView
                  leaders={leaders}
                  language={language}
                  canManage={canPerformAction(session, 'manage_leadership')}
                  onAddLeader={handleAddLeader}
                />
              )}

              {section === 'members' && (
                <MembersView
                  members={scopedMembers}
                  finance={finance}
                  session={session}
                  language={language}
                  onAddMember={handleAddMember}
                  onUpdateStatus={handleUpdateMemberStatus}
                  onUpdateBankDetails={handleUpdateMemberBankDetails}
                  onViewIdCard={(m) => setIdCardMember(m)}
                  onSendMoney={(m) => {
                    setPayoutMemberTargetId(m.id);
                    setSection('finance');
                  }}
                  onSubmitPrivacyRequest={handleSubmitPrivacyRequest}
                  onLogAction={(action, targetId, summary) =>
                    appendAudit(action, 'members', targetId, summary)
                  }
                  openAddOnMount={quickOpenAddMember}
                  onConsumeOpenAdd={() => setQuickOpenAddMember(false)}
                  openBankTabOnMount={quickOpenMemberBankTab}
                  onConsumeOpenBankTab={() => setQuickOpenMemberBankTab(false)}
                  openIdApprovalsOnMount={quickOpenIdApprovalsTab}
                  onConsumeOpenIdApprovals={() => setQuickOpenIdApprovalsTab(false)}
                  onDecideIdCard={handleDecideIdCard}
                />
              )}

              {section === 'finance' && canPerformAction(session, 'view_finance') && (
                <FinanceView
                  records={finance}
                  members={scopedMembers}
                  bankAccount={bankAccount}
                  approvals={approvals}
                  session={session}
                  language={language}
                  onAddRecord={handleAddFinance}
                  onUpdateTxStatus={handleUpdateTxStatus}
                  onProposeBankUpdate={handleProposeBankUpdate}
                  onDecideApproval={handleDecideApproval}
                  openAddOnMount={quickOpenAddFinance}
                  onConsumeOpenAdd={() => setQuickOpenAddFinance(false)}
                  initialPayoutMemberId={payoutMemberTargetId}
                  onConsumeInitialPayoutMember={() => setPayoutMemberTargetId('')}
                  onOpenMemberBankDetails={() => {
                    setQuickOpenMemberBankTab(true);
                    setSection('members');
                  }}
                />
              )}

              {section === 'documents' && (
                <DocumentsView
                  key="docs-letterhead"
                  documents={documents}
                  members={scopedMembers}
                  session={session}
                  language={language}
                  initialTab={
                    !isMemberMode && canPerformAction(session, 'manage_documents')
                      ? 'letterhead'
                      : 'constitution'
                  }
                  onAddDocument={handleAddDocument}
                  onBack={isMemberMode ? () => setSection('member_home') : undefined}
                />
              )}

              {section === 'invitations' &&
                !isMemberMode &&
                canPerformAction(session, 'manage_documents') && (
                  <DocumentsView
                    key="docs-vip"
                    documents={documents}
                    members={scopedMembers}
                    session={session}
                    language={language}
                    initialTab="vip"
                    onAddDocument={handleAddDocument}
                  />
                )}

              {section === 'ai_speech' &&
                !isMemberMode &&
                canPerformAction(session, 'manage_documents') && (
                  <AdminSpeechStudioView
                    session={session}
                    language={language}
                    documentsCount={documents.length}
                    onSaveToVault={handleAddDocument}
                    onOpenSavedVault={() => setSection('documents')}
                  />
                )}

              {section === 'events' && (
                <EventsView
                  events={events}
                  members={scopedMembers}
                  session={session}
                  language={language}
                  onAddEvent={handleAddEvent}
                  onToggleAttendance={handleToggleAttendance}
                />
              )}

              {section === 'notices' && (
                <NoticesComplaintsView
                  notices={notices}
                  complaints={complaints}
                  session={session}
                  language={language}
                  onAddNotice={handleAddNotice}
                  onAddComplaint={handleAddComplaint}
                />
              )}

              {section === 'security' && canPerformAction(session, 'view_audit_logs') && (
                <SecurityPrivacyView
                  auditLogs={auditLogs}
                  privacyRequests={privacyRequests}
                  session={session}
                  language={language}
                  onUpdatePrivacyStatus={handleUpdatePrivacyStatus}
                />
              )}

              {section === 'docs' && canPerformAction(session, 'view_audit_logs') && (
                <BlueprintDocsView language={language} />
              )}

              {section === 'settings' && canPerformAction(session, 'manage_settings') && (
                <SettingsView
                  session={session}
                  language={language}
                  isTrueSuperAdmin={isTrueSuperAdmin}
                  adminAccounts={adminAccounts}
                  onAddAdmin={handleAddAdmin}
                  onToggleAdminActive={handleToggleAdminActive}
                  onSwitchPreviewRole={(role: UserRole, lga?: LgaName, ward?: string) => {
                    if (!isTrueSuperAdmin) return;
                    if (role === 'super_admin') {
                      setSuperAdminOverride(null);
                      setSection('dashboard');
                      return;
                    }
                    setSuperAdminOverride({
                      role,
                      assignedLga: lga,
                      assignedWard: ward,
                      label: `${ROLE_LABELS[role].en}${lga ? ` (${lga}${ward ? ` / ${ward}` : ''})` : ''}`,
                    });
                    setSection(role === 'member' ? 'member_home' : 'dashboard');
                  }}
                  onClearHistoryAndCache={handleClearHistoryAndCache}
                  seedingMessage={seedingMessage}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Real-Time New Request Pop-Up Alert Toast (Admin) */}
      {liveToast && !isMemberMode && (
        <div
          role="alert"
          className="no-print fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-4 z-50 max-w-sm w-[calc(100vw-2rem)] bg-[#0B5345] text-white border-2 border-[#D4AC0D] rounded-xl shadow-2xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#FCF6DE] text-xs font-bold uppercase tracking-wider">
              <BellRing className="w-4 h-4 text-[#D4AC0D]" />
              {liveToast.title}
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-white/75 hover:text-white cursor-pointer"
              aria-label="Close alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-white/95 leading-relaxed">{liveToast.detail}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSection(liveToast.target);
                setLiveToast(null);
              }}
              className="px-3 py-1.5 bg-[#D4AC0D] text-[#07382F] text-xs font-bold rounded-lg hover:bg-[#c29d0c] cursor-pointer"
            >
              View Request Now →
            </button>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="px-2.5 py-1.5 text-xs text-white/80 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Global Offline Connectivity Toast */}
      <OfflineIndicator language={language} />

      {/* Global Digital ID Card Modal */}
      <IdCardModal
        member={idCardMember}
        language={language}
        onClose={() => setIdCardMember(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DzpfApp />
    </ErrorBoundary>
  );
}
