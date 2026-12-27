export type Language = 'en' | 'ha';

export type UserRole =
  | 'super_admin'
  | 'state_admin'
  | 'lga_admin'
  | 'ward_admin'
  | 'secretary'
  | 'treasurer'
  | 'member'
  | 'auditor';

export type LgaName =
  | 'Daura'
  | 'Baure'
  | 'Zango'
  | "Mai'adua"
  | 'Sandamu'
  | 'Mashi'
  | 'Mani'
  | 'Dutsi'
  | 'Ingawa'
  | 'Kusada'
  | 'Kankia'
  | 'Bindawa';

export interface LgaDefinition {
  name: LgaName;
  code: string;
  wards: string[];
  communities: string[];
}

export interface RoleSession {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedLga?: LgaName;
  assignedWard?: string;
  twoFactorEnabled: boolean;
  isLiveAuth: boolean;
}

export type MemberStatus = 'Active' | 'Pending' | 'Suspended' | 'Rejected';

export type IdCardStatus = 'NotRequested' | 'PendingApproval' | 'Approved' | 'Rejected';

export interface MemberBankDetails {
  bankName: string;
  accountName: string;
  accountNumberMasked: string;
  payoutConsent: boolean;
  updatedAt?: string;
}

export interface AdminAccount {
  id: string;
  fullName: string;
  email: string;
  role: Exclude<UserRole, 'member'>;
  assignedLga?: LgaName;
  assignedWard?: string;
  twoFactorEnabled: boolean;
  active: boolean;
  addedAt: string;
}

export type VipRecipientType =
  | 'House of Assembly'
  | 'Senate'
  | 'LGA Chairman'
  | 'Vice Chancellor (VC)'
  | 'Commissioner'
  | 'Traditional Ruler / Emir'
  | 'Other';

export type SpeechAudienceType =
  | 'State House of Assembly'
  | 'Federal House of Representatives'
  | 'Senator (Senate)'
  | 'Vice Chancellor (VC)'
  | 'LGA Chairman'
  | 'Commissioner'
  | 'Traditional Ruler / Emir'
  | 'Other';

export type SpeechTone =
  | 'Statesmanlike & Diplomatic'
  | 'Persuasive Policy & Constituency Advocacy'
  | 'Grassroots Mobilization & Progressive Unity'
  | 'Institutional & Academic Partnership';

export type SpeechDuration = 'short' | 'standard' | 'keynote';

export interface MemberRecord {
  id: string;
  memberId: string;
  ownerUid?: string;
  fullName: string;
  gender: 'Male' | 'Female';
  ageGroup: 'Youth' | 'Adult';
  lga: LgaName;
  ward: string;
  community: string;
  occupation: string;
  roleTitle: string;
  membershipDate: string;
  status: MemberStatus;
  suspensionReason?: string;
  phone: string;
  email?: string;
  ninLast4: string;
  address?: string;
  photoUrl?: string;
  photoConsent: boolean;
  dataConsent: boolean;
  bankDetails?: MemberBankDetails;
  idCardStatus?: IdCardStatus;
  idCardRequestedAt?: string;
  idCardApprovedBy?: string;
  idCardApprovedAt?: string;
  idCardRejectionReason?: string;
  bankReviewStatus?: 'None' | 'PendingReview' | 'Verified';
  bankUpdatedAt?: string;
  history: { date: string; note: string; actor: string }[];
}

export type LeadershipTier =
  | 'bot'
  | 'advisory'
  | 'zonal_exco'
  | 'committee'
  | 'lga_coordinator'
  | 'ward_official'
  | 'polling_unit';

export interface LeaderRecord {
  id: string;
  tier: LeadershipTier;
  fullName: string;
  position: string;
  committeeName?: string;
  lga: LgaName | 'Zonal HQ';
  ward?: string;
  term: string;
  phone: string;
  status: 'Active' | 'Transition' | 'Emeritus' | 'Vacant';
}

export type FinanceStatus = 'Confirmed' | 'PendingProvider' | 'Disputed' | 'Failed';

export interface FinanceRecord {
  id: string;
  receiptNo: string;
  type: 'Income' | 'Expense';
  category: string;
  amountNgn: number;
  lga: LgaName | 'Zonal HQ';
  payerOrPayee: string;
  purpose: string;
  paymentMethod: 'Bank Transfer' | 'Payment Provider' | 'Cash Receipt' | 'Cheque';
  providerReference: string;
  status: FinanceStatus;
  approvedBy: string;
  date: string;
}

export interface FinanceApprovalRequest {
  id: string;
  requestType: 'BankDetailUpdate' | 'MemberPayout' | 'LargeExpense';
  summary: string;
  amountNgn?: number;
  recipientMemberId?: string;
  recipientMemberName?: string;
  recipientBankMasked?: string;
  proposedByUid: string;
  proposedByName: string;
  approverUid?: string;
  approverName?: string;
  twoFactorConfirmed: boolean;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
}

export interface BankAccountMasked {
  accountName: string;
  bankName: string;
  accountNumberMasked: string;
  providerStatus: 'Unselected (Awaiting Org Decision)' | 'Connected';
  lastUpdated: string;
  lastApprovers: string;
}

export type DocumentType =
  | 'Constitution'
  | 'Minutes'
  | 'Letter'
  | 'Invitation'
  | 'Confirmation'
  | 'Certificate'
  | 'Report';

export interface VaultDocument {
  id: string;
  refNumber: string;
  docType: DocumentType;
  language: Language;
  title: string;
  body: string;
  recipient?: string;
  createdBy: string;
  createdAt: string;
  adminApproved: boolean;
  version: number;
  changeNote?: string;
}

export interface EventRecord {
  id: string;
  title: string;
  eventType: 'Meeting' | 'Townhall' | 'Project' | 'Training' | 'Summit';
  lga: LgaName | 'All 12 LGAs';
  venue: string;
  date: string;
  time: string;
  agenda: string;
  owner: string;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  budgetNgn?: number;
  outcomeReport?: string;
  attendance: Record<string, 'Present' | 'Absent' | 'Excused'>;
}

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  scopeLga: LgaName | 'All 12 LGAs';
  scopeWard?: string;
  author: string;
  createdAt: string;
}

export interface ComplaintRecord {
  id: string;
  caseRef: string;
  reporterUid: string;
  reporterLabel: string;
  subject: string;
  category: 'Governance' | 'Finance' | 'Conduct' | 'Welfare' | 'Privacy';
  lga: LgaName | 'Zonal HQ';
  description: string;
  status: 'Received' | 'UnderReview' | 'Resolved' | 'Closed';
  createdAt: string;
}

export interface PrivacyRequestRecord {
  id: string;
  requesterUid: string;
  memberId: string;
  memberName: string;
  requestType: 'Correction' | 'Deletion' | 'DataExport' | 'WithdrawConsent';
  details: string;
  status: 'Open' | 'InReview' | 'Completed' | 'Declined';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  timestamp: string;
}

export type AppSection =
  | 'dashboard'
  | 'requests'
  | 'leadership'
  | 'members'
  | 'finance'
  | 'documents'
  | 'invitations'
  | 'ai_speech'
  | 'events'
  | 'notices'
  | 'security'
  | 'docs'
  | 'settings'
  | 'member_home'
  | 'member_profile'
  | 'member_id_card'
  | 'member_bank'
  | 'member_contributions'
  | 'member_events'
  | 'member_complaints'
  | 'member_privacy';
