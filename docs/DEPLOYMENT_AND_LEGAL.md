# Daura Zone Progressive Forum (DZPF) — Architecture, Operations, Legal & Deployment Guide

## 1. System Architecture
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React, `qrcode` (browser-side QR verification matrix).
- **Backend Server (`server.ts`)**: Express serving static production builds (`dist/`), Vite dev middleware in development, basic security headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`), per-IP rate limiting on AI drafting, and server-side Gemini API integration (`/api/draft-letter` via `@google/genai` Interactions API using `gemini-helium` with `store: false`).
- **Database & Auth**: Firebase Authentication (Google Sign-In with verified email checks) and Cloud Firestore Enterprise Edition (`firebase-blueprint.json` + `firestore.rules`).

### Data Model & Split PII Strategy
1. `/users/{userId}` — Trusted RBAC role & geographic scope (`assignedLga`, `assignedWard`).
2. `/members/{memberDocId}` — Operational directory fields (name, LGA, ward, ID `DZPF/[CODE]/0001`, status, consents).
3. `/members/{memberDocId}/private/info` — Isolated PII sub-document (phone, email, masked NIN last-4, address). Peer members cannot read this path.
4. `/leaders/{leaderId}` — BoT, Advisory Council, Zonal ExCo (15 positions), Standing Committees (4), LGA Coordinators (12), Ward Officials.
5. `/finance/{txId}` & `/financeApprovalRequests/{reqId}` — Income/expense ledger (zero PIN/OTP/CVV/card fields) plus dual-approval queue requiring distinct second approver + 2FA confirmation.
6. `/documents/{docId}` — Constitution, Minutes, Certificates, Letters, Invitations with unique reference numbers.
7. `/events/{eventId}`, `/notices/{noticeId}`, `/complaints/{complaintId}` (restricted), `/privacyRequests/{reqId}`, `/auditLogs/{logId}` (append-only, immutable).

## 2. API Reference
- `GET /api/health` — Returns `{ status: "ok", geminiConfigured: boolean }`.
- `POST /api/draft-letter` — Drafts formal English (`en`) or Hausa (`ha`) letters/invitations/confirmations using provided facts only. Leaves `[TO BE PROVIDED]` / `[DON CIKAWA]` placeholders instead of inventing details. Rate-limited (20 req/min/IP).

## 3. Running Automated Tests
```bash
npm test
```
Executes `tests/rbac-and-rules.test.ts` validating:
- All 8 role permissions and Ward/LGA isolation
- Dual-approval self-approval block, 2FA gate, and terminal state lock
- Member ID auto-generation for all 12 LGAs
- NIN masking and privacy-safe CSV export (formula injection neutralization + PII exclusion)
- Bilingual English/Hausa broadcast drafting

## 4. Hosting, Domain & Ongoing Operating Requirements
- **Hosting**: Cloud Run or equivalent managed Node.js 22+ container hosting with HTTPS/TLS forced.
- **Domain**: Register an official `.org.ng` or `.ng` domain (e.g., `dzpf.org.ng`) via a NiRA-accredited registrar.
- **Secrets Management**: Store `GEMINI_API_KEY` and any future payment webhook secrets strictly in Google Cloud Secret Manager / AI Studio Secrets — never in source control or `VITE_*` variables.
- **Backups & Recovery**: Enable scheduled daily Firestore exports to a separate restricted Cloud Storage bucket; perform quarterly restore drills to a staging database and verify integrity checksums before relying on backups.
- **Monitoring & Admin Hardening**: Enable Firebase App Check, enforce 2FA on all executive Google Workspace accounts, and set a 30-minute idle session timeout for privileged portals.

## 5. Open Decisions Awaiting DZPF Leadership
Before deploying for real members, leadership must confirm:
1. **Payment Provider**: Preferred CBN-licensed provider (Paystack, Flutterwave, Remita, Interswitch, etc.), webhook reconciliation flow, and payout approval thresholds.
2. **Registration & Dues Policy**: Exact registration fee, monthly dues amount, waiver rules, renewal cadence, and approval chain (Ward → LGA → Zonal Secretary).
3. **Governing Rules Interpretation**: Constitutional quorum, tenure/term limits, suspension appeal process, and whether NIN verification is mandatory.
4. **Official Artifacts**: Final vector crest, real signatory names/images, CAC Incorporated Trustees certificate PDF, and official bank trust account.

## 6. Legal & Security Review Checklist (Qualified Lawyer / Security Specialist Required)
- **Nigeria Data Protection Act (NDPA) 2023**: Engage Nigerian legal counsel to validate lawful basis, privacy notice wording (EN & HA), Data Protection Officer (DPO) registration requirements with the NDPC, data-retention schedule, and breach-notification timelines (72-hour reporting considerations).
- **CAMA 2020 (Part F — Incorporated Trustees)**: Confirm CAC filing compliance, annual returns, and whether any online fundraising or grant receipt requires additional disclosures.
- **Independent Security Review**: Have a qualified security engineer penetration-test `firestore.rules`, verify server-side payment provider HMAC webhooks before marking any transaction `Confirmed`, and verify zero sensitive data appears in logs or CSV exports.

## 7. Quick User Guide (Executives & Members)
- **Language Toggle**: Switch seamlessly between **English (EN)** and **Hausa (HA)** from the top-right bar.
- **Executive Actions**: Use **Overview** quick actions to register a member, preview/print a QR-verified **Front & Back ID Card**, record dues/expenses, or publish targeted LGA notices.
- **Official Correspondence**: Open **Document Vault → Official Letterhead & AI**, enter verified facts only, generate an English or Hausa draft, **review every line**, tick the admin approval checkbox, and print/save as PDF.
- **Role Testing**: Visit **Settings & RBAC** to simulate all 8 roles and verify how Ward Admins, LGA Admins, Treasurers, Members, and Auditors are restricted.
