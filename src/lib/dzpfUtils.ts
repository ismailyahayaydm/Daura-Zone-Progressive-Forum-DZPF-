import type {
  EventRecord,
  FinanceApprovalRequest,
  Language,
  LgaDefinition,
  LgaName,
  MemberRecord,
  RoleSession,
  UserRole,
} from './types.ts';

export const DAURA_LGAS: LgaDefinition[] = [
  {
    name: 'Daura',
    code: 'DR',
    wards: ['Sarkin Yara A', 'Sarkin Yara B', 'Sabon Gari', 'Madobi A', 'Mazoji', 'Ubandawaki'],
    communities: ['Kofar Baru', 'Tudun Wada', 'Lungun Kudu', 'Kusugu Quarters'],
  },
  {
    name: 'Baure',
    code: 'BR',
    wards: ['Baure', 'Babban Mutum', 'Dankum', 'Garki', 'Hui', 'Kagara'],
    communities: ['Baure Town', 'Sabon Garin Baure', 'Yan Maulu', 'Fago'],
  },
  {
    name: 'Zango',
    code: 'ZG',
    wards: ['Zango', 'Dargage', 'Garni', 'Gwamba', 'Kanda', 'Sara'],
    communities: ['Zango Central', 'Yardaje', 'Rijiyar Tsamiya', 'Rogogo'],
  },
  {
    name: "Mai'adua",
    code: 'MD',
    wards: ["Mai'adua A", "Mai'adua B", 'Bumbum', 'Danyashe', 'Koza', 'Natsalle'],
    communities: ['Kongolam', "Mai'adua Market", 'Danyashe Gari', 'Tsabu'],
  },
  {
    name: 'Sandamu',
    code: 'SD',
    wards: ['Sandamu', 'Fago A', 'Kagare', 'Karkarku', 'Katsayal', 'Rade'],
    communities: ['Sandamu East', 'Kwasarawa', 'Daneji', 'Rade Town'],
  },
  {
    name: 'Mashi',
    code: 'MS',
    wards: ['Mashi', 'Bamle', 'Doguru', 'Gallu', 'Karau', 'Sonkaya'],
    communities: ['Mashi Central', 'Majigiri', 'Tamilo', 'Jigawa'],
  },
  {
    name: 'Mani',
    code: 'MN',
    wards: ['Mani', 'Bagiwa', 'Bujawa', 'Duwan', 'Hamcheta', 'Jani'],
    communities: ['Mani Town', 'Machika', 'Muduru', 'Tsagem'],
  },
  {
    name: 'Dutsi',
    code: 'DT',
    wards: ['Dutsi A', 'Dutsi B', 'Dan Aunai', 'Kaya', 'Ruwan Kaya', 'Sirika'],
    communities: ['Dutsi Central', 'Yamel', 'Begi', 'Karawa'],
  },
  {
    name: 'Ingawa',
    code: 'IG',
    wards: ['Yandoma', 'Ingawa', 'Agayawa', 'Bareruwa', 'Dara', 'Kurfeji', 'Yaya'],
    communities: ['Kwado', 'Ingawa Central', 'Bidore', 'Kandawa', 'Tunas'],
  },
  {
    name: 'Kusada',
    code: 'KS',
    wards: ['Kusada', 'Bauranya A', 'Dudunni', 'Kaikai', 'Kofa', 'Yashe'],
    communities: ['Kusada Town', 'Mawashi', 'Yashe Market', 'Bauranya'],
  },
  {
    name: 'Kankia',
    code: 'KK',
    wards: ['Kankia', 'Fakuwa', 'Galadima A', 'Gachi', 'Kunduru', 'Tafashiya'],
    communities: ['Kankia Central', 'Rimaye', 'Sukuntuni', 'Nasarawa'],
  },
  {
    name: 'Bindawa',
    code: 'BD',
    wards: ['Bindawa', 'Baure', 'Doro', 'Faru', 'Gaiwa', 'Kamri'],
    communities: ['Bindawa Central', 'Tama', 'Shibdawa', 'Jibawa'],
  },
];

export const LGA_MAP: Record<LgaName, LgaDefinition> = DAURA_LGAS.reduce(
  (acc, item) => {
    acc[item.name] = item;
    return acc;
  },
  {} as Record<LgaName, LgaDefinition>
);

export const ROLE_LABELS: Record<UserRole, { en: string; ha: string }> = {
  super_admin: { en: 'Super Admin / Chairman', ha: 'Babban Admin / Shugaba' },
  state_admin: { en: 'Zonal / State Admin', ha: 'Admin na Shiyya / Jiha' },
  lga_admin: { en: 'LGA Coordinator', ha: 'Ko’odinetan Karamar Hukuma' },
  ward_admin: { en: 'Ward Official / Admin', ha: 'Jami’in Mazaba' },
  secretary: { en: 'Zonal Secretary', ha: 'Sakataren Shiyya' },
  treasurer: { en: 'Financial Secretary / Treasurer', ha: 'Ma’ajin Kudi' },
  member: { en: 'Registered Member', ha: 'Mamba' },
  auditor: { en: 'Auditor (Read-only)', ha: 'Mai Binciken Kudi (Kallo kawai)' },
};

export function generateMemberId(lga: LgaName, sequenceNumber: number): string {
  const code = LGA_MAP[lga]?.code || 'ZN';
  const padded = String(Math.max(1, Math.floor(sequenceNumber))).padStart(4, '0');
  return `DZPF/${code}/${padded}`;
}

export function generateDocRef(
  department: 'SEC' | 'FIN' | 'EXCO' | 'MEM' | 'CMP',
  sequenceNumber: number,
  year = 2026
): string {
  const padded = String(Math.max(1, Math.floor(sequenceNumber))).padStart(4, '0');
  return `DZPF/HQ/${department}/${year}/${padded}`;
}

export function maskNin(rawNin: string): string {
  const digits = rawNin.replace(/\D/g, '');
  if (!digits) return 'Not provided';
  const last4 = digits.slice(-4);
  return `•••••••${last4}`;
}

export function maskAccountNumber(rawAccount: string): string {
  const digits = rawAccount.replace(/\D/g, '');
  if (!digits) return 'Not provided';
  const last4 = digits.slice(-4);
  return `••••••${last4}`;
}

export function isAdminRole(role: UserRole): boolean {
  return role !== 'member';
}

export function formatNgn(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Privacy-safe CSV exporter: excludes NIN, full bank details, and internal notes.
 * Contact fields (phone/email) are opt-in and only for authorized officers.
 */
export function buildPrivacySafeMemberCsv(
  members: MemberRecord[],
  options: { includeContact?: boolean } = {}
): string {
  const headers = [
    'Member ID',
    'Full Name',
    'LGA',
    'Ward',
    'Gender',
    'Age Group',
    'Occupation',
    'Role',
    'Status',
    'Membership Date',
  ];
  if (options.includeContact) {
    headers.push('Phone');
  }

  const rows = members.map((m) => {
    const base = [
      m.memberId,
      m.fullName,
      m.lga,
      m.ward,
      m.gender,
      m.ageGroup,
      m.occupation || '',
      m.roleTitle || '',
      m.status,
      m.membershipDate,
    ];
    if (options.includeContact) {
      base.push(m.phone);
    }
    return base.map(sanitizeCsvCell).join(',');
  });

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export type PermissionAction =
  | 'view_dashboard'
  | 'manage_members'
  | 'view_member_pii'
  | 'approve_members'
  | 'manage_leadership'
  | 'view_finance'
  | 'record_finance'
  | 'approve_bank_change'
  | 'manage_documents'
  | 'manage_events'
  | 'send_notices'
  | 'view_all_complaints'
  | 'view_audit_logs'
  | 'manage_settings'
  | 'export_csv';

export function canPerformAction(
  session: RoleSession,
  action: PermissionAction,
  targetScope?: { lga?: string; ward?: string; ownerUid?: string }
): boolean {
  const { role, assignedLga, assignedWard, uid } = session;

  if (role === 'super_admin') return true;

  switch (action) {
    case 'view_dashboard':
      return true;
    case 'view_member_pii':
      if (targetScope?.ownerUid && targetScope.ownerUid === uid) return true;
      if (role === 'state_admin' || role === 'secretary') return true;
      if (role === 'lga_admin') return Boolean(targetScope?.lga && targetScope.lga === assignedLga);
      if (role === 'ward_admin') {
        return Boolean(
          targetScope?.lga &&
            targetScope?.ward &&
            targetScope.lga === assignedLga &&
            targetScope.ward === assignedWard
        );
      }
      return false;
    case 'manage_members':
    case 'approve_members':
      if (role === 'state_admin' || role === 'secretary') return true;
      if (role === 'lga_admin') return !targetScope?.lga || targetScope.lga === assignedLga;
      if (role === 'ward_admin') {
        return (
          !targetScope?.lga ||
          (targetScope.lga === assignedLga && targetScope.ward === assignedWard)
        );
      }
      return false;
    case 'manage_leadership':
    case 'manage_documents':
      return role === 'state_admin' || role === 'secretary';
    case 'view_finance':
      if (role === 'state_admin' || role === 'treasurer' || role === 'auditor') return true;
      if (role === 'lga_admin') return !targetScope?.lga || targetScope.lga === assignedLga;
      return false;
    case 'record_finance':
      return role === 'state_admin' || role === 'treasurer';
    case 'approve_bank_change':
      return role === 'state_admin' || role === 'treasurer';
    case 'manage_events':
    case 'send_notices':
      if (role === 'state_admin' || role === 'secretary') return true;
      if (role === 'lga_admin') return !targetScope?.lga || targetScope.lga === assignedLga;
      return false;
    case 'view_all_complaints':
      return false; // Strictly restricted to Super Admin / Chairman
    case 'view_audit_logs':
      return role === 'state_admin' || role === 'auditor';
    case 'export_csv':
      return (
        role === 'state_admin' ||
        role === 'secretary' ||
        role === 'treasurer' ||
        role === 'auditor' ||
        role === 'lga_admin'
      );
    case 'manage_settings':
      return false;
    default:
      return false;
  }
}

export function filterMembersByRoleScope(
  members: MemberRecord[],
  session: RoleSession
): MemberRecord[] {
  if (
    session.role === 'super_admin' ||
    session.role === 'state_admin' ||
    session.role === 'secretary' ||
    session.role === 'auditor'
  ) {
    return members;
  }
  if (session.role === 'lga_admin') {
    return members.filter((m) => m.lga === session.assignedLga);
  }
  if (session.role === 'ward_admin') {
    return members.filter(
      (m) => m.lga === session.assignedLga && m.ward === session.assignedWard
    );
  }
  // Regular member or treasurer without member roster privileges sees only their own record
  return members.filter((m) => m.ownerUid === session.uid);
}

export function validateDualApproval(
  request: FinanceApprovalRequest,
  approverUid: string,
  twoFactorConfirmed: boolean
): { allowed: boolean; reason?: string } {
  if (request.status !== 'Pending') {
    return { allowed: false, reason: 'Request is already finalized and locked.' };
  }
  if (!twoFactorConfirmed) {
    return { allowed: false, reason: '2FA/OTP confirmation is required to approve.' };
  }
  if (request.proposedByUid === approverUid) {
    return {
      allowed: false,
      reason: 'A second distinct authorized approver is required (self-approval blocked).',
    };
  }
  return { allowed: true };
}

export function buildBroadcastDraft(event: EventRecord, language: Language): string {
  if (language === 'ha') {
    return `SANARWA DAGA DAURA ZONE PROGRESSIVE FORUM (DZPF)
Taro: ${event.title}
Karamar Hukuma: ${event.lga}
Wuri: ${event.venue}
Rana da Lokaci: ${event.date} da karfe ${event.time}
Ajanda: ${event.agenda}
Muna gayyatar dukkan mambobin da abin ya shafa su halarta a kan lokaci. Da fatan za a turo sakon tabbatarwa.`;
  }
  return `DZPF OFFICIAL NOTICE — ${event.lga.toUpperCase()}
Event: ${event.title}
Venue: ${event.venue}
Date & Time: ${event.date} at ${event.time}
Agenda: ${event.agenda}
All invited executives and members are kindly requested to attend promptly. — DZPF Secretariat`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function fetchApiJson<T = any>(
  url: string,
  options?: RequestInit
): Promise<{ data?: T; error?: string }> {
  try {
    const response = await fetch(url, options);
    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();

    if (!contentType.includes('application/json')) {
      if (response.status === 404) {
        return {
          error:
            'AI service is unavailable on this link (404). Please republish the app or open the live Development link so the server routes are active.',
        };
      }
      if (!response.ok) {
        return { error: `Server error (${response.status}): Please try again later.` };
      }
      return { error: 'Received invalid non-JSON response from server.' };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { error: 'Failed to parse server response. Please try again.' };
    }

    if (!response.ok) {
      return { error: parsed.error || `Request failed with status ${response.status}` };
    }

    return { data: parsed };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { error: 'Request took too long. Please check your network and try again.' };
    }
    return { error: err instanceof Error ? err.message : 'Network request failed.' };
  }
}

