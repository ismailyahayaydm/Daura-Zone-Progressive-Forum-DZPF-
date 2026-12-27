import { useEffect, useState } from 'react';
import {
  CreditCard,
  Shield,
  Landmark,
  Bell,
  FileText,
  Lock,
  CheckCircle2,
  Download,
  Calendar,
  MapPin,
  User,
  LogIn,
  LogOut,
  MessageCircle,
  ExternalLink,
  Wallet,
  Upload,
  Clock,
  XCircle,
  ArrowLeft,
} from 'lucide-react';
import type {
  AppSection,
  ComplaintRecord,
  EventRecord,
  FinanceApprovalRequest,
  FinanceRecord,
  Language,
  LgaName,
  MemberBankDetails,
  MemberRecord,
  NoticeRecord,
  PrivacyRequestRecord,
  RoleSession,
  VaultDocument,
} from '../lib/types.ts';
import { DAURA_LGAS, LGA_MAP, formatNgn, maskAccountNumber } from '../lib/dzpfUtils.ts';
import { AiRewriteButton } from './AiRewriteButton.tsx';
import { DZPF_ASSETS, DZPF_SOCIAL_LINKS, NIGERIAN_BANKS } from '../data/dzpfSeed.ts';
import { PWAInstallButton, PushToggleButton, useOnlineStatus } from './PWAAndPush.tsx';
import {
  OfficialIdCardFaces,
  compressPhotoToDataUrl,
  downloadIdCardToPhone,
  generateMemberQrDataUrl,
} from './IdCardModal.tsx';

export interface MemberSelfProfileUpdate {
  phone: string;
  occupation: string;
  community: string;
  photoConsent: boolean;
  photoUrl?: string;
}

export interface NewMemberIdSubmission {
  fullName: string;
  phone: string;
  lga: LgaName;
  ward: string;
  community: string;
  occupation: string;
  roleTitle: string;
  gender: 'Male' | 'Female';
  ageGroup: 'Youth' | 'Adult';
  photoUrl?: string;
  photoConsent: boolean;
}

interface MemberPortalViewProps {
  section: AppSection;
  member: MemberRecord | null;
  session: RoleSession;
  language: Language;
  notices: NoticeRecord[];
  documents: VaultDocument[];
  events: EventRecord[];
  ownContributions: FinanceRecord[];
  payoutRequests: FinanceApprovalRequest[];
  ownComplaints: ComplaintRecord[];
  onNavigate: (section: AppSection) => void;
  onViewIdCard: (member: MemberRecord) => void;
  onUpdateBankDetails: (memberDocId: string, details: MemberBankDetails) => void;
  onUpdateOwnProfile: (memberDocId: string, updates: MemberSelfProfileUpdate) => void;
  onRequestIdCard: (memberDocId: string, photoUrl?: string, photoConsent?: boolean) => void;
  onRegisterAndRequestIdCard: (payload: NewMemberIdSubmission) => void;
  onAddComplaint: (
    c: Omit<ComplaintRecord, 'id' | 'caseRef' | 'createdAt' | 'status' | 'reporterUid' | 'reporterLabel'>
  ) => void;
  onSubmitPrivacyRequest: (req: Omit<PrivacyRequestRecord, 'id' | 'createdAt' | 'status'>) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function MemberPortalView({
  section,
  member,
  session,
  language,
  notices,
  documents,
  events,
  ownContributions,
  payoutRequests,
  ownComplaints,
  onNavigate,
  onViewIdCard,
  onUpdateBankDetails,
  onUpdateOwnProfile,
  onRequestIdCard,
  onRegisterAndRequestIdCard,
  onAddComplaint,
  onSubmitPrivacyRequest,
  onSignIn,
  onSignOut,
}: MemberPortalViewProps) {
  const isOnline = useOnlineStatus();
  const existingBank = member?.bankDetails?.bankName || '';
  const isListedBank = !existingBank || NIGERIAN_BANKS.includes(existingBank);
  const [selectedBank, setSelectedBank] = useState(
    isListedBank ? existingBank : 'Other Nigerian Bank'
  );
  const [customBankName, setCustomBankName] = useState(isListedBank ? '' : existingBank);
  const [accountName, setAccountName] = useState(
    member?.bankDetails?.accountName || member?.fullName || ''
  );
  const [accountNumber, setAccountNumber] = useState('');
  const [payoutConsent, setPayoutConsent] = useState(Boolean(member?.bankDetails?.payoutConsent));
  const [bankError, setBankError] = useState('');
  const [bankSaved, setBankSaved] = useState(false);

  // Own profile editor state
  const [profilePhone, setProfilePhone] = useState(member?.phone || '');
  const [profileOccupation, setProfileOccupation] = useState(member?.occupation || '');
  const [profileCommunity, setProfileCommunity] = useState(member?.community || '');
  const [profilePhotoConsent, setProfilePhotoConsent] = useState(Boolean(member?.photoConsent));
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(member?.photoUrl || '');
  const [profileSaved, setProfileSaved] = useState(false);

  // ID Card photo & request state
  const [idPhotoUrl, setIdPhotoUrl] = useState(member?.photoUrl || '');
  const [idPhotoConsent, setIdPhotoConsent] = useState(Boolean(member?.photoConsent));
  const [idPhotoError, setIdPhotoError] = useState('');
  const [idQrDataUrl, setIdQrDataUrl] = useState('');
  const [idRequestSentMsg, setIdRequestSentMsg] = useState('');
  const [idDownloading, setIdDownloading] = useState(false);

  // Unlinked member registration + ID card request form state
  const [newFullName, setNewFullName] = useState(session.displayName !== 'DZPF Member' ? session.displayName : '');
  const [newPhone, setNewPhone] = useState('');
  const [newLga, setNewLga] = useState<LgaName>('Ingawa');
  const [newWard, setNewWard] = useState(LGA_MAP['Ingawa'].wards[0] || '');
  const [newCommunity, setNewCommunity] = useState('');
  const [newOccupation, setNewOccupation] = useState('');
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newGender, setNewGender] = useState<'Male' | 'Female'>('Male');
  const [newAgeGroup, setNewAgeGroup] = useState<'Youth' | 'Adult'>('Youth');

  useEffect(() => {
    setProfilePhone(member?.phone || '');
    setProfileOccupation(member?.occupation || '');
    setProfileCommunity(member?.community || '');
    setProfilePhotoConsent(Boolean(member?.photoConsent));
    setProfilePhotoUrl(member?.photoUrl || '');
    setIdPhotoUrl(member?.photoUrl || '');
    setIdPhotoConsent(Boolean(member?.photoConsent));
    const bName = member?.bankDetails?.bankName || '';
    const listed = !bName || NIGERIAN_BANKS.includes(bName);
    setSelectedBank(listed ? bName : 'Other Nigerian Bank');
    setCustomBankName(listed ? '' : bName);
    setAccountName(member?.bankDetails?.accountName || member?.fullName || '');
    setPayoutConsent(Boolean(member?.bankDetails?.payoutConsent));
  }, [member]);

  useEffect(() => {
    if (!member) {
      setIdQrDataUrl('');
      return;
    }
    const previewMember: MemberRecord = {
      ...member,
      photoUrl: idPhotoUrl || member.photoUrl,
      photoConsent: idPhotoConsent,
    };
    generateMemberQrDataUrl(previewMember)
      .then((url) => setIdQrDataUrl(url))
      .catch(() => setIdQrDataUrl(''));
  }, [member, idPhotoUrl, idPhotoConsent]);

  const [cSubject, setCSubject] = useState('');
  const [cCategory, setCCategory] = useState<ComplaintRecord['category']>('Welfare');
  const [cLga, setCLga] = useState<LgaName | 'Zonal HQ'>(member?.lga || 'Ingawa');
  const [cDesc, setCDesc] = useState('');
  const [cDone, setCDone] = useState(false);

  const [privacyType, setPrivacyType] = useState<PrivacyRequestRecord['requestType']>('Correction');
  const [privacyDetails, setPrivacyDetails] = useState('');
  const [privacyDone, setPrivacyDone] = useState(false);

  const approvedDocs = documents.filter((d) => d.adminApproved && d.docType === 'Constitution');
  const myPayouts = payoutRequests.filter(
    (r) => r.requestType === 'MemberPayout' && member && r.recipientMemberId === member.memberId
  );
  const myNotices = notices.filter(
    (n) => n.scopeLga === 'All 12 LGAs' || (member && n.scopeLga === member.lga)
  );
  const myEvents = events.filter(
    (ev) => ev.lga === 'All 12 LGAs' || (member && ev.lga === member.lga)
  );

  const handleSaveBank = (e: React.FormEvent) => {
    e.preventDefault();
    setBankError('');
    if (!member) {
      setBankError('No active member profile is linked to this account yet.');
      return;
    }
    const finalBankName =
      selectedBank === 'Other Nigerian Bank' ? customBankName.trim() : selectedBank.trim();
    if (!finalBankName) {
      setBankError('Please select your Nigerian bank.');
      return;
    }
    if (!accountName.trim()) {
      setBankError('Please enter the exact name on your bank account.');
      return;
    }
    const digits = accountNumber.replace(/\D/g, '');
    if (digits && digits.length !== 10) {
      setBankError('Nigerian bank account numbers (NUBAN) must be exactly 10 digits.');
      return;
    }
    const masked = digits
      ? maskAccountNumber(digits)
      : member.bankDetails?.accountNumberMasked || '';
    if (!masked || masked === 'Not provided') {
      setBankError('Please enter your 10-digit account number.');
      return;
    }
    if (!payoutConsent) {
      setBankError('Please confirm consent so authorized forum officers can send approved payouts.');
      return;
    }

    onUpdateBankDetails(member.id, {
      bankName: finalBankName,
      accountName: accountName.trim(),
      accountNumberMasked: masked,
      payoutConsent: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setAccountNumber('');
    setBankSaved(true);
    setTimeout(() => setBankSaved(false), 4000);
  };

  const handleIdPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'id' | 'profile'
  ) => {
    const file = e.target.files?.[0];
    setIdPhotoError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setIdPhotoError('Please choose a JPG, PNG, or WebP photo.');
      e.target.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setIdPhotoError('Photo must be smaller than 4 MB.');
      e.target.value = '';
      return;
    }
    try {
      const compressed = await compressPhotoToDataUrl(file);
      if (target === 'id') {
        setIdPhotoUrl(compressed);
        setIdPhotoConsent(true);
      } else {
        setProfilePhotoUrl(compressed);
        setProfilePhotoConsent(true);
      }
    } catch {
      setIdPhotoError('Unable to process photo. Please try another image.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    onUpdateOwnProfile(member.id, {
      phone: profilePhone.trim(),
      occupation: profileOccupation.trim(),
      community: profileCommunity.trim(),
      photoConsent: profilePhotoConsent,
      photoUrl: profilePhotoUrl || member.photoUrl,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 3500);
  };

  const renderDeveloperFooter = () => (
    <footer className="no-print mt-10 pt-5 border-t border-[#DCE3E0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#52635D]">
      <div>
        Daura Zone Progressive Forum (DZPF) · Official Member Portal
      </div>
      <div className="font-semibold text-[#0B5345]">
        Developed by Ismail Yahaya
      </div>
    </footer>
  );

  const renderBackToPortalButton = () => (
    <button
      type="button"
      onClick={() => onNavigate('member_home')}
      className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B5345] bg-[#EAF2EF] border border-[#0B5345]/25 rounded-lg hover:bg-[#d7e8e1] cursor-pointer"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      {language === 'ha' ? 'Koma Baya' : 'Back to Portal'}
    </button>
  );

  /* ─── Auth Gate for Personal Profile / ID Card / Bank / Dues / Reports when Signed Out ───── */
  if (
    !session.isLiveAuth &&
    (section === 'member_profile' ||
      section === 'member_id_card' ||
      section === 'member_bank' ||
      section === 'member_contributions' ||
      section === 'member_complaints' ||
      section === 'member_privacy')
  ) {
    return (
      <div className="max-w-4xl space-y-6">
        <div>{renderBackToPortalButton()}</div>
        <div className="max-w-lg bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-[#0B5345]">
            <Lock className="w-5 h-5" />
            <h2 className="text-lg font-bold text-[#0F1E1A]">
              {language === 'ha' ? 'Shiga da Google Domin Ci Gaba' : 'Sign In Required'}
            </h2>
          </div>
          <p className="text-sm text-[#52635D] leading-relaxed">
            {language === 'ha'
              ? 'Da fatan za ka shiga da asusun Google dinka domin duba bayananka, sabunta asusun banki, neman katin ID, duba tarihin biya, ko aiko da saƙon sirri.'
              : 'Please sign in with your Google account to view your personal profile, upload your photo and request your ID card, link your bank account, check dues, or submit a private request.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {language === 'ha' ? 'Shiga da Google' : 'Sign In with Google'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('member_home')}
              className="px-4 py-2.5 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
            >
              {language === 'ha' ? 'Soke' : 'Cancel'}
            </button>
          </div>
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Update My Profile ────────────────────────────────────────────── */
  if (section === 'member_profile') {
    return (
      <div className="space-y-6 max-w-2xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Sabunta Bayanaina' : 'My Profile'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {language === 'ha'
              ? 'Za ka iya sabunta lambar waya, sana’a, al’umma, da amincewar hoto.'
              : 'Update your own contact details, occupation, community, and photo consent. Official Member ID and LGA/Ward records are maintained by DZPF Secretariat.'}
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F9FBFA] border border-[#DCE3E0] rounded-lg p-4 text-xs">
            <div>
              <div className="text-[#52635D]">Full Name</div>
              <div className="font-bold text-[#0F1E1A] mt-0.5">{member?.fullName || session.displayName}</div>
            </div>
            <div>
              <div className="text-[#52635D]">Member ID</div>
              <div className="font-mono font-bold text-[#0B5345] mt-0.5">{member?.memberId || 'Pending'}</div>
            </div>
            <div>
              <div className="text-[#52635D]">LGA / Ward</div>
              <div className="font-semibold text-[#0F1E1A] mt-0.5">
                {member ? `${member.lga} · ${member.ward}` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[#52635D]">Membership Status</div>
              <div className="font-semibold text-[#0B5345] mt-0.5">
                {member?.status || 'Pending'}
                {member?.roleTitle ? ` · ${member.roleTitle}` : ''}
              </div>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">Phone Number</label>
              <input
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder="e.g., 0803 000 0000"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">Occupation (Optional)</label>
              <input
                value={profileOccupation}
                onChange={(e) => setProfileOccupation(e.target.value)}
                placeholder="e.g., Teacher, Trader, Farmer, Engineer"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">Community / Area</label>
              <input
                value={profileCommunity}
                onChange={(e) => setProfileCommunity(e.target.value)}
                placeholder="e.g., Kwado"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">Profile Photo (for ID Card)</label>
              <div className="flex flex-wrap items-center gap-3">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt="Profile preview"
                    className="w-12 h-14 rounded-lg object-cover border border-[#DCE3E0]"
                  />
                ) : null}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleIdPhotoSelect(e, 'profile')}
                  className="text-xs text-[#52635D] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-[#EAF2EF] file:text-[#0B5345] file:font-semibold"
                />
              </div>
            </div>
            <label className="flex items-start gap-2 text-xs text-[#0F1E1A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={profilePhotoConsent}
                onChange={(e) => setProfilePhotoConsent(e.target.checked)}
                className="mt-0.5 accent-[#0B5345]"
              />
              <span>
                I consent to DZPF displaying my profile photo on my official Membership ID Card.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              {language === 'ha' ? 'Ajiye Bayani' : 'Save My Profile'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('member_home')}
              className="px-4 py-2 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
            >
              {language === 'ha' ? 'Soke' : 'Cancel'}
            </button>
            {profileSaved && (
              <span className="text-xs font-medium text-[#0B5345]">
                Profile updated successfully.
              </span>
            )}
          </div>
        </form>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── My Digital ID Card (User Area -> Linked to Admin Approval -> Phone Download & Print) ─── */
  if (section === 'member_id_card') {
    const idStatus = member?.idCardStatus || 'NotRequested';
    const isApproved = idStatus === 'Approved';
    const isPending = idStatus === 'PendingApproval';
    const isRejected = idStatus === 'Rejected';

    const previewMember: MemberRecord | null = member
      ? {
          ...member,
          photoUrl: idPhotoUrl || member.photoUrl,
          photoConsent: idPhotoConsent,
        }
      : null;

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="no-print">{renderBackToPortalButton()}</div>
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#0F1E1A]">
              {language === 'ha' ? 'Katin Shaidar Mamba (ID Card)' : 'My Official DZPF ID Card'}
            </h2>
            <p className="text-sm text-[#52635D] mt-0.5">
              Upload your passport photo, verify your details &amp; rank, submit for Admin approval, then download to your phone or print.
            </p>
          </div>
          {isApproved && previewMember && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={idDownloading}
                onClick={async () => {
                  setIdDownloading(true);
                  try {
                    await downloadIdCardToPhone(previewMember, idQrDataUrl);
                  } finally {
                    setIdDownloading(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 border border-[#0B5345] bg-[#EAF2EF] text-[#0B5345] text-sm font-semibold rounded-lg hover:bg-[#d7e8e1] cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {idDownloading ? 'Preparing...' : 'Download to Phone'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                Print / Export PDF
              </button>
            </div>
          )}
        </div>

        {!member ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newFullName.trim() || !newPhone.trim()) return;
              onRegisterAndRequestIdCard({
                fullName: newFullName.trim(),
                phone: newPhone.trim(),
                lga: newLga,
                ward: newWard,
                community: newCommunity.trim(),
                occupation: newOccupation.trim(),
                roleTitle: newRoleTitle.trim(),
                gender: newGender,
                ageGroup: newAgeGroup,
                photoUrl: idPhotoUrl || undefined,
                photoConsent: idPhotoConsent,
              });
              setIdRequestSentMsg('Your member details, photo, and ID Card request have been sent to Admin for approval.');
            }}
            className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-[#0F1E1A]">
                Submit Your Member Details &amp; Request Official ID Card
              </h3>
              <p className="text-xs text-[#52635D] mt-0.5">
                Your signed-in email ({session.email}) is not yet matched to an existing roster profile. Complete your details below to send your ID Card request to DZPF Admin for approval.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52635D] mb-1">Full Name *</label>
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Phone Number *</label>
                <input
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0803..."
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Rank / Official Title (if any)</label>
                <input
                  value={newRoleTitle}
                  onChange={(e) => setNewRoleTitle(e.target.value)}
                  placeholder="Optional (e.g., Ward Coordinator)"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">LGA *</label>
                <select
                  value={newLga}
                  onChange={(e) => {
                    const next = e.target.value as LgaName;
                    setNewLga(next);
                    setNewWard(LGA_MAP[next].wards[0] || '');
                  }}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  {DAURA_LGAS.map((l) => (
                    <option key={l.name} value={l.name}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Ward *</label>
                <select
                  value={newWard}
                  onChange={(e) => setNewWard(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  {(LGA_MAP[newLga]?.wards || []).map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Community</label>
                <input
                  value={newCommunity}
                  onChange={(e) => setNewCommunity(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Occupation</label>
                <input
                  value={newOccupation}
                  onChange={(e) => setNewOccupation(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Gender</label>
                <select
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value as 'Male' | 'Female')}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">Age Group</label>
                <select
                  value={newAgeGroup}
                  onChange={(e) => setNewAgeGroup(e.target.value as 'Youth' | 'Adult')}
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
                >
                  <option value="Youth">Youth</option>
                  <option value="Adult">Adult</option>
                </select>
              </div>
              <div className="sm:col-span-2 space-y-2 pt-1">
                <label className="block text-xs font-medium text-[#52635D]">Upload Profile Photo *</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleIdPhotoSelect(e, 'id')}
                  className="text-xs text-[#52635D] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-[#EAF2EF] file:text-[#0B5345] file:font-semibold"
                />
                <label className="flex items-start gap-2 text-xs text-[#0F1E1A] cursor-pointer">
                  <input
                    required
                    type="checkbox"
                    checked={idPhotoConsent}
                    onChange={(e) => setIdPhotoConsent(e.target.checked)}
                    className="mt-0.5 accent-[#0B5345]"
                  />
                  <span>I consent to displaying my photo on the official DZPF ID Card.</span>
                </label>
              </div>
            </div>
            {idPhotoError && <p className="text-xs text-red-700">{idPhotoError}</p>}
            {idRequestSentMsg && <p className="text-xs font-semibold text-[#0B5345]">{idRequestSentMsg}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
              >
                Submit &amp; Request Admin ID Approval
              </button>
              <button
                type="button"
                onClick={() => onNavigate('member_home')}
                className="px-4 py-2 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
              >
                {language === 'ha' ? 'Soke' : 'Cancel'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Status Banner */}
            <div
              className={`no-print rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                isApproved
                  ? 'bg-[#EAF2EF] border-[#0B5345]/30 text-[#0B5345]'
                  : isPending
                  ? 'bg-[#FCF6DE] border-[#D4AC0D] text-[#7D6608]'
                  : isRejected
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-white border-[#DCE3E0] text-[#0F1E1A]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isApproved ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : isRejected ? (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold text-sm">
                    {isApproved
                      ? 'Official ID Card Approved — Ready to Download & Print'
                      : isPending
                      ? 'Pending Admin Approval'
                      : isRejected
                      ? 'ID Card Request Declined'
                      : 'ID Card Not Yet Submitted for Approval'}
                  </div>
                  <div className="mt-0.5">
                    {isApproved
                      ? `Approved by ${member.idCardApprovedBy || 'DZPF Admin'}${member.idCardApprovedAt ? ` on ${member.idCardApprovedAt}` : ''}. You can download a copy to your phone or print anytime (works offline too).`
                      : isPending
                      ? `Requested on ${member.idCardRequestedAt || 'Today'}. Download and print unlock automatically as soon as Admin approves in Members → ID Approvals.`
                      : isRejected
                      ? `Reason: ${member.idCardRejectionReason || 'Please update your photo or profile details and resubmit.'}`
                      : 'Add or verify your profile photo below, confirm your details & rank, and send your request to DZPF Admin.'}
                  </div>
                </div>
              </div>
              {!isApproved && !isPending && (
                <button
                  type="button"
                  onClick={() => {
                    onRequestIdCard(member.id, idPhotoUrl || member.photoUrl, idPhotoConsent);
                    setIdRequestSentMsg('ID Card request sent to Admin for approval.');
                    setTimeout(() => setIdRequestSentMsg(''), 4000);
                  }}
                  className="px-4 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isRejected ? 'Resubmit for Admin Approval' : 'Request Admin Approval'}
                </button>
              )}
            </div>

            {/* Profile Photo Upload & Details Checklist */}
            <div className="no-print bg-white border border-[#DCE3E0] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
              <div className="flex items-center gap-4">
                <div className="w-20 h-24 rounded-lg border-2 border-[#0B5345]/40 bg-[#EAF2EF] overflow-hidden shrink-0 flex items-center justify-center">
                  {idPhotoConsent && (idPhotoUrl || member.photoUrl) ? (
                    <img
                      src={idPhotoUrl || member.photoUrl}
                      alt={member.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-1 text-[#0B5345]/75">
                      <Upload className="w-5 h-5 mx-auto mb-1" />
                      <span className="text-[9px] font-semibold block">Photo Space</span>
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="font-bold text-[#0F1E1A]">Add / Update Photo</div>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleIdPhotoSelect(e, 'id')}
                    className="block w-full text-[11px] text-[#52635D] file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-[#EAF2EF] file:text-[#0B5345] file:font-semibold"
                  />
                  <label className="flex items-start gap-1.5 text-[11px] text-[#52635D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={idPhotoConsent}
                      onChange={(e) => setIdPhotoConsent(e.target.checked)}
                      className="mt-0.5 accent-[#0B5345]"
                    />
                    <span>Show photo on ID card</span>
                  </label>
                </div>
              </div>

              <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs border-t md:border-t-0 md:border-l border-[#DCE3E0] pt-3 md:pt-0 md:pl-5">
                <div>
                  <div className="text-[#52635D]">Full Name</div>
                  <div className="font-bold text-[#0F1E1A]">{member.fullName}</div>
                </div>
                <div>
                  <div className="text-[#52635D]">Rank / Official Title</div>
                  <div className="font-bold text-[#0B5345]">{member.roleTitle || 'Registered Member'}</div>
                </div>
                <div>
                  <div className="text-[#52635D]">Member ID</div>
                  <div className="font-mono font-bold text-[#0B5345]">{member.memberId}</div>
                </div>
                <div>
                  <div className="text-[#52635D]">LGA / Ward</div>
                  <div className="font-medium text-[#0F1E1A]">{member.lga} · {member.ward}</div>
                </div>
                <div>
                  <div className="text-[#52635D]">Phone</div>
                  <div className="font-mono text-[#0F1E1A]">{member.phone || '—'}</div>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      onRequestIdCard(member.id, idPhotoUrl || member.photoUrl, idPhotoConsent);
                      setIdRequestSentMsg('Updated photo & ID Card request sent to Admin for approval.');
                      setTimeout(() => setIdRequestSentMsg(''), 4000);
                    }}
                    className="px-3 py-1.5 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
                  >
                    {isApproved ? 'Update Photo & Re-approve' : isPending ? 'Update Request' : 'Submit to Admin'}
                  </button>
                </div>
              </div>
              {idPhotoError && <p className="md:col-span-3 text-xs text-red-700">{idPhotoError}</p>}
              {idRequestSentMsg && <p className="md:col-span-3 text-xs font-semibold text-[#0B5345]">{idRequestSentMsg}</p>}
            </div>

            {/* Official Front & Back ID Card Preview (locked stamp until Approved) */}
            {previewMember && (
              <div className="print-surface bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
                <OfficialIdCardFaces
                  member={previewMember}
                  language={language}
                  qrDataUrl={idQrDataUrl}
                  watermarkStamp={
                    isApproved
                      ? undefined
                      : isPending
                      ? 'PENDING ADMIN APPROVAL'
                      : isRejected
                      ? 'DECLINED — RESUBMIT'
                      : 'SUBMIT FOR ADMIN APPROVAL'
                  }
                />
                <p className="no-print text-[11px] text-[#52635D]">
                  Signatories: Coordinator Ismail Yahaya &amp; Secretary General Babangida Aliyu. Download to phone and Print unlock once Admin approves your ID card.
                </p>
              </div>
            )}
          </>
        )}

        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── My Bank Details (All Nigerian Banks) ─────────────────────────── */
  if (section === 'member_bank') {
    return (
      <div className="space-y-6 max-w-2xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Bayanin Bankina' : 'My Bank Details (All Nigerian Banks)'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            {language === 'ha'
              ? 'Saka bayanan asusun bankin Najeriya domin ma’ajin kungiya ya iya tura maka tallafi ko biyan haƙƙi.'
              : 'Select any Nigerian bank and save your receiving account. Once saved with consent, your masked account is securely linked to the DZPF payout desk for approved welfare or project disbursements.'}
          </p>
        </div>

        <form onSubmit={handleSaveBank} className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-4">
          {!member && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FCF6DE] border border-[#D4AC0D] rounded-lg p-3.5 text-xs text-[#07382F]">
              <span>
                <strong>Membership Profile Required:</strong> Submit your membership request first so your bank details can be linked to your official DZPF profile.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('member_id_card')}
                className="px-3 py-1.5 bg-[#0B5345] text-white font-semibold rounded-md whitespace-nowrap cursor-pointer"
              >
                Request to Join →
              </button>
            </div>
          )}

          <div className="flex items-start gap-2.5 bg-[#EAF2EF] border border-[#0B5345]/20 rounded-lg p-3.5 text-xs text-[#0F1E1A]">
            <Shield className="w-4 h-4 text-[#0B5345] shrink-0 mt-0.5" />
            <div>
              <strong>Strict Privacy Notice:</strong> Never enter your ATM PIN, card number, CVV, OTP, BVN, or banking password. Account numbers are stored masked (<span className="font-mono">••••••1234</span>) and require your consent plus dual signatory approval before any disbursement.
            </div>
          </div>

          {member?.bankDetails?.accountNumberMasked && (
            <div className="border border-[#0B5345]/25 rounded-lg p-3.5 bg-[#F6FAF8] text-xs space-y-1">
              <div className="font-semibold text-[#0B5345] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Linked To DZPF Payout Desk
              </div>
              <div className="text-[#0F1E1A]">
                <strong>{member.bankDetails.bankName}</strong> — {member.bankDetails.accountName} (
                <span className="font-mono">{member.bankDetails.accountNumberMasked}</span>)
              </div>
              <div className="text-[#52635D]">
                Consent: {member.bankDetails.payoutConsent ? 'Granted' : 'Pending'} · Updated{' '}
                {member.bankDetails.updatedAt || 'Today'}
              </div>
            </div>
          )}

          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">
                Select Nigerian Bank ({NIGERIAN_BANKS.length - 1}+ banks) *
              </label>
              <select
                required
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg bg-white"
              >
                <option value="">— Choose your bank —</option>
                {NIGERIAN_BANKS.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>

            {selectedBank === 'Other Nigerian Bank' && (
              <div>
                <label className="block text-xs font-medium text-[#52635D] mb-1">
                  Enter Bank Name *
                </label>
                <input
                  required
                  value={customBankName}
                  onChange={(e) => setCustomBankName(e.target.value)}
                  placeholder="Type your Nigerian bank or microfinance bank name"
                  className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">Account Name *</label>
              <input
                required
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Exact name registered on your bank account"
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52635D] mb-1">
                Account Number (10-digit NUBAN — stored masked) *
              </label>
              <input
                required={!member?.bankDetails?.accountNumberMasked}
                inputMode="numeric"
                maxLength={10}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder={
                  member?.bankDetails?.accountNumberMasked
                    ? 'Leave blank to keep existing masked number'
                    : 'Enter exactly 10 digits'
                }
                className="w-full px-3 py-2 border border-[#DCE3E0] rounded-lg font-mono"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#0F1E1A] cursor-pointer pt-1">
              <input
                required
                type="checkbox"
                checked={payoutConsent}
                onChange={(e) => setPayoutConsent(e.target.checked)}
                className="mt-0.5 accent-[#0B5345]"
              />
              <span>
                I consent to DZPF securely keeping this masked Nigerian bank account solely so authorized forum officers can send approved welfare/project funds to me. I have not provided any PIN, CVV, OTP, BVN, or password.
              </span>
            </label>
          </div>

          {bankError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {bankError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              Save &amp; Link Bank Details
            </button>
            <button
              type="button"
              onClick={() => onNavigate('member_home')}
              className="px-4 py-2 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
            >
              {language === 'ha' ? 'Soke' : 'Cancel'}
            </button>
            {bankSaved && (
              <span className="text-xs font-medium text-[#0B5345]">
                Bank details saved securely and linked to DZPF payouts.
              </span>
            )}
          </div>
        </form>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── My Contributions & Payouts ───────────────────────────────────── */
  if (section === 'member_contributions') {
    const totalContributed = ownContributions
      .filter((c) => c.status === 'Confirmed')
      .reduce((sum, c) => sum + c.amountNgn, 0);

    return (
      <div className="space-y-6 max-w-4xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Gudummawa da Biyan Haƙƙi' : 'My Contributions & Payouts'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Your personal record only. Other members’ records and organization treasury balances are never shown here.
          </p>
        </div>

        {/* Own Contributions Summary */}
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DCE3E0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0F1E1A]">
              <Wallet className="w-4 h-4 text-[#0B5345]" />
              My Contribution / Dues History
            </div>
            <span className="text-xs font-mono font-bold text-[#0B5345]">
              Confirmed: {formatNgn(totalContributed)}
            </span>
          </div>
          {ownContributions.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#52635D]">
              No personal contribution entries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F6F5] text-[#52635D] border-b border-[#DCE3E0]">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Receipt No</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3E0]">
                  {ownContributions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono">{c.date}</td>
                      <td className="py-2.5 px-4">{c.category}</td>
                      <td className="py-2.5 px-4 font-mono text-[#0B5345]">{c.receiptNo}</td>
                      <td className="py-2.5 px-4 font-medium">{c.status}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold">
                        {formatNgn(c.amountNgn)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Payouts to Member's Bank */}
        <div className="bg-white border border-[#DCE3E0] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DCE3E0] flex items-center gap-2 font-bold text-sm text-[#0F1E1A]">
            <Landmark className="w-4 h-4 text-[#0B5345]" />
            Approved / Pending Payouts To My Bank Account
          </div>
          {myPayouts.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52635D]">
              No disbursements have been sent or scheduled for your account yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F6F5] text-[#52635D] border-b border-[#DCE3E0]">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Purpose</th>
                    <th className="py-2.5 px-4">Account (Masked)</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3E0]">
                  {myPayouts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{p.createdAt.slice(0, 10)}</td>
                      <td className="py-2.5 px-4">{p.summary}</td>
                      <td className="py-2.5 px-4 font-mono">{p.recipientBankMasked || '—'}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0B5345]">
                        {p.status === 'Approved' ? 'Approved (Awaiting Provider)' : p.status}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold">
                        {p.amountNgn ? formatNgn(p.amountNgn) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Read-Only Events for Members ─────────────────────────────────── */
  if (section === 'member_events') {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Taruka Masu Zuwa' : 'Events & Meetings'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Upcoming forum meetings and community activities open to members in your area.
          </p>
        </div>

        <div className="space-y-3">
          {myEvents.length === 0 ? (
            <div className="bg-white border border-[#DCE3E0] rounded-xl p-8 text-center text-sm text-[#52635D]">
              No upcoming events scheduled for your LGA right now.
            </div>
          ) : (
            myEvents.map((ev) => (
              <div key={ev.id} className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0B5345]">{ev.lga}</span>
                  <span className="font-mono text-[#52635D]">
                    {ev.date} · {ev.time}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#0F1E1A]">{ev.title}</h3>
                <p className="text-sm text-[#52635D] leading-relaxed">{ev.agenda}</p>
                <div className="flex items-center gap-1.5 text-xs text-[#52635D] pt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0B5345]" />
                  {ev.venue}
                </div>
              </div>
            ))
          )}
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Notices ──────────────────────────────────────────────────────── */
  if (section === 'notices') {
    return (
      <div className="space-y-6 max-w-3xl">
        <div>{renderBackToPortalButton()}</div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#0F1E1A]">
              {language === 'ha' ? 'Sanarwa' : 'Member Notices'}
            </h2>
            <p className="text-sm text-[#52635D] mt-0.5">
              Official announcements issued for your LGA and all members.
            </p>
          </div>
          <PushToggleButton language={language} />
        </div>

        <div className="space-y-3">
          {myNotices.length === 0 ? (
            <div className="bg-white border border-[#DCE3E0] rounded-xl p-8 text-center text-sm text-[#52635D]">
              No announcements for your LGA right now.
            </div>
          ) : (
            myNotices.map((n) => (
              <div key={n.id} className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-[#0B5345]">
                  {n.scopeLga}
                  {n.scopeWard ? ` · ${n.scopeWard}` : ''} · {n.createdAt}
                </div>
                <h3 className="font-bold text-[#0F1E1A]">{n.title}</h3>
                <p className="text-sm text-[#52635D] leading-relaxed">{n.body}</p>
              </div>
            ))
          )}
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Confidential Complaint ───────────────────────────────────────── */
  if (section === 'member_complaints') {
    return (
      <div className="space-y-6 max-w-3xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Ƙorafi na Sirri' : 'Confidential Complaint'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Only you and authorized forum leadership can view reports you submit.
          </p>
        </div>

        <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-3">
          <input
            value={cSubject}
            onChange={(e) => setCSubject(e.target.value)}
            placeholder="Subject..."
            className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={cCategory}
              onChange={(e) => setCCategory(e.target.value as ComplaintRecord['category'])}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
              <option>Welfare</option>
              <option>Governance</option>
              <option>Finance</option>
              <option>Conduct</option>
              <option>Privacy</option>
            </select>
            <select
              value={cLga}
              onChange={(e) => setCLga(e.target.value as LgaName | 'Zonal HQ')}
              className="px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg bg-white"
            >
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
                {language === 'ha' ? 'Cikakken Bayani' : 'Complaint Message'}
              </label>
              <AiRewriteButton
                value={cDesc}
                context="Member Confidential Complaint"
                onChange={setCDesc}
              />
            </div>
            <textarea
              rows={4}
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Describe your concern objectively..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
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
                setTimeout(() => setCDone(false), 3500);
              }}
              className="px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              Submit Confidentially
            </button>
            <button
              type="button"
              onClick={() => onNavigate('member_home')}
              className="px-4 py-2 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
            >
              {language === 'ha' ? 'Soke' : 'Cancel'}
            </button>
          </div>
          {cDone && (
            <p className="text-xs font-medium text-[#0B5345]">
              Report submitted privately to the forum leadership.
            </p>
          )}
        </div>

        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#0F1E1A]">My Submitted Reports</h3>
          {ownComplaints.length === 0 ? (
            <p className="text-xs text-[#52635D]">You have not submitted any reports.</p>
          ) : (
            ownComplaints.map((c) => (
              <div key={c.id} className="border border-[#DCE3E0] rounded-lg p-3 text-xs space-y-1">
                <div className="flex justify-between font-mono text-[#0B5345]">
                  <span>{c.caseRef}</span>
                  <span>{c.status}</span>
                </div>
                <div className="font-semibold text-[#0F1E1A]">{c.subject}</div>
                <div className="text-[#52635D]">{c.description}</div>
              </div>
            ))
          )}
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Privacy & Consent ────────────────────────────────────────────── */
  if (section === 'member_privacy') {
    return (
      <div className="space-y-6 max-w-2xl">
        <div>{renderBackToPortalButton()}</div>
        <div>
          <h2 className="text-2xl font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Sirri da Yarjejeniya' : 'Privacy & Consent'}
          </h2>
          <p className="text-sm text-[#52635D] mt-0.5">
            Request data corrections, export your own profile, withdraw photo consent, or request deletion.
          </p>
        </div>
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-6 space-y-3">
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
              <label className="block text-xs font-medium text-[#52635D]">
                {language === 'ha' ? 'Bayanin Buƙata' : 'Request Details'}
              </label>
              <AiRewriteButton
                value={privacyDetails}
                context="Member Privacy & Data Request"
                onChange={setPrivacyDetails}
              />
            </div>
            <textarea
              rows={4}
              value={privacyDetails}
              onChange={(e) => setPrivacyDetails(e.target.value)}
              placeholder="Describe your request..."
              className="w-full px-3 py-2 text-sm border border-[#DCE3E0] rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!privacyDetails.trim()) return;
                onSubmitPrivacyRequest({
                  requesterUid: session.uid,
                  memberId: member?.memberId || 'UNLINKED',
                  memberName: member?.fullName || session.displayName,
                  requestType: privacyType,
                  details: privacyDetails.trim(),
                });
                setPrivacyDetails('');
                setPrivacyDone(true);
                setTimeout(() => setPrivacyDone(false), 3500);
              }}
              className="px-4 py-2 bg-[#0B5345] text-white text-sm font-semibold rounded-lg hover:bg-[#07382F] cursor-pointer"
            >
              Submit Privacy Request
            </button>
            <button
              type="button"
              onClick={() => onNavigate('member_home')}
              className="px-4 py-2 text-sm font-medium text-[#52635D] border border-[#DCE3E0] rounded-lg hover:bg-[#F4F6F5] cursor-pointer"
            >
              {language === 'ha' ? 'Soke' : 'Cancel'}
            </button>
          </div>
          {privacyDone && (
            <p className="text-xs font-medium text-[#0B5345]">
              Your privacy request has been submitted for review.
            </p>
          )}
        </div>
        {renderDeveloperFooter()}
      </div>
    );
  }

  /* ─── Default: Member Portal Home ──────────────────────────────────── */
  return (
    <div className="space-y-6 max-w-5xl">
      {/* Official Cover Banner with Full Org Name (Uppercase + Gold Underline) */}
      <div className="bg-white border border-[#DCE3E0] rounded-2xl overflow-hidden shadow-sm">
        <div className="relative h-48 sm:h-56 bg-[#0B5345]">
          <img
            src={DZPF_ASSETS.heroBanner}
            alt="Daura Zone Progressive Forum official cover"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07382F]/95 via-[#0B5345]/55 to-transparent" />
          <div className="absolute top-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FCF6DE]/90">
                Katsina North Senatorial District · 12 LGAs
              </div>
              <div className="text-base sm:text-xl font-extrabold uppercase tracking-[0.03em] text-white inline-block border-b-2 border-[#D4AC0D] pb-0.5 mt-0.5">
                DAURA ZONE PROGRESSIVE FORUM <span className="text-[#D4AC0D]">(DZPF)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={session.isLiveAuth ? onSignOut : onSignIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#D4AC0D] text-[#07382F] text-xs font-bold rounded-lg hover:bg-[#c29d0c] whitespace-nowrap cursor-pointer shadow-sm"
            >
              {session.isLiveAuth ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              {session.isLiveAuth
                ? language === 'ha'
                  ? 'Fita (Sign Out)'
                  : 'Sign Out'
                : language === 'ha'
                ? 'Shiga (Sign In)'
                : 'Member Sign In'}
            </button>
          </div>
        </div>

        <div className="px-6 pb-6 pt-3 sm:pt-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
              <img
                src={member?.photoConsent && member?.photoUrl ? member.photoUrl : DZPF_ASSETS.logo}
                alt="DZPF Official Profile Emblem"
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-24 sm:h-24 -mt-12 sm:-mt-14 rounded-full object-cover border-4 border-white bg-white shadow-md shrink-0"
              />
              <div className="pb-1">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F1E1A]">
                  {member?.fullName || session.displayName}
                </h1>
                <div className="text-xs text-[#52635D] flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="font-mono font-semibold text-[#0B5345]">
                    {member?.memberId ||
                      (session.isLiveAuth ? 'Pending Member ID' : 'Daura Zone Portal')}
                  </span>
                  {member?.roleTitle ? (
                    <>
                      <span>·</span>
                      <span>{member.roleTitle}</span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span className="font-medium text-[#0B5345]">
                    {member?.status ||
                      (session.isLiveAuth ? 'Signed In' : 'Sign in to access your records')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PushToggleButton language={language} />
              <PWAInstallButton language={language} compact />
              <button
                type="button"
                onClick={() => onNavigate('member_id_card')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B5345] text-white text-xs font-semibold rounded-lg hover:bg-[#07382F] whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {member?.idCardStatus === 'Approved'
                  ? language === 'ha'
                    ? 'Sauke Katin ID'
                    : 'Download / Print ID Card'
                  : language === 'ha'
                  ? 'Katin Shaida (ID)'
                  : 'My ID Card'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Unlinked signed-in member join CTA */}
      {session.isLiveAuth && !member && (
        <button
          type="button"
          onClick={() => onNavigate('member_id_card')}
          className="w-full text-left bg-[#FCF6DE] border-2 border-[#D4AC0D] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <h3 className="text-sm font-bold text-[#07382F]">
              {language === 'ha' ? 'Aika Buƙatar Shiga DZPF' : 'Request to Join DZPF — Complete Membership Application'}
            </h3>
            <p className="text-xs text-[#3C504A] mt-0.5">
              Your Google account ({session.email}) is signed in, but not yet registered on the DZPF member list. Submit your name, LGA/Ward, phone, and optional passport photo so Admin receives your request immediately.
            </p>
          </div>
          <span className="px-3.5 py-2 bg-[#0B5345] text-white text-xs font-bold rounded-lg whitespace-nowrap">
            Apply Now →
          </span>
        </button>
      )}

      {/* Featured Member Digital ID Card Banner */}
      <button
        type="button"
        onClick={() => onNavigate('member_id_card')}
        className="w-full text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/50 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-[#EAF2EF] border border-[#0B5345]/20 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 text-[#0B5345]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#0F1E1A]">
                {language === 'ha' ? 'Katin Shaida na DZPF (ID Card)' : 'Official DZPF Digital ID Card'}
              </h3>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  member?.idCardStatus === 'Approved'
                    ? 'bg-[#EAF2EF] text-[#0B5345]'
                    : member?.idCardStatus === 'PendingApproval'
                    ? 'bg-[#FCF6DE] text-[#856404]'
                    : member?.idCardStatus === 'Rejected'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-[#F4F6F5] text-[#52635D]'
                }`}
              >
                {member?.idCardStatus === 'Approved'
                  ? 'Approved · Ready to Download & Print'
                  : member?.idCardStatus === 'PendingApproval'
                  ? 'Pending Admin Approval'
                  : member?.idCardStatus === 'Rejected'
                  ? 'Action Needed'
                  : 'Add Photo & Request Approval'}
              </span>
            </div>
            <p className="text-xs text-[#52635D] mt-1">
              Upload your passport photo, verify your details &amp; rank, submit for Admin approval, then download to your phone or print with official Coordinator (Ismail Yahaya) &amp; Secretary General (Babangida Aliyu) signatures.
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-[#0B5345] whitespace-nowrap">
          {member?.idCardStatus === 'Approved' ? 'Download / Print →' : 'Open ID Card →'}
        </span>
      </button>

      {/* Member Info Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('member_profile')}
          className="text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/40 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#52635D] flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-[#0B5345]" />
            LGA / Ward / Community
          </div>
          <div className="text-sm font-bold text-[#0F1E1A] mt-1">
            {member ? `${member.lga} · ${member.ward}` : '—'}
          </div>
          <div className="text-xs text-[#0B5345] font-medium mt-1">
            {member?.community || 'Update profile →'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('member_bank')}
          className="text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/40 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#52635D] flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5 text-[#0B5345]" />
            My Bank Account
          </div>
          <div className="text-sm font-bold text-[#0F1E1A] mt-1">
            {member?.bankDetails?.accountNumberMasked ? (
              <span className="font-mono">{member.bankDetails.accountNumberMasked}</span>
            ) : (
              'Add Bank Details'
            )}
          </div>
          <div className="text-xs text-[#0B5345] font-medium mt-1 truncate">
            {member?.bankDetails?.bankName || 'All Nigerian banks supported →'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('member_contributions')}
          className="text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/40 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#52635D] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#0B5345]" />
            My Payouts &amp; Dues
          </div>
          <div className="text-sm font-bold text-[#0F1E1A] mt-1 font-mono">
            {myPayouts.length} Payouts · {ownContributions.length} Dues
          </div>
          <div className="text-xs text-[#0B5345] font-medium mt-1">View history →</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('member_events')}
          className="text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/40 rounded-xl p-5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-[#52635D] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#0B5345]" />
            Upcoming Events
          </div>
          <div className="text-sm font-bold text-[#0F1E1A] mt-1 font-mono">
            {myEvents.length} Scheduled
          </div>
          <div className="text-xs text-[#0B5345] font-medium mt-1">View schedule →</div>
        </button>
      </div>

      {/* Official Community Links (WhatsApp & Facebook) */}
      <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#0F1E1A]">
            {language === 'ha' ? 'Hanyoyin Sadarwa na Ƙungiya' : 'Official DZPF Community Channels'}
          </h3>
          <p className="text-xs text-[#52635D] mt-0.5">
            Connect with fellow members on our verified WhatsApp and Facebook groups.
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

      {/* Latest Member Notices & Upcoming Event */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F1E1A]">
              <Bell className="w-4 h-4 text-[#0B5345]" />
              {language === 'ha' ? 'Sabbin Sanarwa' : 'Latest Announcements'}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notices')}
              className="text-xs font-semibold text-[#0B5345] cursor-pointer"
            >
              View all
            </button>
          </div>
          {myNotices.length === 0 ? (
            <p className="text-xs text-[#52635D] border-t border-[#DCE3E0] pt-3">
              No announcements posted yet.
            </p>
          ) : (
            myNotices.slice(0, 3).map((n) => (
              <div key={n.id} className="border-t border-[#DCE3E0] pt-3 first:border-0 first:pt-0">
                <div className="text-sm font-semibold text-[#0F1E1A]">{n.title}</div>
                <div className="text-xs text-[#52635D] mt-0.5">{n.body}</div>
                <div className="text-[11px] text-[#52635D] mt-1">{n.createdAt}</div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F1E1A]">
              <Calendar className="w-4 h-4 text-[#0B5345]" />
              {language === 'ha' ? 'Taruka Masu Zuwa' : 'Upcoming Meetings'}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('member_events')}
              className="text-xs font-semibold text-[#0B5345] cursor-pointer"
            >
              View all
            </button>
          </div>
          {myEvents.length === 0 ? (
            <p className="text-xs text-[#52635D] border-t border-[#DCE3E0] pt-3">
              No upcoming meetings scheduled yet.
            </p>
          ) : (
            myEvents.slice(0, 3).map((ev) => (
              <div key={ev.id} className="border-t border-[#DCE3E0] pt-3 first:border-0 first:pt-0">
                <div className="text-sm font-semibold text-[#0F1E1A]">{ev.title}</div>
                <div className="text-xs text-[#52635D] mt-0.5">
                  {ev.date} · {ev.time} · {ev.venue}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Offline & Approved Documents Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#DCE3E0] rounded-xl p-5 flex items-start gap-3">
          <Download className="w-5 h-5 text-[#0B5345] shrink-0 mt-0.5" />
          <div className="text-xs text-[#52635D] space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-[#0F1E1A]">Offline App Status (PWA):</strong>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  isOnline
                    ? 'bg-[#EAF2EF] text-[#0B5345]'
                    : 'bg-[#FCF6DE] text-[#856404]'
                }`}
              >
                {isOnline ? 'Online · Cached for Offline Use' : 'Offline Mode Active'}
              </span>
            </div>
            <p>
              All portal screens, saved member records, notices, documents, and your ID card PNG download/print work offline. Initial Google Sign-In and AI text drafting require internet.
            </p>
          </div>
        </div>
        {approvedDocs.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('documents')}
            className="text-left bg-white border border-[#DCE3E0] hover:border-[#0B5345]/40 rounded-xl p-5 flex items-center gap-3 cursor-pointer"
          >
            <FileText className="w-5 h-5 text-[#0B5345] shrink-0" />
            <div className="text-xs text-[#52635D]">
              <strong className="text-[#0F1E1A]">{approvedDocs[0].title}</strong> — available read-only under Documents.
            </div>
          </button>
        )}
      </div>

      {renderDeveloperFooter()}
    </div>
  );
}
