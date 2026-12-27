import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAURA_LGAS,
  buildBroadcastDraft,
  buildPrivacySafeMemberCsv,
  canPerformAction,
  filterMembersByRoleScope,
  generateDocRef,
  generateMemberId,
  isAdminRole,
  maskAccountNumber,
  maskNin,
  sanitizeCsvCell,
  validateDualApproval,
} from '../src/lib/dzpfUtils.ts';
import { INITIAL_LEADERS, INITIAL_MEMBERS } from '../src/data/dzpfSeed.ts';
import type { FinanceApprovalRequest, MemberRecord, RoleSession } from '../src/lib/types.ts';

const SAMPLE_MEMBERS: MemberRecord[] = [
  {
    id: 'm1',
    memberId: 'DZPF/DR/0001',
    ownerUid: 'u-m1',
    fullName: 'Test Member Daura A',
    gender: 'Male',
    ageGroup: 'Adult',
    lga: 'Daura',
    ward: 'Sarkin Yara A',
    community: 'Kofar Baru',
    occupation: 'Teacher',
    roleTitle: 'Member',
    membershipDate: '2026-01-01',
    status: 'Active',
    phone: '0800-000-0001',
    ninLast4: '•••••••1234',
    photoConsent: false,
    dataConsent: true,
    history: [],
  },
  {
    id: 'm2',
    memberId: 'DZPF/DR/0002',
    ownerUid: 'u-m2',
    fullName: 'Test Member Daura Sabon Gari',
    gender: 'Female',
    ageGroup: 'Youth',
    lga: 'Daura',
    ward: 'Sabon Gari',
    community: 'Tudun Wada',
    occupation: 'Nurse',
    roleTitle: 'Member',
    membershipDate: '2026-01-02',
    status: 'Active',
    phone: '0800-000-0002',
    ninLast4: '•••••••5678',
    photoConsent: false,
    dataConsent: true,
    history: [],
  },
  {
    id: 'm3',
    memberId: 'DZPF/KK/0003',
    ownerUid: 'u-m3',
    fullName: 'Test Member Kankia',
    gender: 'Male',
    ageGroup: 'Youth',
    lga: 'Kankia',
    ward: 'Kankia',
    community: 'Kankia Central',
    occupation: 'Engineer',
    roleTitle: 'Member',
    membershipDate: '2026-01-03',
    status: 'Pending',
    phone: '0800-000-0003',
    ninLast4: '•••••••9999',
    photoConsent: false,
    dataConsent: true,
    history: [],
  },
];

test('covers all 12 Katsina North LGAs with unique codes', () => {
  assert.equal(DAURA_LGAS.length, 12);
  const codes = new Set(DAURA_LGAS.map((l) => l.code));
  assert.equal(codes.size, 12);
});

test('generates deterministic DZPF Member IDs and document references', () => {
  assert.equal(generateMemberId('Daura', 1), 'DZPF/DR/0001');
  assert.equal(generateMemberId("Mai'adua", 42), 'DZPF/MD/0042');
  assert.equal(generateMemberId('Bindawa', 105), 'DZPF/BD/0105');
  assert.equal(generateDocRef('SEC', 7, 2026), 'DZPF/HQ/SEC/2026/0007');
});

test('masks NIN and never exposes raw digits', () => {
  assert.equal(maskNin('12345678901'), '•••••••8901');
  assert.equal(maskNin(''), 'Not provided');
});

test('neutralizes CSV formula injection and strips NIN by default', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  const csv = buildPrivacySafeMemberCsv(SAMPLE_MEMBERS, { includeContact: false });
  assert.ok(!csv.includes('1234'), 'NIN digits must never appear in CSV');
  assert.ok(!csv.includes('0800-000-0001'), 'Phone excluded when opt-in is false');
  assert.ok(csv.includes('DZPF/DR/0001'));
});

test('enforces Ward Admin isolation: cannot view or manage other wards or LGAs', () => {
  const wardAdmin: RoleSession = {
    uid: 'u-ward',
    displayName: 'Ward Admin',
    email: 'ward@example.ng',
    role: 'ward_admin',
    assignedLga: 'Daura',
    assignedWard: 'Sarkin Yara A',
    twoFactorEnabled: true,
    isLiveAuth: true,
  };
  const visible = filterMembersByRoleScope(SAMPLE_MEMBERS, wardAdmin);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'm1');
  assert.equal(canPerformAction(wardAdmin, 'manage_members', { lga: 'Daura', ward: 'Sarkin Yara A' }), true);
  assert.equal(canPerformAction(wardAdmin, 'manage_members', { lga: 'Daura', ward: 'Sabon Gari' }), false);
  assert.equal(canPerformAction(wardAdmin, 'manage_members', { lga: 'Kankia', ward: 'Kankia' }), false);
  assert.equal(canPerformAction(wardAdmin, 'view_finance'), false);
  assert.equal(canPerformAction(wardAdmin, 'view_audit_logs'), false);
});

test('enforces LGA Admin isolation across the 12 LGAs', () => {
  const lgaAdmin: RoleSession = {
    uid: 'u-lga',
    displayName: 'Kankia Admin',
    email: 'kankia@example.ng',
    role: 'lga_admin',
    assignedLga: 'Kankia',
    twoFactorEnabled: true,
    isLiveAuth: true,
  };
  const visible = filterMembersByRoleScope(SAMPLE_MEMBERS, lgaAdmin);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].lga, 'Kankia');
  assert.equal(canPerformAction(lgaAdmin, 'view_member_pii', { lga: 'Daura', ward: 'Sabon Gari' }), false);
  assert.equal(canPerformAction(lgaAdmin, 'view_finance', { lga: 'Kankia' }), true);
  assert.equal(canPerformAction(lgaAdmin, 'view_finance', { lga: 'Daura' }), false);
});

test('enforces Auditor read-only access and zero mutations', () => {
  const auditor: RoleSession = {
    uid: 'u-aud',
    displayName: 'Auditor',
    email: 'auditor@example.ng',
    role: 'auditor',
    twoFactorEnabled: true,
    isLiveAuth: true,
  };
  assert.equal(canPerformAction(auditor, 'view_audit_logs'), true);
  assert.equal(canPerformAction(auditor, 'view_finance'), true);
  assert.equal(canPerformAction(auditor, 'manage_members'), false);
  assert.equal(canPerformAction(auditor, 'record_finance'), false);
  assert.equal(canPerformAction(auditor, 'manage_documents'), false);
});

test('enforces confidential complaint restriction to Super Admin only', () => {
  const secretary: RoleSession = {
    uid: 'u-sec',
    displayName: 'Secretary',
    email: 'sec@example.ng',
    role: 'secretary',
    twoFactorEnabled: true,
    isLiveAuth: true,
  };
  const superAdmin: RoleSession = {
    uid: 'u-super',
    displayName: 'Chairman',
    email: 'chair@example.ng',
    role: 'super_admin',
    twoFactorEnabled: true,
    isLiveAuth: true,
  };
  assert.equal(canPerformAction(secretary, 'view_all_complaints'), false);
  assert.equal(canPerformAction(superAdmin, 'view_all_complaints'), true);
});

test('enforces dual-approval governance (blocks self-approval, missing 2FA, terminal re-edit)', () => {
  const pendingReq: FinanceApprovalRequest = {
    id: 'apr-test',
    requestType: 'BankDetailUpdate',
    summary: 'Update reserve sub-account',
    proposedByUid: 'u-treasurer',
    proposedByName: 'Treasurer',
    twoFactorConfirmed: true,
    status: 'Pending',
    createdAt: '2026-12-20T00:00:00Z',
  };
  assert.equal(validateDualApproval(pendingReq, 'u-treasurer', true).allowed, false);
  assert.equal(validateDualApproval(pendingReq, 'u-chairman', false).allowed, false);
  assert.equal(validateDualApproval(pendingReq, 'u-chairman', true).allowed, true);

  const finalizedReq: FinanceApprovalRequest = { ...pendingReq, status: 'Approved' };
  assert.equal(validateDualApproval(finalizedReq, 'u-chairman', true).allowed, false);
});

test('builds bilingual English and Hausa broadcast drafts', () => {
  const ev = {
    id: 'e1',
    title: 'Zonal Summit',
    eventType: 'Summit' as const,
    lga: 'Daura' as const,
    venue: 'Daura Civic Hall',
    date: '2027-01-16',
    time: '10:00 AM',
    agenda: 'Annual review',
    owner: 'Secretariat',
    status: 'Upcoming' as const,
    attendance: {},
  };
  const en = buildBroadcastDraft(ev, 'en');
  const ha = buildBroadcastDraft(ev, 'ha');
  assert.ok(en.includes('DZPF OFFICIAL NOTICE'));
  assert.ok(ha.includes('SANARWA DAGA DAURA ZONE PROGRESSIVE FORUM'));
});

test('masks member bank account numbers and enforces strict member isolation', () => {
  assert.equal(maskAccountNumber('0123456789'), '••••••6789');
  assert.equal(maskAccountNumber(''), 'Not provided');
  assert.equal(isAdminRole('member'), false);
  assert.equal(isAdminRole('super_admin'), true);
  assert.equal(isAdminRole('treasurer'), true);

  const memberSession: RoleSession = {
    uid: 'u-m2',
    displayName: 'Regular Member',
    email: 'member@example.ng',
    role: 'member',
    twoFactorEnabled: false,
    isLiveAuth: true,
  };
  const visible = filterMembersByRoleScope(SAMPLE_MEMBERS, memberSession);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'm2');
  assert.equal(canPerformAction(memberSession, 'view_finance'), false);
  assert.equal(canPerformAction(memberSession, 'manage_settings'), false);
  assert.equal(canPerformAction(memberSession, 'view_audit_logs'), false);
  assert.equal(canPerformAction(memberSession, 'manage_members'), false);
  assert.equal(canPerformAction(memberSession, 'manage_documents'), false);
});

test('loads all 28 named DZPF members with exact ranks (blank when unranked) and updates Ward Secretary to Mustafa Sulaiman', () => {
  assert.equal(INITIAL_MEMBERS.length, 28);
  const wardSecLeader = INITIAL_LEADERS.find((l) => l.tier === 'ward_official' && l.position === 'Ward Secretary');
  assert.equal(wardSecLeader?.fullName, 'Mustafa Sulaiman');

  const ismail = INITIAL_MEMBERS.find((m) => m.fullName === 'Ismail Yahaya');
  assert.equal(ismail?.roleTitle, 'Coordinator');

  const mustafa = INITIAL_MEMBERS.find((m) => m.fullName === 'Mustafa Sulaiman');
  assert.equal(mustafa?.roleTitle, 'Ward Secretary');

  const unranked = INITIAL_MEMBERS.find((m) => m.fullName === 'Abbubakar 2go');
  assert.equal(unranked?.roleTitle, '');

  const last = INITIAL_MEMBERS[27];
  assert.equal(last.fullName, 'Abubakar Umar Alolo');
  assert.equal(last.roleTitle, '');
});

test('generates a valid .xlsx Excel workbook with recipient-selected date & time cells', async () => {
  const { buildLetterExcelBlob, buildLetterExcelRows } = await import('../src/lib/letterExport.ts');
  const payload = {
    filename: 'dzpf-vip-invitation-test',
    logoSrc: '',
    refNumber: 'DZPF/HQ/SEC/2026/0009',
    dateLabel: '26 December 2026',
    recipientName: 'Honourable Member',
    recipientAddress: 'Katsina State House of Assembly',
    subject: 'Courtesy Visit Request — DZPF',
    bodyText: 'Honourable Member,\n\nPlease select a date and time most convenient for you.',
    scheduleTitle: 'Visit Details & Recipient Scheduling',
    scheduleRows: [
      {
        label: 'Select Visit Date',
        value: 'At your convenience (Please select: ____ / ____ / 202__)',
        editableHint: true,
      },
      {
        label: 'Select Visit Time',
        value: 'At your convenience (Please select: ____ : ____ AM/PM)',
        editableHint: true,
      },
    ],
    signatories: [
      { name: 'Ismail Yahaya', role: 'Coordinator, DZPF' },
      { name: 'Babangida Aliyu', role: 'Secretary General, DZPF' },
    ],
    sheetName: 'VIP Invitation',
  };

  const rows = buildLetterExcelRows(payload);
  const flatText = rows
    .flat()
    .map((cell) => (cell && typeof cell === 'object' && 'value' in cell ? String(cell.value ?? '') : ''))
    .join('\n');

  assert.ok(flatText.includes('DAURA ZONE PROGRESSIVE FORUM (DZPF)'));
  assert.ok(flatText.includes('SELECT VISIT DATE'));
  assert.ok(flatText.includes('At your convenience (Please select: ____ / ____ / 202__)'));
  assert.ok(flatText.includes('ISMAIL YAHAYA'));
  assert.ok(flatText.includes('BABANGIDA ALIYU'));

  const blob = await buildLetterExcelBlob(payload);
  assert.ok(blob.size > 1000, 'Generated .xlsx blob should be non-empty');
  const headerBytes = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  assert.equal(headerBytes[0], 0x50); // 'P'
  assert.equal(headerBytes[1], 0x4b); // 'K' (ZIP/XLSX signature)
});

test('normalizes Nigerian phone numbers for WhatsApp reply links', async () => {
  const { normalizeWhatsAppDigits } = await import('../src/lib/letterExport.ts');
  assert.equal(normalizeWhatsAppDigits('08034415491'), '2348034415491');
  assert.equal(normalizeWhatsAppDigits('0803 441 5491'), '2348034415491');
  assert.equal(normalizeWhatsAppDigits('+234 803-441-5491'), '2348034415491');
  assert.equal(normalizeWhatsAppDigits(''), '');
});

test('builds multi-sheet Excel invitation with royal/standard RSVP reply slip and dynamic contact header', async () => {
  const { buildLetterExcelBlob, buildLetterExcelRows, buildReplySlipExcelRows } = await import(
    '../src/lib/letterExport.ts'
  );
  const royalPayload = {
    filename: 'dzpf-emir-invitation',
    logoSrc: '',
    refNumber: 'DZPF/HQ/SEC/2026/0010',
    dateLabel: '27 December 2026',
    recipientName: 'His Royal Highness, The Emir',
    recipientAddress: 'Emir Palace, Daura',
    subject: 'Royal Courtesy Visit Request — DZPF',
    bodyText: 'Your Royal Highness,\n\nWe humbly request a convenient date and time.',
    signatories: [
      { name: 'Ismail Yahaya', role: 'Coordinator, DZPF' },
      { name: 'Babangida Aliyu', role: 'Secretary General, DZPF' },
    ],
    sheetName: 'Emir Invitation',
    rsvpReply: {
      phone: '08099998888',
      email: 'palace-rsvp@dzpf.org',
      contactLabel: 'DZPF Protocol Desk',
      includeSlip: true,
      isTraditionalRuler: true,
    },
  };

  const letterRowsText = buildLetterExcelRows(royalPayload)
    .flat()
    .map((c) => (c && typeof c === 'object' && 'value' in c ? String(c.value ?? '') : ''))
    .join('\n');
  assert.ok(letterRowsText.includes('08099998888'));
  assert.ok(letterRowsText.includes('palace-rsvp@dzpf.org'));
  assert.ok(letterRowsText.includes('ATTACHED COPY — FILL-AND-SEND-BACK REPLY FORM'));
  assert.ok(letterRowsText.includes('CONFIRMED VISIT DATE *'));
  assert.ok(letterRowsText.includes('CONFIRMED VISIT TIME *'));
  assert.ok(letterRowsText.includes('DZPF Protocol Desk'));

  const replyRowsText = buildReplySlipExcelRows(royalPayload)
    .flat()
    .map((c) => (c && typeof c === 'object' && 'value' in c ? String(c.value ?? '') : ''))
    .join('\n');
  assert.ok(replyRowsText.includes('PALACE / MEETING VENUE'));
  assert.ok(replyRowsText.includes('PALACE SECRETARY / REP'));
  assert.ok(replyRowsText.includes('DZPF Protocol Desk'));
  assert.ok(replyRowsText.includes('08099998888'));
  assert.ok(replyRowsText.includes('palace-rsvp@dzpf.org'));

  const blob = await buildLetterExcelBlob(royalPayload);
  assert.ok(blob.size > 1500, 'Multi-sheet .xlsx blob should be non-empty');
  const headerBytes = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  assert.equal(headerBytes[0], 0x50);
  assert.equal(headerBytes[1], 0x4b);
});

test('generates printable HTML letter with tear-off RSVP slip, WhatsApp/Email form, and XSS escaping', async () => {
  const { buildPrintableLetterHtml } = await import('../src/lib/letterExport.ts');
  const html = buildPrintableLetterHtml(
    {
      filename: 'dzpf-vip-html',
      logoSrc: '',
      refNumber: 'DZPF/HQ/SEC/2026/0011',
      dateLabel: '27 December 2026',
      recipientName: 'Hon. <script>alert(1)</script> Member',
      recipientAddress: 'Katsina State House of Assembly',
      subject: 'Courtesy Visit Request',
      bodyText: 'Honourable Member,\n\nKindly confirm your preferred date and time.',
      scheduleTitle: 'Visit Details & Scheduling',
      scheduleRows: [
        { label: 'Select Visit Date', value: 'At your convenience', editableHint: true },
        { label: 'Select Visit Time', value: 'At your convenience', editableHint: true },
      ],
      signatories: [{ name: 'Ismail Yahaya', role: 'Coordinator, DZPF' }],
      rsvpReply: {
        phone: '08034415491',
        email: 'ismailyahaya4real@gmail.com',
        includeSlip: true,
        isTraditionalRuler: false,
      },
    },
    'data:image/png;base64,iVBORw0KGgo='
  );

  assert.ok(html.includes('id="btn-send-wa"'));
  assert.ok(html.includes('id="btn-send-mail"'));
  assert.ok(html.includes('id="btn-apply-print"'));
  assert.ok(html.includes('id="slip-date"'));
  assert.ok(html.includes('id="slip-time"'));
  assert.ok(html.includes('From (Dignitary)'));
  assert.ok(html.includes('href="#interactive-rsvp"'));
  assert.ok(html.includes('overflow: visible'));
  assert.ok(
    html.indexOf('<div class="sheet">') < html.indexOf('id="interactive-rsvp"'),
    'Interactive reply form should appear attached right below the invitation letter sheet'
  );
  assert.ok(html.includes('"waDigits":"2348034415491"'));
  assert.ok(!html.includes('<script>alert(1)</script>'), 'Must escape injected script tags in HTML');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('\\u003cscript\\u003ealert(1)\\u003c/script\\u003e'));
});

