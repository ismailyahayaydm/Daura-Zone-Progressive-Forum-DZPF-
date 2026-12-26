# DZPF Security Specification & Payload-First TDD

## 1. Core Data Invariants
1. **Least-Privilege Hierarchy Isolation**: An LGA Admin (`lga_admin`) can only read or mutate member records in their assigned `assignedLga`. A Ward Admin (`ward_admin`) is strictly restricted to matching `assignedLga` AND `assignedWard`.
2. **PII Split-Collection Isolation**: Sensitive personal identifiers (phone, email, masked NIN last-4, address) live strictly inside `/members/{memberDocId}/private/info` and are never readable by other regular members.
3. **Immutable Audit Trail**: `/auditLogs/{logId}` is append-only (`update: false`, `delete: false`). Nobody, including Super Admin, can alter or delete audit history via client SDK.
4. **Dual-Approval Finance Governance**: A `FinanceApprovalRequest` cannot be self-approved (`incoming().approverUid != existing().proposedByUid`), must confirm 2FA verification (`twoFactorConfirmed == true`), and locks after reaching `Approved` or `Rejected`.
5. **No Self-Assigned Privileges**: New `/users/{uid}` registrations cannot grant themselves `super_admin`, `state_admin`, `lga_admin`, `ward_admin`, `secretary`, `treasurer`, or `auditor`.
6. **Zero Sensitive Payment Credentials**: Schema forbids storing PINs, passwords, OTPs, CVVs, or card PAN numbers anywhere in Firestore.
7. **Temporal & Schema Integrity**: Every create/update validates server `request.time`, strict `keys().hasOnly(...)` allowlists, explicit string `.size()` bounds, and regex-validated IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: User creates `/users/u1` with `{ role: "super_admin" }` → **DENIED** (must be `member` unless created by Super Admin).
2. **Cross-Ward Access Breach**: Ward Admin (`Daura / Sarkin Yara A`) requests `/members/m2` in `Daura / Sabon Gari` → **DENIED**.
3. **Cross-LGA Access Breach**: LGA Admin (`Kankia`) lists `/members` where `lga == "Daura"` → **DENIED**.
4. **Shadow Field Injection ("Ghost Field")**: Member updates own profile adding `{ status: "Active", isVerified: true }` → **DENIED** (`affectedKeys().hasOnly` rejects).
5. **Email Spoofing Attack**: Token presents `email: "ismailyahaya4real@gmail.com"` with `email_verified: false` → **DENIED**.
6. **PII Snooping by Peer Member**: Member A reads `/members/memberB/private/info` → **DENIED**.
7. **Self-Approval of Bank Change**: Treasurer proposes bank update and attempts to set `approverUid = proposedByUid, status = "Approved"` → **DENIED**.
8. **Audit Log Tampering / Deletion**: Super Admin attempts `deleteDoc(/auditLogs/log1)` or `updateDoc` → **DENIED**.
9. **Resource Poisoning via Oversized ID**: Attacker writes `/members/` + 1500-char ID → **DENIED** (`isValidId()` rejects > 128 chars).
10. **Value Poisoning on Status Field**: Attacker sets `status: 12345` or 500KB string → **DENIED** (`isValidMember()` rejects).
11. **Confidential Complaint Leak**: Peer Member reads `/complaints/case1` filed by another member → **DENIED**.
12. **Terminal State Re-Opening**: Treasurer updates already-`Approved` `financeApprovalRequests/r1` back to `Pending` → **DENIED**.

## 3. Verification Runner
See `tests/rbac-and-rules.test.ts` (run via `npm test`) for automated unit tests validating all RBAC scope boundaries, dirty-dozen rules logic, dual-approval enforcement, Member ID auto-generation, privacy-safe CSV field exclusion, and AI drafting guardrails.
