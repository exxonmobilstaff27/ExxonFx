export type UserRole = 'trader' | 'admin';
export type AccountStatus = 'active' | 'restricted' | 'suspended';
export type KycTier = 'Tier 1' | 'Tier 2' | 'Institutional';
export type MfaMethod = 'none' | 'totp' | 'biometric' | 'hardware_key';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  kycTier: KycTier;
  mfaEnabled: boolean;
  mfaMethod: MfaMethod;
  biometricEnrolled: boolean;
  pushNotificationsEnabled: boolean;
  cashUsdBalance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PortfolioHolding {
  id: string;
  assetSymbol: string;
  assetName: string;
  quantity: number;
  avgCostUsd: number;
  updatedAt?: unknown;
}

export type WalletProvider =
  | 'Panama Cold Vault'
  | 'Ledger Hardware'
  | 'MetaMask'
  | 'Phantom'
  | 'Coinbase Wallet';

export type WalletNetwork = 'Bitcoin' | 'Ethereum' | 'Solana' | 'Polygon' | 'Arbitrum';

export interface ConnectedWallet {
  id: string;
  ownerId: string;
  label: string;
  provider: WalletProvider;
  network: WalletNetwork;
  address: string;
  status: 'connected' | 'verified' | 'locked';
  createdAt?: unknown;
}

export type TradeSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop_limit';
export type TradeStatus = 'filled' | 'open' | 'pending' | 'flagged' | 'cancelled';

export interface TradeOrder {
  id: string;
  userId: string;
  userEmail: string;
  pair: string;
  baseAsset: string;
  side: TradeSide;
  orderType: OrderType;
  quantity: number;
  priceUsd: number;
  totalUsd: number;
  feeUsd: number;
  status: TradeStatus;
  complianceNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'admin_credit'
  | 'admin_debit'
  | 'trade_update'
  | 'account_update'
  | 'support_update'
  | 'ad_update';

export type TransactionStatus = 'completed' | 'pending' | 'flagged' | 'rejected' | 'info';

export interface CustomerTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  detail: string;
  amountUsd: number;
  status: TransactionStatus;
  performedBy: string;
  performedByRole: 'admin' | 'client';
  readByUser: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminSeat {
  seatKey: string;
  email: string;
  displayName: string;
  roleLabel: string;
  status: 'active' | 'revoked';
  addedBy: string;
  linkedUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const MAX_ADMIN_SEATS = 5;

export function emailToSeatKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 120);
}

export type TicketCategory =
  | 'Trading & Execution'
  | 'Wallet & Custody'
  | 'MFA & Security'
  | 'Account & KYC';

export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  category: TicketCategory;
  priority: 'normal' | 'urgent';
  status: TicketStatus;
  lastMessage: string;
  assignedDesk: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'specialist' | 'admin';
  body: string;
  createdAt?: unknown;
}

export interface MarketAsset {
  symbol: string;
  name: string;
  pair: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24hUsd: number;
  marketCapUsd: number;
  bestBid?: number;
  bestAsk?: number;
  open24h?: number;
  lastUpdatedMs?: number;
}

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
  depthPct: number;
}

export interface MarketTradePrint {
  id: string;
  pair: string;
  price: number;
  size: number;
  side: 'buy' | 'sell';
  timeMs: number;
}

export interface LiveOrderBookSnapshot {
  asks: OrderBookLevel[];
  bids: OrderBookLevel[];
  spreadUsd: number;
  spreadPct: number;
  isRealBook: boolean;
}

export type AdPlacement = 'overview_spotlight' | 'trading_banner' | 'market_feed';
export type AdTargetView = 'trading' | 'wallet' | 'mobile' | 'support';
export type AdStatus = 'active' | 'paused' | 'rejected';

export interface AdCampaign {
  id: string;
  ownerId: string;
  ownerEmail: string;
  advertiserName: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
  targetView: AdTargetView;
  targetPair: string;
  placement: AdPlacement;
  dailyBudgetUsd: number;
  impressions: number;
  clicks: number;
  status: AdStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  assetPattern: /^[A-Z0-9]+$/,
  displayNameMax: 100,
  walletLabelMax: 64,
  walletAddressMin: 10,
  walletAddressMax: 128,
  complianceNoteMax: 300,
  txTitleMax: 120,
  txDetailMax: 400,
  ticketSubjectMin: 3,
  ticketSubjectMax: 160,
  ticketMessageMax: 2000,
  adAdvertiserMax: 80,
  adHeadlineMax: 120,
  adBodyMax: 260,
  adCtaMax: 32,
} as const;
