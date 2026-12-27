import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  AdminAccount,
  AuditLogEntry,
  ComplaintRecord,
  EventRecord,
  FinanceApprovalRequest,
  FinanceRecord,
  LeaderRecord,
  LgaName,
  MemberBankDetails,
  MemberRecord,
  NoticeRecord,
  PrivacyRequestRecord,
  RoleSession,
  UserRole,
  VaultDocument,
} from './types.ts';

function toDateStr(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val.slice(0, 10);
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    try {
      return (val as Timestamp).toDate().toISOString().slice(0, 10);
    } catch {
      return '';
    }
  }
  return '';
}

function toIsoStr(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    try {
      return (val as Timestamp).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function toAuditTimestampStr(val: unknown): string {
  const iso = toIsoStr(val);
  return `${iso.replace('T', ' ').slice(0, 16)} UTC`;
}

function safeId(prefix: string, raw?: string): string {
  const cleaned = (raw || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}`;
}

function clip(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

/**
 * Ensures every verified signed-in Google user has a Firestore `/users/{uid}` profile.
 * Never escalates a non-bootstrapped user above `member`.
 */
export async function ensureUserAccountDoc(user: User, isBootstrapAdmin: boolean): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: clip(user.email || '', 160),
        displayName: clip(user.displayName || user.email || 'DZPF User', 120),
        role: isBootstrapAdmin ? 'super_admin' : 'member',
        twoFactorEnabled: isBootstrapAdmin,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Could not sync user account doc:', path, err);
  }
}

export async function saveAdminAccountDoc(
  uid: string,
  admin: Omit<AdminAccount, 'id' | 'addedAt'>
): Promise<void> {
  const cleanUid = safeId('adm', uid);
  const path = `users/${cleanUid}`;
  try {
    await setDoc(doc(db, 'users', cleanUid), {
      uid: cleanUid,
      email: clip(admin.email, 160),
      displayName: clip(admin.fullName, 120),
      role: admin.role,
      ...(admin.assignedLga ? { assignedLga: clip(admin.assignedLga, 64) } : {}),
      ...(admin.assignedWard ? { assignedWard: clip(admin.assignedWard, 80) } : {}),
      twoFactorEnabled: Boolean(admin.twoFactorEnabled),
      active: Boolean(admin.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function toggleAdminAccountDoc(uid: string, nextActive: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Atomically writes `/members/{id}` and its isolated PII sub-document `/members/{id}/private/info`.
 * Strictly adheres to `isValidMember` and `isValidMemberPrivate` in `firestore.rules`.
 */
export async function saveMemberAndPrivateDoc(member: MemberRecord): Promise<void> {
  const memberDocId = safeId('mem', member.id);
  const path = `members/${memberDocId}`;
  const memberPayload: Record<string, unknown> = {
    memberId: clip(member.memberId, 32),
    fullName: clip(member.fullName, 120),
    gender: member.gender,
    ageGroup: member.ageGroup,
    lga: clip(member.lga, 64),
    ward: clip(member.ward, 80),
    status: member.status,
    photoConsent: Boolean(member.photoConsent),
    dataConsent: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (member.ownerUid) memberPayload.ownerUid = clip(member.ownerUid, 128);
  if (member.community) memberPayload.community = clip(member.community, 100);
  if (member.occupation) memberPayload.occupation = clip(member.occupation, 100);
  if (member.roleTitle) memberPayload.roleTitle = clip(member.roleTitle, 100);
  if (member.membershipDate) memberPayload.membershipDate = clip(member.membershipDate, 32);
  if (member.suspensionReason) memberPayload.suspensionReason = clip(member.suspensionReason, 300);
  if (member.photoUrl && member.photoUrl.length <= 98000) memberPayload.photoUrl = member.photoUrl;
  if (member.idCardStatus) memberPayload.idCardStatus = member.idCardStatus;
  if (member.idCardRequestedAt) memberPayload.idCardRequestedAt = clip(member.idCardRequestedAt, 32);
  if (member.idCardApprovedBy) memberPayload.idCardApprovedBy = clip(member.idCardApprovedBy, 120);
  if (member.idCardApprovedAt) memberPayload.idCardApprovedAt = clip(member.idCardApprovedAt, 32);
  if (member.idCardRejectionReason) memberPayload.idCardRejectionReason = clip(member.idCardRejectionReason, 300);
  if (member.bankReviewStatus) memberPayload.bankReviewStatus = member.bankReviewStatus;
  if (member.bankUpdatedAt) memberPayload.bankUpdatedAt = clip(member.bankUpdatedAt, 32);

  const privatePayload: Record<string, unknown> = {
    memberDocId,
    lga: clip(member.lga, 64),
    ward: clip(member.ward, 80),
    phone: clip(member.phone || 'Not provided', 24),
    updatedAt: serverTimestamp(),
  };
  if (member.ownerUid) privatePayload.ownerUid = clip(member.ownerUid, 128);
  if (member.email) privatePayload.email = clip(member.email, 160);
  const safeNin = (member.ninLast4 || '').replace(/[^0-9*•-]/g, '').slice(0, 16);
  if (safeNin) privatePayload.ninLast4 = safeNin;
  if (member.address) privatePayload.address = clip(member.address, 240);
  if (member.bankDetails?.bankName) privatePayload.bankName = clip(member.bankDetails.bankName, 80);
  if (member.bankDetails?.accountName) privatePayload.accountName = clip(member.bankDetails.accountName, 120);
  const safeAcct = (member.bankDetails?.accountNumberMasked || '').replace(/[^0-9*•-]/g, '').slice(0, 16);
  if (safeAcct) privatePayload.accountNumberMasked = safeAcct;
  if (typeof member.bankDetails?.payoutConsent === 'boolean') {
    privatePayload.payoutConsent = member.bankDetails.payoutConsent;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'members', memberDocId), memberPayload);
    batch.set(doc(db, 'members', memberDocId, 'private', 'info'), privatePayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateMemberFieldsDoc(
  memberDocId: string,
  fields: Record<string, unknown>
): Promise<void> {
  const path = `members/${memberDocId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) clean[k] = v;
    }
    await updateDoc(doc(db, 'members', memberDocId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateMemberPrivateInfoDoc(
  member: MemberRecord,
  updates: {
    phone?: string;
    email?: string;
    address?: string;
    bankDetails?: MemberBankDetails;
  }
): Promise<void> {
  const path = `members/${member.id}/private/info`;
  const ref = doc(db, 'members', member.id, 'private', 'info');
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (updates.phone !== undefined) payload.phone = clip(updates.phone || 'Not provided', 24);
      if (updates.email !== undefined) payload.email = clip(updates.email, 160);
      if (updates.address !== undefined) payload.address = clip(updates.address, 240);
      if (updates.bankDetails) {
        payload.bankName = clip(updates.bankDetails.bankName, 80);
        payload.accountName = clip(updates.bankDetails.accountName, 120);
        payload.accountNumberMasked = (updates.bankDetails.accountNumberMasked || '')
          .replace(/[^0-9*•-]/g, '')
          .slice(0, 16);
        payload.payoutConsent = Boolean(updates.bankDetails.payoutConsent);
      }
      await updateDoc(ref, payload);
    } else {
      const payload: Record<string, unknown> = {
        memberDocId: member.id,
        lga: clip(member.lga, 64),
        ward: clip(member.ward, 80),
        phone: clip(updates.phone ?? member.phone ?? 'Not provided', 24),
        updatedAt: serverTimestamp(),
      };
      if (member.ownerUid) payload.ownerUid = clip(member.ownerUid, 128);
      if (updates.email ?? member.email) payload.email = clip(updates.email ?? member.email, 160);
      if (updates.bankDetails) {
        payload.bankName = clip(updates.bankDetails.bankName, 80);
        payload.accountName = clip(updates.bankDetails.accountName, 120);
        payload.accountNumberMasked = (updates.bankDetails.accountNumberMasked || '')
          .replace(/[^0-9*•-]/g, '')
          .slice(0, 16);
        payload.payoutConsent = Boolean(updates.bankDetails.payoutConsent);
      }
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMemberPrivateInfo(memberDocId: string): Promise<Partial<MemberRecord> | null> {
  try {
    const snap = await getDoc(doc(db, 'members', memberDocId, 'private', 'info'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const out: Partial<MemberRecord> = {};
    if (typeof d.phone === 'string' && d.phone) out.phone = d.phone;
    if (typeof d.email === 'string' && d.email) out.email = d.email;
    if (typeof d.ninLast4 === 'string' && d.ninLast4) out.ninLast4 = d.ninLast4;
    if (typeof d.address === 'string' && d.address) out.address = d.address;
    if (typeof d.bankName === 'string' && typeof d.accountNumberMasked === 'string' && d.accountNumberMasked) {
      out.bankDetails = {
        bankName: d.bankName,
        accountName: typeof d.accountName === 'string' ? d.accountName : '',
        accountNumberMasked: d.accountNumberMasked,
        payoutConsent: Boolean(d.payoutConsent),
        updatedAt: toDateStr(d.updatedAt) || undefined,
      };
    }
    return out;
  } catch {
    return null;
  }
}

export async function saveLeaderDoc(leader: LeaderRecord): Promise<void> {
  const path = `leaders/${leader.id}`;
  const payload: Record<string, unknown> = {
    tier: leader.tier,
    fullName: clip(leader.fullName, 120),
    position: clip(leader.position, 120),
    lga: clip(leader.lga, 64),
    term: clip(leader.term, 40),
    status: leader.status,
    updatedAt: serverTimestamp(),
  };
  if (leader.committeeName) payload.committeeName = clip(leader.committeeName, 120);
  if (leader.ward) payload.ward = clip(leader.ward, 80);
  if (leader.phone) payload.phone = clip(leader.phone, 24);
  try {
    await setDoc(doc(db, 'leaders', safeId('ld', leader.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveFinanceDoc(tx: FinanceRecord, actorUid: string): Promise<void> {
  const path = `finance/${tx.id}`;
  const payload: Record<string, unknown> = {
    receiptNo: clip(tx.receiptNo.toUpperCase().replace(/[^A-Z0-9/-]/g, '-'), 40),
    type: tx.type,
    category: clip(tx.category, 80),
    amountNgn: Number(tx.amountNgn) || 0,
    lga: clip(tx.lga, 64),
    purpose: clip(tx.purpose, 240),
    status: tx.status,
    recordedByUid: safeId('usr', actorUid),
    date: clip(tx.date, 32),
    createdAt: serverTimestamp(),
  };
  if (tx.payerOrPayee) payload.payerOrPayee = clip(tx.payerOrPayee, 120);
  if (tx.paymentMethod) payload.paymentMethod = clip(tx.paymentMethod, 40);
  if (tx.providerReference) payload.providerReference = clip(tx.providerReference, 80);
  if (tx.approvedBy) payload.approvedBy = clip(tx.approvedBy, 120);
  try {
    await setDoc(doc(db, 'finance', safeId('tx', tx.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateFinanceStatusDoc(
  txId: string,
  status: FinanceRecord['status'],
  approvedBy: string
): Promise<void> {
  const path = `finance/${txId}`;
  try {
    await updateDoc(doc(db, 'finance', txId), {
      status,
      approvedBy: clip(approvedBy, 120),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveFinanceApprovalDoc(req: FinanceApprovalRequest): Promise<void> {
  const path = `financeApprovalRequests/${req.id}`;
  const payload: Record<string, unknown> = {
    requestType: req.requestType,
    summary: clip(req.summary, 240),
    proposedByUid: safeId('usr', req.proposedByUid),
    twoFactorConfirmed: Boolean(req.twoFactorConfirmed),
    status: 'Pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (typeof req.amountNgn === 'number' && req.amountNgn >= 0) payload.amountNgn = req.amountNgn;
  if (req.recipientMemberId) payload.recipientMemberId = clip(req.recipientMemberId, 32);
  if (req.recipientMemberName) payload.recipientMemberName = clip(req.recipientMemberName, 120);
  if (req.recipientBankMasked) payload.recipientBankMasked = clip(req.recipientBankMasked, 120);
  if (req.proposedByName) payload.proposedByName = clip(req.proposedByName, 120);
  try {
    await setDoc(doc(db, 'financeApprovalRequests', safeId('apr', req.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function decideFinanceApprovalDoc(
  reqId: string,
  decision: 'Approved' | 'Rejected',
  approverUid: string,
  approverName: string,
  twoFactorConfirmed: boolean
): Promise<void> {
  const path = `financeApprovalRequests/${reqId}`;
  try {
    await updateDoc(doc(db, 'financeApprovalRequests', reqId), {
      status: decision,
      approverUid: clip(approverUid, 128),
      approverName: clip(approverName, 120),
      twoFactorConfirmed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveVaultDocumentDoc(docItem: VaultDocument, actorUid: string): Promise<void> {
  const path = `documents/${docItem.id}`;
  const payload: Record<string, unknown> = {
    refNumber: clip(docItem.refNumber.toUpperCase().replace(/[^A-Z0-9/-]/g, '-'), 48),
    docType: docItem.docType,
    language: docItem.language,
    title: clip(docItem.title, 180),
    body: clip(docItem.body, 20000),
    createdByUid: safeId('usr', actorUid),
    createdByName: clip(docItem.createdBy, 120),
    adminApproved: Boolean(docItem.adminApproved),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'documents', safeId('doc', docItem.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveEventDoc(ev: EventRecord, actorUid: string): Promise<void> {
  const path = `events/${ev.id}`;
  const payload: Record<string, unknown> = {
    title: clip(ev.title, 160),
    eventType: ev.eventType,
    lga: clip(ev.lga, 64),
    venue: clip(ev.venue, 160),
    date: clip(ev.date, 32),
    agenda: clip(ev.agenda, 2000),
    status: ev.status,
    createdByUid: safeId('usr', actorUid),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'events', safeId('evt', ev.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveNoticeDoc(notice: NoticeRecord, actorUid: string): Promise<void> {
  const path = `notices/${notice.id}`;
  const payload: Record<string, unknown> = {
    title: clip(notice.title, 160),
    body: clip(notice.body, 2000),
    scopeLga: clip(notice.scopeLga, 64),
    authorUid: safeId('usr', actorUid),
    createdAt: serverTimestamp(),
  };
  if (notice.scopeWard) payload.scopeWard = clip(notice.scopeWard, 80);
  try {
    await setDoc(doc(db, 'notices', safeId('ntc', notice.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveComplaintDoc(c: ComplaintRecord): Promise<void> {
  const path = `complaints/${c.id}`;
  const payload: Record<string, unknown> = {
    caseRef: clip(c.caseRef.toUpperCase().replace(/[^A-Z0-9-]/g, '-'), 32),
    reporterUid: safeId('usr', c.reporterUid),
    subject: clip(c.subject, 160),
    category: clip(c.category, 60),
    lga: clip(c.lga, 64),
    description: clip(c.description, 3000),
    status: 'Received',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'complaints', safeId('cmp', c.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateComplaintStatusDoc(
  complaintId: string,
  status: ComplaintRecord['status']
): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function savePrivacyRequestDoc(req: PrivacyRequestRecord): Promise<void> {
  const path = `privacyRequests/${req.id}`;
  const payload: Record<string, unknown> = {
    requesterUid: safeId('usr', req.requesterUid),
    requestType: req.requestType,
    details: clip(req.details, 1000),
    status: 'Open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (req.memberId) payload.memberId = clip(req.memberId, 32);
  if (req.memberName) payload.memberName = clip(req.memberName, 120);
  try {
    await setDoc(doc(db, 'privacyRequests', safeId('prv', req.id)), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updatePrivacyStatusDoc(
  reqId: string,
  status: PrivacyRequestRecord['status']
): Promise<void> {
  const path = `privacyRequests/${reqId}`;
  try {
    await updateDoc(doc(db, 'privacyRequests', reqId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAuditLogDoc(entry: AuditLogEntry): Promise<void> {
  const path = `auditLogs/${entry.id}`;
  try {
    await setDoc(doc(db, 'auditLogs', safeId('aud', entry.id)), {
      actorUid: safeId('usr', entry.actorUid),
      actorName: clip(entry.actorName, 120),
      actorRole: clip(entry.actorRole, 40),
      action: clip(entry.action, 120),
      targetCollection: clip(entry.targetCollection, 64),
      targetId: clip(entry.targetId, 128),
      summary: clip(entry.summary, 500),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write audit log:', path, err);
  }
}

export interface LiveSyncCallbacks {
  onMembers: (members: MemberRecord[], fromServer: boolean) => void;
  onLeaders: (leaders: LeaderRecord[]) => void;
  onFinance: (records: FinanceRecord[]) => void;
  onApprovals: (reqs: FinanceApprovalRequest[]) => void;
  onDocuments: (docs: VaultDocument[]) => void;
  onEvents: (events: EventRecord[]) => void;
  onNotices: (notices: NoticeRecord[]) => void;
  onComplaints: (complaints: ComplaintRecord[]) => void;
  onPrivacyRequests: (reqs: PrivacyRequestRecord[]) => void;
  onAuditLogs: (logs: AuditLogEntry[]) => void;
  onAdminAccounts: (admins: AdminAccount[]) => void;
  onSyncError: (message: string) => void;
}

/**
 * Attaches role-scoped real-time Firestore listeners (bounded with `limit(...)`).
 * Strictly gated on an active verified Firebase Auth session so rules never reject queries.
 */
export function subscribeToDzpfLiveCollections(
  session: RoleSession,
  callbacks: LiveSyncCallbacks
): Unsubscribe[] {
  const user = auth.currentUser;
  if (!session.isLiveAuth || !user || !user.emailVerified) return [];

  const unsubs: Unsubscribe[] = [];
  const role = session.role;
  const isSuper = role === 'super_admin';
  const isState = isSuper || role === 'state_admin';
  const isSec = isState || role === 'secretary';
  const isTreas = isState || role === 'treasurer';
  const isAud = role === 'auditor';

  // 1. Members (includes Pending join requests, ID approvals, bankReviewStatus)
  try {
    const memberConstraints: QueryConstraint[] = [];
    if (isSec || isAud) {
      memberConstraints.push(limit(300));
    } else if (role === 'lga_admin' && session.assignedLga) {
      memberConstraints.push(where('lga', '==', session.assignedLga), limit(200));
    } else if (role === 'ward_admin' && session.assignedLga && session.assignedWard) {
      memberConstraints.push(
        where('lga', '==', session.assignedLga),
        where('ward', '==', session.assignedWard),
        limit(150)
      );
    } else {
      memberConstraints.push(where('ownerUid', '==', user.uid), limit(20));
    }
    const membersQ = query(collection(db, 'members'), ...memberConstraints);
    unsubs.push(
      onSnapshot(
        membersQ,
        (snap) => {
          const baseMembers: MemberRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              memberId: String(data.memberId || ''),
              ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
              fullName: String(data.fullName || ''),
              gender: (data.gender === 'Female' ? 'Female' : 'Male'),
              ageGroup: (data.ageGroup === 'Adult' ? 'Adult' : 'Youth'),
              lga: data.lga as LgaName,
              ward: String(data.ward || ''),
              community: typeof data.community === 'string' ? data.community : '',
              occupation: typeof data.occupation === 'string' ? data.occupation : '',
              roleTitle: typeof data.roleTitle === 'string' ? data.roleTitle : '',
              membershipDate:
                typeof data.membershipDate === 'string' && data.membershipDate
                  ? data.membershipDate
                  : toDateStr(data.createdAt),
              status: (data.status as MemberRecord['status']) || 'Pending',
              suspensionReason: typeof data.suspensionReason === 'string' ? data.suspensionReason : undefined,
              phone: '—',
              ninLast4: 'Not provided',
              photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
              photoConsent: Boolean(data.photoConsent),
              dataConsent: Boolean(data.dataConsent),
              idCardStatus: data.idCardStatus as MemberRecord['idCardStatus'],
              idCardRequestedAt: typeof data.idCardRequestedAt === 'string' ? data.idCardRequestedAt : undefined,
              idCardApprovedBy: typeof data.idCardApprovedBy === 'string' ? data.idCardApprovedBy : undefined,
              idCardApprovedAt: typeof data.idCardApprovedAt === 'string' ? data.idCardApprovedAt : undefined,
              idCardRejectionReason:
                typeof data.idCardRejectionReason === 'string' ? data.idCardRejectionReason : undefined,
              bankReviewStatus: data.bankReviewStatus as MemberRecord['bankReviewStatus'],
              bankUpdatedAt: typeof data.bankUpdatedAt === 'string' ? data.bankUpdatedAt : undefined,
              history: [],
            };
          });
          callbacks.onMembers(baseMembers, !snap.metadata.fromCache);

          // Hydrate isolated PII (`private/info`) for authorized managers/owners (not read-only auditor)
          if (!isAud && baseMembers.length > 0) {
            Promise.all(
              baseMembers.slice(0, 60).map(async (m) => {
                const priv = await fetchMemberPrivateInfo(m.id);
                return priv ? { ...m, ...priv } : m;
              })
            )
              .then((hydrated) => {
                const hydratedMap = new Map(hydrated.map((m) => [m.id, m]));
                callbacks.onMembers(
                  baseMembers.map((m) => hydratedMap.get(m.id) || m),
                  !snap.metadata.fromCache
                );
              })
              .catch(() => {
                // Keep base member rows visible even if a private sub-doc cannot be read
              });
          }
        },
        (err) => {
          console.warn('Members live listener warning:', err);
          callbacks.onSyncError('Could not load live member requests from cloud. Check your connection or sign in again.');
        }
      )
    );
  } catch (err) {
    console.warn('Members query init error:', err);
  }

  // 2. Privacy Requests
  try {
    const pQ =
      isSuper || isSec || isAud
        ? query(collection(db, 'privacyRequests'), limit(150))
        : query(collection(db, 'privacyRequests'), where('requesterUid', '==', user.uid), limit(50));
    unsubs.push(
      onSnapshot(
        pQ,
        (snap) => {
          const items: PrivacyRequestRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              requesterUid: String(data.requesterUid || ''),
              memberId: String(data.memberId || '—'),
              memberName: String(data.memberName || data.memberId || 'DZPF Member'),
              requestType: (data.requestType as PrivacyRequestRecord['requestType']) || 'Correction',
              details: String(data.details || ''),
              status: (data.status as PrivacyRequestRecord['status']) || 'Open',
              createdAt: toDateStr(data.createdAt),
            };
          });
          callbacks.onPrivacyRequests(items);
        },
        (err) => console.warn('privacyRequests listener warning:', err)
      )
    );
  } catch (err) {
    console.warn('privacyRequests init error:', err);
  }

  // 3. Confidential Complaints (Super Admin sees all; reporter sees own)
  try {
    const cQ = isSuper
      ? query(collection(db, 'complaints'), limit(150))
      : query(collection(db, 'complaints'), where('reporterUid', '==', user.uid), limit(50));
    unsubs.push(
      onSnapshot(
        cQ,
        (snap) => {
          const items: ComplaintRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              caseRef: String(data.caseRef || d.id),
              reporterUid: String(data.reporterUid || ''),
              reporterLabel: 'Confidential Reporter (Redacted)',
              subject: String(data.subject || ''),
              category: (data.category as ComplaintRecord['category']) || 'Governance',
              lga: (data.lga as LgaName | 'Zonal HQ') || 'Zonal HQ',
              description: String(data.description || ''),
              status: (data.status as ComplaintRecord['status']) || 'Received',
              createdAt: toDateStr(data.createdAt),
            };
          });
          callbacks.onComplaints(items);
        },
        (err) => console.warn('complaints listener warning:', err)
      )
    );
  } catch (err) {
    console.warn('complaints init error:', err);
  }

  // 4. Finance & Dual-Approval Requests (only authorized roles)
  if (isTreas || isAud || (role === 'lga_admin' && session.assignedLga)) {
    try {
      const fQ =
        isTreas || isAud
          ? query(collection(db, 'finance'), limit(200))
          : query(collection(db, 'finance'), where('lga', '==', session.assignedLga), limit(100));
      unsubs.push(
        onSnapshot(
          fQ,
          (snap) => {
            const items: FinanceRecord[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                receiptNo: String(data.receiptNo || d.id),
                type: data.type === 'Expense' ? 'Expense' : 'Income',
                category: String(data.category || ''),
                amountNgn: Number(data.amountNgn) || 0,
                lga: (data.lga as LgaName | 'Zonal HQ') || 'Zonal HQ',
                payerOrPayee: String(data.payerOrPayee || ''),
                purpose: String(data.purpose || ''),
                paymentMethod:
                  (data.paymentMethod as FinanceRecord['paymentMethod']) || 'Bank Transfer',
                providerReference: String(data.providerReference || ''),
                status: (data.status as FinanceRecord['status']) || 'Confirmed',
                approvedBy: String(data.approvedBy || ''),
                date: typeof data.date === 'string' ? data.date : toDateStr(data.createdAt),
              };
            });
            callbacks.onFinance(items);
          },
          (err) => console.warn('finance listener warning:', err)
        )
      );
    } catch (err) {
      console.warn('finance init error:', err);
    }
  }

  if (isTreas || isAud) {
    try {
      const aQ = query(collection(db, 'financeApprovalRequests'), limit(100));
      unsubs.push(
        onSnapshot(
          aQ,
          (snap) => {
            const items: FinanceApprovalRequest[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                requestType: (data.requestType as FinanceApprovalRequest['requestType']) || 'BankDetailUpdate',
                summary: String(data.summary || ''),
                amountNgn: typeof data.amountNgn === 'number' ? data.amountNgn : undefined,
                recipientMemberId:
                  typeof data.recipientMemberId === 'string' ? data.recipientMemberId : undefined,
                recipientMemberName:
                  typeof data.recipientMemberName === 'string' ? data.recipientMemberName : undefined,
                recipientBankMasked:
                  typeof data.recipientBankMasked === 'string' ? data.recipientBankMasked : undefined,
                proposedByUid: String(data.proposedByUid || ''),
                proposedByName: String(data.proposedByName || 'Officer'),
                approverUid: typeof data.approverUid === 'string' ? data.approverUid : undefined,
                approverName: typeof data.approverName === 'string' ? data.approverName : undefined,
                twoFactorConfirmed: Boolean(data.twoFactorConfirmed),
                status: (data.status as FinanceApprovalRequest['status']) || 'Pending',
                createdAt: toIsoStr(data.createdAt),
              };
            });
            callbacks.onApprovals(items);
          },
          (err) => console.warn('financeApprovalRequests listener warning:', err)
        )
      );
    } catch (err) {
      console.warn('financeApprovalRequests init error:', err);
    }
  }

  // 5. Leaders, Events, Notices, Documents
  try {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'leaders'), limit(150)),
        (snap) => {
          callbacks.onLeaders(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                tier: (data.tier as LeaderRecord['tier']) || 'zonal_exco',
                fullName: String(data.fullName || ''),
                position: String(data.position || ''),
                committeeName: typeof data.committeeName === 'string' ? data.committeeName : undefined,
                lga: (data.lga as LgaName | 'Zonal HQ') || 'Zonal HQ',
                ward: typeof data.ward === 'string' ? data.ward : undefined,
                term: String(data.term || ''),
                phone: String(data.phone || '—'),
                status: (data.status as LeaderRecord['status']) || 'Active',
              };
            })
          );
        },
        (err) => console.warn('leaders listener warning:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'events'), limit(100)),
        (snap) => {
          callbacks.onEvents(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: String(data.title || ''),
                eventType: (data.eventType as EventRecord['eventType']) || 'Meeting',
                lga: (data.lga as LgaName | 'All 12 LGAs') || 'All 12 LGAs',
                venue: String(data.venue || ''),
                date: String(data.date || ''),
                time: '10:00 AM',
                agenda: String(data.agenda || ''),
                owner: 'Secretariat',
                status: (data.status as EventRecord['status']) || 'Upcoming',
                attendance: {},
              };
            })
          );
        },
        (err) => console.warn('events listener warning:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notices'), limit(100)),
        (snap) => {
          callbacks.onNotices(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: String(data.title || ''),
                body: String(data.body || ''),
                scopeLga: (data.scopeLga as LgaName | 'All 12 LGAs') || 'All 12 LGAs',
                scopeWard: typeof data.scopeWard === 'string' ? data.scopeWard : undefined,
                author: 'DZPF Secretariat',
                createdAt: toDateStr(data.createdAt),
              };
            })
          );
        },
        (err) => console.warn('notices listener warning:', err)
      )
    );

    const dQ =
      isSec || isAud
        ? query(collection(db, 'documents'), limit(120))
        : query(collection(db, 'documents'), where('adminApproved', '==', true), limit(100));
    unsubs.push(
      onSnapshot(
        dQ,
        (snap) => {
          callbacks.onDocuments(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                refNumber: String(data.refNumber || ''),
                docType: (data.docType as VaultDocument['docType']) || 'Letter',
                language: data.language === 'ha' ? 'ha' : 'en',
                title: String(data.title || ''),
                body: String(data.body || ''),
                createdBy: String(data.createdByName || 'Secretariat'),
                createdAt: toDateStr(data.createdAt),
                adminApproved: Boolean(data.adminApproved),
                version: 1,
              };
            })
          );
        },
        (err) => console.warn('documents listener warning:', err)
      )
    );
  } catch (err) {
    console.warn('operations listeners init error:', err);
  }

  // 6. Audit logs & Users (Admin / Auditor only)
  if (isSuper || isState || isAud) {
    try {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs'), limit(120)),
          (snap) => {
            const logs: AuditLogEntry[] = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  actorUid: String(data.actorUid || ''),
                  actorName: String(data.actorName || ''),
                  actorRole: (data.actorRole as UserRole) || 'member',
                  action: String(data.action || ''),
                  targetCollection: String(data.targetCollection || ''),
                  targetId: String(data.targetId || ''),
                  summary: String(data.summary || ''),
                  timestamp: toAuditTimestampStr(data.timestamp),
                };
              })
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            callbacks.onAuditLogs(logs);
          },
          (err) => console.warn('auditLogs listener warning:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            const admins: AdminAccount[] = snap.docs
              .map((d) => d.data())
              .filter((data) => data.role && data.role !== 'member')
              .map((data) => ({
                id: String(data.uid || ''),
                fullName: String(data.displayName || data.email || 'Admin'),
                email: String(data.email || ''),
                role: data.role as Exclude<UserRole, 'member'>,
                assignedLga: typeof data.assignedLga === 'string' ? (data.assignedLga as LgaName) : undefined,
                assignedWard: typeof data.assignedWard === 'string' ? data.assignedWard : undefined,
                twoFactorEnabled: Boolean(data.twoFactorEnabled),
                active: Boolean(data.active),
                addedAt: toDateStr(data.createdAt),
              }));
            callbacks.onAdminAccounts(admins);
          },
          (err) => console.warn('users listener warning:', err)
        )
      );
    } catch (err) {
      console.warn('admin listeners init error:', err);
    }
  }

  return unsubs;
}
