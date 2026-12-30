# Jerry Panama — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **User Identity Isolation**: A client may only read/write `/users/{userId}`, `/users/{userId}/holdings/{assetId}`, and `/users/{userId}/wallets/{walletId}` if `request.auth.uid == userId` and `email_verified == true`, or if `isAdmin()`.
2. **Privilege Escalation Prevention**: Self-creating a user account MUST force `role == 'trader'` and `status == 'active'`. Only `isAdmin()` may modify `role`, `status`, or `kycTier`.
3. **Trade Ledger Integrity**: Every trade created by a client MUST set `userId == request.auth.uid`, positive numeric `quantity`, `priceUsd`, and `totalUsd`, and cannot be created with `status == 'flagged'`. Clients may only cancel their own `'open'` orders; `'filled'` and `'flagged'` are terminal for non-admins.
4. **Support Ticket Isolation**: A client may only list/get/update their own `/supportTickets/{ticketId}` (`resource.data.userId == request.auth.uid`). Messages in `/supportTickets/{ticketId}/messages/{messageId}` inherit parent ticket ownership via `get()`.
5. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All document IDs must satisfy `^[a-zA-Z0-9_\\-]+$` and length `<= 128`. All strings enforce explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Escalation on Registration**: `POST /users/uidA` with `{ role: 'admin' }` -> `PERMISSION_DENIED`.
2. **Self-Modification of Role/Status**: `PATCH /users/uidA` with `{ role: 'admin', status: 'active' }` by non-admin -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: `GET /users/uidB` authenticated as `uidA` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoof**: `GET /users/uidAdmin` with `email == 'exxonmobilstaff27@gmail.com'` and `email_verified == false` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: `POST /trades/t1` with valid trade fields plus `{ isPromoted: true }` -> `PERMISSION_DENIED`.
6. **Trade Owner Spoofing**: `POST /trades/t1` by `uidA` with `{ userId: 'uidB' }` -> `PERMISSION_DENIED`.
7. **Negative Trade Quantity / Price**: `POST /trades/t1` with `{ quantity: -5, priceUsd: 100 }` -> `PERMISSION_DENIED`.
8. **Terminal Trade Tampering**: `PATCH /trades/t1` (where `status == 'filled'`) by `uidA` attempting `{ status: 'cancelled' }` -> `PERMISSION_DENIED`.
9. **Blanket Query Scraping**: `LIST /trades` without `where('userId', '==', uidA)` as non-admin -> `PERMISSION_DENIED`.
10. **ID Poisoning**: `PUT /users/uidA/wallets/<2KB string>` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: `POST /supportTickets/s1` with client-backdated `createdAt` -> `PERMISSION_DENIED`.
12. **Cross-Tenant Support Message Injection**: `POST /supportTickets/ticketBelongingToB/messages/m1` by `uidA` -> `PERMISSION_DENIED`.
