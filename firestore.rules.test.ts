/**
 * Phase 0: Dirty Dozen Adversarial Security Verification Matrix
 * Maps each adversarial payload from security_spec.md to the exact rule gate
 * in firestore.rules that guarantees PERMISSION_DENIED.
 */
export interface DirtyDozenCheck {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcingGate: string;
}

export const DIRTY_DOZEN_CHECKS: DirtyDozenCheck[] = [
  {
    id: 1,
    name: 'Role Escalation on Registration',
    targetPath: '/users/uidA',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: "incoming().role == 'trader' || isAdmin()"
  },
  {
    id: 2,
    name: 'Self-Modification of Role/Status',
    targetPath: '/users/uidA',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'affectedKeys().hasOnly([...]) && incoming().role == existing().role'
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    targetPath: '/users/uidB',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'isOwner(userId) || isAdmin()'
  },
  {
    id: 4,
    name: 'Unverified Email Admin Spoof',
    targetPath: '/users/uidAdmin',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'isVerified() checks request.auth.token.email_verified == true'
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection',
    targetPath: '/trades/t1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'data.keys().hasOnly([...]) inside isValidTradeOrder(incoming())'
  },
  {
    id: 6,
    name: 'Trade Owner Spoofing',
    targetPath: '/trades/t1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().userId == request.auth.uid'
  },
  {
    id: 7,
    name: 'Negative Trade Quantity / Price',
    targetPath: '/trades/t1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'data.quantity > 0 && data.priceUsd > 0 inside isValidTradeOrder'
  },
  {
    id: 8,
    name: 'Terminal Trade Tampering',
    targetPath: '/trades/t1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: "existing().status == 'open'"
  },
  {
    id: 9,
    name: 'Blanket Trade Query Scraping',
    targetPath: '/trades',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'existing().userId == request.auth.uid || isAdmin()'
  },
  {
    id: 10,
    name: 'ID Poisoning on Wallets',
    targetPath: '/users/uidA/wallets/<oversized>',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: "isValidId(walletId) enforces size <= 128 && ^[a-zA-Z0-9_\\-]+$"
  },
  {
    id: 11,
    name: 'Timestamp Forgery on Support Ticket',
    targetPath: '/supportTickets/s1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().createdAt == request.time && incoming().updatedAt == request.time'
  },
  {
    id: 12,
    name: 'Cross-Tenant Support Message Injection',
    targetPath: '/supportTickets/ticketB/messages/m1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcingGate: 'get(/databases/$(database)/documents/supportTickets/$(ticketId)).data.userId == request.auth.uid'
  }
];
