import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ShieldCheck,
  Users,
  Activity,
  Headphones,
  ArrowLeftRight,
  UserPlus,
  Trash2,
  Mail,
  ClipboardList,
  Settings,
  RotateCcw,
  Lock,
  BarChart3,
  Upload,
  Plus,
  Phone,
  Building2,
  HardDrive,
} from 'lucide-react';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  buildFirestoreErrorInfo,
  connectGmailForAdmin,
  db,
  hasGmailAccessToken,
  OperationType,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import {
  DEFAULT_BROKER_NAME,
  DEFAULT_INSTITUTIONAL_NAME,
  DEFAULT_OFFICE_ADDRESS,
  DEFAULT_SUPPORT_EMAIL,
  loadSupportSettings,
  resetSupportSettings,
  saveSupportSettings,
} from '../lib/supportSettings';
import {
  buildCustomerUpdateEmail,
  sendCustomerGmail,
  type CustomerGmailPayload,
} from '../lib/gmailService';
import { GmailConfirmModal, GoogleSignInMark } from './GmailConfirmModal';
import { ExxonFxLogo } from './ExxonFxLogo';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';
import { GoogleDriveVault } from './GoogleDriveVault';
import { formatAssetQty, formatUsd } from '../lib/marketData';
import {
  emailToSeatKey,
  FIELD_LIMITS,
  MAX_ADMIN_SEATS,
  type AccountStatus,
  type AdminSeat,
  type CustomerTransaction,
  type KycTier,
  type SupportTicket,
  type TicketStatus,
  type TradeOrder,
  type TradeStatus,
  type TransactionStatus,
  type TransactionType,
  type UserAccount,
  type UserRole,
} from '../types/broker';

interface AdminPanelProps {
  user: User | null;
  profile: UserAccount | null;
  isAuthorizedAdmin: boolean;
  onRequireSignIn: () => void;
  onRefreshVerification: () => Promise<void>;
}

const getSeconds = (ts: unknown): number => {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds);
  }
  return 0;
};

const formatDateTime = (ts: unknown): string => {
  const sec = getSeconds(ts);
  if (!sec) return 'Just now';
  return new Date(sec * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

type AdminTab = 'analytics' | 'users' | 'enquiries' | 'transactions' | 'trades' | 'tickets' | 'drive' | 'team' | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  profile,
  isAuthorizedAdmin,
  onRefreshVerification,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [allTrades, setAllTrades] = useState<TradeOrder[]>([]);
  const [allTickets, setAllTickets] = useState<SupportTicket[]>([]);
  const [adminSeats, setAdminSeats] = useState<AdminSeat[]>([]);
  const [activeAdminUids, setActiveAdminUids] = useState<Set<string>>(new Set());

  const [selectedCustomerUid, setSelectedCustomerUid] = useState<string>('');
  const [customerTransactions, setCustomerTransactions] = useState<CustomerTransaction[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [tradeFilter, setTradeFilter] = useState<'all' | TradeStatus | 'high_value'>('all');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<'all' | TicketStatus>('all');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});
  const [replyInput, setReplyInput] = useState<Record<string, string>>({});

  // Discreet Admin Sign-In form (never pre-filled or hardcoded)
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminAuthBusy, setAdminAuthBusy] = useState(false);

  // Admin Balance / Transaction Form
  const [txType, setTxType] = useState<'admin_credit' | 'admin_debit' | 'account_update'>('admin_credit');
  const [txStatus, setTxStatus] = useState<TransactionStatus>('completed');
  const [txAmount, setTxAmount] = useState('5000');
  const [txTitle, setTxTitle] = useState('Desk Balance Adjustment');
  const [txDetail, setTxDetail] = useState('Processed by ExxonFx operations desk.');

  // Add Admin Seat Form (up to 5 seats total)
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRoleLabel, setNewAdminRoleLabel] = useState('Operations Admin');

  // Platform Brand, Institutional & Support Settings (editable by owner admin)
  const initialSupport = loadSupportSettings();
  const [brokerNameDraft, setBrokerNameDraft] = useState(initialSupport.brokerName);
  const [institutionalNameDraft, setInstitutionalNameDraft] = useState(initialSupport.institutionalName);
  const [officeAddressDraft, setOfficeAddressDraft] = useState(initialSupport.officeAddress);
  const [logoDataUrlDraft, setLogoDataUrlDraft] = useState(initialSupport.logoDataUrl);
  const [logoUrlInput, setLogoUrlInput] = useState(
    initialSupport.logoDataUrl.startsWith('http') ? initialSupport.logoDataUrl : ''
  );
  const [supportEmailDraft, setSupportEmailDraft] = useState(initialSupport.supportEmail);
  const [supportPhonesDraft, setSupportPhonesDraft] = useState<string[]>(initialSupport.supportPhones);
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [supportHoursDraft, setSupportHoursDraft] = useState(initialSupport.supportHours);
  const [deskNameDraft, setDeskNameDraft] = useState(initialSupport.deskName);

  // Gmail direct sending state (in-memory token only)
  const [gmailConnected, setGmailConnected] = useState<boolean>(() => hasGmailAccessToken());
  const [gmailConnecting, setGmailConnecting] = useState<boolean>(false);
  const [gmailDraft, setGmailDraft] = useState<CustomerGmailPayload | null>(null);

  const [busy, setBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const actorLabel = useMemo(
    () => (user?.email || profile?.email || 'Administrator').slice(0, 200),
    [user?.email, profile?.email]
  );

  const handleResetAdminView = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setTradeFilter('all');
    setEnquiryStatusFilter('all');
    setActionFeedback(null);
    setActiveTab('users');
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setActionFeedback({ type: 'error', text: 'Please select a PNG, JPG, WebP, or SVG image file.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;
      if (file.type === 'image/svg+xml') {
        setLogoDataUrlDraft(rawUrl);
        setLogoUrlInput('');
        setActionFeedback({ type: 'success', text: 'Custom logo loaded. Click Save Brand & Support Settings to apply everywhere.' });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setLogoDataUrlDraft(canvas.toDataURL('image/png'));
          setLogoUrlInput('');
          setActionFeedback({
            type: 'success',
            text: 'Logo resized and ready. Click Save Brand & Support Settings to update the site and emails.',
          });
        }
      };
      img.onerror = () => {
        setActionFeedback({ type: 'error', text: 'Could not read that image file. Try another PNG or JPG.' });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAddSupportPhone = () => {
    const clean = newPhoneInput.trim();
    if (clean.length < 5) {
      setActionFeedback({ type: 'error', text: 'Enter a valid support phone number.' });
      return;
    }
    if (supportPhonesDraft.includes(clean)) {
      setNewPhoneInput('');
      return;
    }
    if (supportPhonesDraft.length >= 8) {
      setActionFeedback({ type: 'error', text: 'You can add up to 8 support phone numbers.' });
      return;
    }
    setSupportPhonesDraft((prev) => [...prev, clean]);
    setNewPhoneInput('');
  };

  const handleRemoveSupportPhone = (phone: string) => {
    setSupportPhonesDraft((prev) => prev.filter((p) => p !== phone));
  };

  const handleSaveSupportSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = supportEmailDraft.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setActionFeedback({ type: 'error', text: 'Enter a valid support email address.' });
      return;
    }
    const resolvedLogo = logoUrlInput.trim() || logoDataUrlDraft;
    const saved = saveSupportSettings({
      brokerName: brokerNameDraft.trim() || DEFAULT_BROKER_NAME,
      institutionalName: institutionalNameDraft.trim() || DEFAULT_INSTITUTIONAL_NAME,
      officeAddress: officeAddressDraft.trim() || DEFAULT_OFFICE_ADDRESS,
      logoDataUrl: resolvedLogo,
      supportEmail: cleanEmail,
      supportPhones: supportPhonesDraft,
      supportHours: supportHoursDraft.trim(),
      deskName: deskNameDraft.trim(),
    });
    setLogoDataUrlDraft(saved.logoDataUrl);
    setActionFeedback({
      type: 'success',
      text: `Saved ${saved.brokerName} (${saved.institutionalName}) branding, logo, and support contacts across the platform and emails.`,
    });
  };

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError(null);
    if (!adminEmailInput.trim() || !adminPasswordInput) {
      setAdminAuthError('Enter your administrator email and password.');
      return;
    }
    setAdminAuthBusy(true);
    try {
      await signInWithEmail(adminEmailInput.trim(), adminPasswordInput);
      setAdminPasswordInput('');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
        setAdminAuthError('Invalid credentials. Check your email and password or sign in with Google.');
      } else {
        setAdminAuthError('Unable to sign in right now. Verify your credentials and try again.');
      }
    } finally {
      setAdminAuthBusy(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setAdminAuthError(null);
    setAdminAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      setAdminAuthError('Google sign-in was cancelled or blocked. Allow popups and try again.');
    } finally {
      setAdminAuthBusy(false);
    }
  };

  useEffect(() => {
    setGmailConnected(hasGmailAccessToken());
  }, [user?.uid]);

  const handleConnectGmail = async (): Promise<boolean> => {
    setGmailConnecting(true);
    setActionFeedback(null);
    try {
      await connectGmailForAdmin();
      setGmailConnected(true);
      setActionFeedback({
        type: 'success',
        text: 'Gmail connected. You can now send direct customer update emails with confirmation.',
      });
      return true;
    } catch (err) {
      setGmailConnected(hasGmailAccessToken());
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to connect Gmail. Please allow popups and try again.',
      });
      return false;
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleConfirmSendGmail = async (finalDraft: CustomerGmailPayload) => {
    try {
      await sendCustomerGmail(finalDraft);
      setGmailDraft(null);
      setActionFeedback({
        type: 'success',
        text: `Gmail sent directly to ${finalDraft.to}.`,
      });
    } catch (err) {
      if (err instanceof Error && (err as Error & { code?: string }).code === 'TOKEN_EXPIRED') {
        setGmailConnected(false);
      }
      throw err;
    }
  };

  // Real-time admin listeners (gated strictly on isAuthorizedAdmin)
  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setUsersList([]);
      setAllTrades([]);
      setAllTickets([]);
      setAdminSeats([]);
      setActiveAdminUids(new Set());
      return;
    }

    const handleErr = (op: OperationType, path: string) => (err: unknown) => {
      const info = buildFirestoreErrorInfo(err, op, path);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({
        type: 'error',
        text: `Permission or sync issue reading ${path}. Confirm your admin session is active.`,
      });
    };

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as UserAccount),
            uid: d.id,
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setUsersList(list);
        setSelectedCustomerUid((prev) => prev || list[0]?.uid || '');
      },
      handleErr(OperationType.LIST, 'users')
    );

    const unsubTrades = onSnapshot(
      query(collection(db, 'trades'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TradeOrder, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setAllTrades(list);
      },
      handleErr(OperationType.LIST, 'trades')
    );

    const unsubTickets = onSnapshot(
      query(collection(db, 'supportTickets'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.updatedAt) - getSeconds(a.updatedAt));
        setAllTickets(list);
      },
      handleErr(OperationType.LIST, 'supportTickets')
    );

    const unsubSeats = onSnapshot(
      query(collection(db, 'adminSeats'), limit(10)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as AdminSeat),
            seatKey: d.id,
          }))
          .sort((a, b) => {
            if (a.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return -1;
            if (b.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return 1;
            return getSeconds(b.createdAt) - getSeconds(a.createdAt);
          });
        setAdminSeats(list);
      },
      handleErr(OperationType.LIST, 'adminSeats')
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(10)),
      (snap) => {
        setActiveAdminUids(new Set(snap.docs.map((d) => d.id)));
      },
      handleErr(OperationType.LIST, 'admins')
    );

    return () => {
      unsubUsers();
      unsubTrades();
      unsubTickets();
      unsubSeats();
      unsubAdmins();
    };
  }, [isAuthorizedAdmin]);

  // Live listener for selected customer's transaction ledger
  useEffect(() => {
    if (!isAuthorizedAdmin || !selectedCustomerUid) {
      setCustomerTransactions([]);
      return;
    }

    const unsub = onSnapshot(
      query(collection(db, 'users', selectedCustomerUid, 'transactions'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CustomerTransaction, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setCustomerTransactions(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(
          err,
          OperationType.LIST,
          `users/${selectedCustomerUid}/transactions`
        );
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );
    return unsub;
  }, [isAuthorizedAdmin, selectedCustomerUid]);

  const activeAdminSeats = useMemo(
    () => adminSeats.filter((s) => s.status === 'active'),
    [adminSeats]
  );

  const selectedCustomer = useMemo(
    () => usersList.find((u) => u.uid === selectedCustomerUid) ?? null,
    [usersList, selectedCustomerUid]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return usersList.filter((u) => {
      const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
      const matchesQuery =
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [usersList, searchQuery, statusFilter]);

  const filteredTrades = useMemo(() => {
    return allTrades.filter((t) => {
      if (tradeFilter === 'all') return true;
      if (tradeFilter === 'high_value') return t.totalUsd >= 10000;
      return t.status === tradeFilter;
    });
  }, [allTrades, tradeFilter]);

  const onboardingEnquiries = useMemo(
    () => allTickets.filter((t) => t.category === 'Account & KYC'),
    [allTickets]
  );

  const filteredOnboardingEnquiries = useMemo(
    () =>
      onboardingEnquiries.filter((e) =>
        enquiryStatusFilter === 'all' ? true : e.status === enquiryStatusFilter
      ),
    [onboardingEnquiries, enquiryStatusFilter]
  );

  const generalTickets = useMemo(
    () => allTickets.filter((t) => t.category !== 'Account & KYC'),
    [allTickets]
  );

  const adminMetrics = useMemo(() => {
    const totalVolume = allTrades
      .filter((t) => t.status === 'filled')
      .reduce((acc, t) => acc + t.totalUsd, 0);
    const pendingOrFlagged = allTrades.filter(
      (t) => t.status === 'flagged' || t.status === 'pending'
    ).length;
    const openTickets = allTickets.filter((t) => t.status !== 'resolved').length;
    const openEnquiries = onboardingEnquiries.filter((t) => t.status !== 'resolved').length;
    return {
      totalUsers: usersList.length,
      totalVolume,
      pendingOrFlagged,
      openTickets,
      openEnquiries,
      activeSeats: Math.max(activeAdminSeats.length, activeAdminUids.size, 1),
    };
  }, [usersList, allTrades, allTickets, onboardingEnquiries, activeAdminSeats, activeAdminUids]);

  const queueTransactionWrite = (
    batch: ReturnType<typeof writeBatch>,
    targetUid: string,
    payload: {
      type: TransactionType;
      title: string;
      detail: string;
      amountUsd: number;
      status: TransactionStatus;
    }
  ) => {
    const txRef = doc(collection(db, 'users', targetUid, 'transactions'));
    batch.set(txRef, {
      userId: targetUid,
      type: payload.type,
      title: payload.title.slice(0, FIELD_LIMITS.txTitleMax),
      detail: payload.detail.slice(0, FIELD_LIMITS.txDetailMax),
      amountUsd: Number(Math.max(0, payload.amountUsd).toFixed(2)),
      status: payload.status,
      performedBy: actorLabel,
      performedByRole: 'admin',
      readByUser: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const handleBroadcastNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionFeedback(null);
    const title = broadcastTitle.trim();
    const message = broadcastMessage.trim();
    if (!title || !message) {
      setActionFeedback({
        type: 'error',
        text: 'Enter both an announcement headline and message before broadcasting.',
      });
      return;
    }
    const recipients = usersList.slice(0, 40);
    if (recipients.length === 0) {
      setActionFeedback({
        type: 'error',
        text: 'No registered customer accounts available to receive this broadcast.',
      });
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      recipients.forEach((recipient) => {
        queueTransactionWrite(batch, recipient.uid, {
          type: 'account_update',
          title,
          detail: message,
          amountUsd: 0,
          status: 'info',
        });
      });
      await batch.commit();
      setBroadcastTitle('');
      setBroadcastMessage('');
      setActionFeedback({
        type: 'success',
        text: `Broadcast notice sent to ${recipients.length} customer dashboard${recipients.length === 1 ? '' : 's'}.`,
      });
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.WRITE, 'users/broadcast');
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({
        type: 'error',
        text: 'Could not send broadcast notice. Confirm your administrator session is active and try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateUser = async (
    targetUser: UserAccount,
    updates: Partial<{ status: AccountStatus; kycTier: KycTier; role: UserRole }>
  ) => {
    setActionFeedback(null);
    const targetEmailLower = targetUser.email.trim().toLowerCase();
    const isBootstrap = targetEmailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    if (updates.role === 'trader' && isBootstrap) {
      setActionFeedback({
        type: 'error',
        text: 'The primary owner administrator account cannot be demoted.',
      });
      return;
    }

    const seatKey = emailToSeatKey(targetEmailLower);
    const alreadyActiveSeat = adminSeats.some(
      (s) => s.seatKey === seatKey && s.status === 'active'
    );
    if (updates.role === 'admin' && !alreadyActiveSeat && activeAdminSeats.length >= MAX_ADMIN_SEATS) {
      setActionFeedback({
        type: 'error',
        text: `All ${MAX_ADMIN_SEATS} administrator seats are currently occupied. Revoke a seat in Admin Team first.`,
      });
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', targetUser.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });

      if (updates.role === 'admin') {
        batch.set(doc(db, 'admins', targetUser.uid), {
          uid: targetUser.uid,
          email: targetEmailLower,
          displayName: targetUser.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          seatKey,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'adminSeats', seatKey), {
          seatKey,
          email: targetEmailLower,
          displayName: targetUser.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          roleLabel: 'Operations Admin',
          status: 'active',
          addedBy: actorLabel,
          linkedUid: targetUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (updates.role === 'trader') {
        batch.delete(doc(db, 'admins', targetUser.uid));
        if (adminSeats.some((s) => s.seatKey === seatKey)) {
          batch.update(doc(db, 'adminSeats', seatKey), {
            status: 'revoked',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const changeParts: string[] = [];
      if (updates.status) changeParts.push(`status set to ${updates.status.toUpperCase()}`);
      if (updates.kycTier) changeParts.push(`KYC tier set to ${updates.kycTier}`);
      if (updates.role) changeParts.push(`role set to ${updates.role.toUpperCase()}`);

      queueTransactionWrite(batch, targetUser.uid, {
        type: 'account_update',
        title: `Account ${changeParts.join(', ')}`,
        detail: `Updated by administrator ${actorLabel}. Changes take effect immediately on your dashboard.`,
        amountUsd: 0,
        status: updates.status === 'suspended' ? 'flagged' : updates.status === 'restricted' ? 'pending' : 'info',
      });

      await batch.commit();
      setActionFeedback({
        type: 'success',
        text: `Updated ${targetUser.displayName} (${changeParts.join(', ')}). Confirm Gmail alert to notify their inbox.`,
      });
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: targetUser.email,
          recipientName: targetUser.displayName,
          headline: `Account ${changeParts.join(', ')}`,
          details: `Your brokerage profile settings have been updated by the ExxonFx desk (${changeParts.join(', ')}).`,
          statusLabel: updates.status ?? targetUser.status,
          adminEmail: actorLabel,
          categoryLabel: 'Account Update',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `users/${targetUser.uid}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({
        type: 'error',
        text: `Could not update ${targetUser.email}. Confirm your email is verified and admin seat is active.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePostCustomerTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionFeedback(null);
    if (!selectedCustomer) {
      setActionFeedback({ type: 'error', text: 'Select a customer account first.' });
      return;
    }

    const numericAmount = txType === 'account_update' ? 0 : Number(txAmount);
    if (txType !== 'account_update' && (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 100000000)) {
      setActionFeedback({ type: 'error', text: 'Enter a valid USD amount greater than $0.' });
      return;
    }

    const cleanTitle = txTitle.trim();
    const cleanDetail = txDetail.trim();
    if (!cleanTitle || !cleanDetail) {
      setActionFeedback({ type: 'error', text: 'Provide both a title and note for the customer dashboard.' });
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(db);

      if (txStatus === 'completed' && txType === 'admin_credit') {
        batch.update(doc(db, 'users', selectedCustomer.uid), {
          cashUsdBalance: Number((selectedCustomer.cashUsdBalance + numericAmount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      } else if (txStatus === 'completed' && txType === 'admin_debit') {
        batch.update(doc(db, 'users', selectedCustomer.uid), {
          cashUsdBalance: Math.max(
            0,
            Number((selectedCustomer.cashUsdBalance - numericAmount).toFixed(2))
          ),
          updatedAt: serverTimestamp(),
        });
      }

      queueTransactionWrite(batch, selectedCustomer.uid, {
        type: txType,
        title: cleanTitle,
        detail: cleanDetail,
        amountUsd: numericAmount,
        status: txStatus,
      });

      await batch.commit();
      setActionFeedback({
        type: 'success',
        text: `Posted ${txType.replace('_', ' ')} (${txStatus}) to ${selectedCustomer.displayName}'s dashboard.`,
      });
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: selectedCustomer.email,
          recipientName: selectedCustomer.displayName,
          headline: cleanTitle,
          details: cleanDetail,
          statusLabel: txStatus,
          amountLabel: numericAmount > 0 ? formatUsd(numericAmount) : undefined,
          adminEmail: actorLabel,
          categoryLabel: 'Transaction & Funding Notice',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.WRITE,
        `users/${selectedCustomer.uid}/transactions`
      );
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Failed to post transaction entry.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResolvePendingTx = async (
    tx: CustomerTransaction,
    nextStatus: 'completed' | 'rejected' | 'flagged'
  ) => {
    if (!selectedCustomer) return;
    setBusy(true);
    setActionFeedback(null);
    try {
      const batch = writeBatch(db);
      const txRef = doc(db, 'users', selectedCustomer.uid, 'transactions', tx.id);

      batch.update(txRef, {
        status: nextStatus,
        performedBy: actorLabel,
        performedByRole: 'admin',
        readByUser: false,
        updatedAt: serverTimestamp(),
      });

      // Apply USD balance movement when approving a previously pending deposit/credit/withdrawal/debit
      if (tx.status === 'pending' && nextStatus === 'completed' && tx.amountUsd > 0) {
        if (tx.type === 'deposit' || tx.type === 'admin_credit') {
          batch.update(doc(db, 'users', selectedCustomer.uid), {
            cashUsdBalance: Number((selectedCustomer.cashUsdBalance + tx.amountUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else if (tx.type === 'withdrawal' || tx.type === 'admin_debit') {
          batch.update(doc(db, 'users', selectedCustomer.uid), {
            cashUsdBalance: Math.max(
              0,
              Number((selectedCustomer.cashUsdBalance - tx.amountUsd).toFixed(2))
            ),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setActionFeedback({
        type: 'success',
        text: `Transaction "${tx.title}" marked ${nextStatus.toUpperCase()} for ${selectedCustomer.displayName}.`,
      });
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: selectedCustomer.email,
          recipientName: selectedCustomer.displayName,
          headline: `${tx.title} — ${nextStatus.toUpperCase()}`,
          details: tx.detail,
          statusLabel: nextStatus,
          amountLabel: tx.amountUsd > 0 ? formatUsd(tx.amountUsd) : undefined,
          adminEmail: actorLabel,
          categoryLabel: 'Settlement Status Update',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(
        err,
        OperationType.UPDATE,
        `users/${selectedCustomer.uid}/transactions/${tx.id}`
      );
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Could not update transaction status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTradeStatus = async (trade: TradeOrder, nextStatus: TradeStatus) => {
    const note = (noteInput[trade.id] ?? trade.complianceNote ?? '').slice(
      0,
      FIELD_LIMITS.complianceNoteMax
    );
    setBusy(true);
    setActionFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'trades', trade.id), {
        status: nextStatus,
        complianceNote: note,
        updatedAt: serverTimestamp(),
      });

      const txStatus: TransactionStatus =
        nextStatus === 'filled'
          ? 'completed'
          : nextStatus === 'pending'
          ? 'pending'
          : nextStatus === 'flagged'
          ? 'flagged'
          : 'rejected';

      queueTransactionWrite(batch, trade.userId, {
        type: 'trade_update',
        title: `${trade.side.toUpperCase()} ${formatAssetQty(trade.quantity)} ${trade.baseAsset} — ${nextStatus.toUpperCase()}`,
        detail:
          note ||
          `Order ${trade.id.slice(0, 8)} (${trade.pair} @ ${formatUsd(trade.priceUsd)}) updated to ${nextStatus} by desk administrator.`,
        amountUsd: trade.totalUsd,
        status: txStatus,
      });

      await batch.commit();
      setActionFeedback({
        type: 'success',
        text: `Order ${trade.id.slice(0, 8)} marked ${nextStatus.toUpperCase()} and pushed to customer dashboard.`,
      });
      const matchedUser = usersList.find((u) => u.uid === trade.userId);
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: trade.userEmail,
          recipientName: matchedUser?.displayName ?? trade.userEmail,
          headline: `Order ${trade.side.toUpperCase()} ${formatAssetQty(trade.quantity)} ${trade.baseAsset} — ${nextStatus.toUpperCase()}`,
          details:
            note ||
            `Order ${trade.id.slice(0, 8)} (${trade.pair} @ ${formatUsd(trade.priceUsd)}) was updated to ${nextStatus.toUpperCase()}.`,
          statusLabel: nextStatus,
          amountLabel: formatUsd(trade.totalUsd),
          adminEmail: actorLabel,
          categoryLabel: 'Trade Execution Notice',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `trades/${trade.id}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Could not update trade status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRespondTicket = async (ticket: SupportTicket, nextStatus: TicketStatus) => {
    if (!user || !profile) return;
    const msgBody = (replyInput[ticket.id] ?? '').trim().slice(0, FIELD_LIMITS.ticketMessageMax);

    setBusy(true);
    setActionFeedback(null);
    try {
      const batch = writeBatch(db);
      const ticketRef = doc(db, 'supportTickets', ticket.id);

      if (msgBody) {
        const msgRef = doc(collection(db, 'supportTickets', ticket.id, 'messages'));
        batch.set(msgRef, {
          senderId: user.uid,
          senderName: profile.displayName,
          senderRole: 'admin',
          body: msgBody,
          createdAt: serverTimestamp(),
        });
      }

      batch.update(ticketRef, {
        status: nextStatus,
        lastMessage: msgBody ? msgBody.slice(0, 1000) : ticket.lastMessage,
        updatedAt: serverTimestamp(),
      });

      queueTransactionWrite(batch, ticket.userId, {
        type: 'support_update',
        title: `Support Ticket: ${ticket.subject}`,
        detail:
          msgBody || `Ticket status updated to ${nextStatus.replace('_', ' ')} by ${profile.displayName}.`,
        amountUsd: 0,
        status: nextStatus === 'resolved' ? 'completed' : 'info',
      });

      await batch.commit();
      setReplyInput((prev) => ({ ...prev, [ticket.id]: '' }));
      setActionFeedback({
        type: 'success',
        text: `Updated ${ticket.subject} and notified customer dashboard.`,
      });
      const matchedUser = usersList.find((u) => u.uid === ticket.userId);
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: ticket.userEmail,
          recipientName: matchedUser?.displayName ?? ticket.userEmail,
          headline: ticket.subject,
          details:
            msgBody || `Your enquiry/ticket status is now ${nextStatus.replace('_', ' ').toUpperCase()}.`,
          statusLabel: nextStatus.replace('_', ' '),
          adminEmail: actorLabel,
          categoryLabel: ticket.category === 'Account & KYC' ? 'Onboarding Enquiry Update' : 'Support Response',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `supportTickets/${ticket.id}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Failed to update support ticket.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdminSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionFeedback(null);
    const cleanEmail = newAdminEmail.trim().toLowerCase();
    const cleanName = newAdminName.trim() || cleanEmail.split('@')[0] || 'Administrator';
    const seatKey = emailToSeatKey(cleanEmail);

    if (!cleanEmail || !cleanEmail.includes('@') || !seatKey) {
      setActionFeedback({ type: 'error', text: 'Enter a valid Gmail or work email address.' });
      return;
    }

    const existingSeat = adminSeats.find((s) => s.seatKey === seatKey);
    if (!existingSeat && activeAdminSeats.length >= MAX_ADMIN_SEATS) {
      setActionFeedback({
        type: 'error',
        text: `Maximum ${MAX_ADMIN_SEATS} active administrator seats reached. Revoke an unused seat first.`,
      });
      return;
    }

    const matchedUser = usersList.find((u) => u.email.trim().toLowerCase() === cleanEmail);
    setBusy(true);
    try {
      const batch = writeBatch(db);
      if (existingSeat) {
        batch.update(doc(db, 'adminSeats', seatKey), {
          displayName: cleanName.slice(0, FIELD_LIMITS.displayNameMax),
          roleLabel: newAdminRoleLabel.slice(0, 64),
          status: 'active',
          linkedUid: matchedUser?.uid ?? existingSeat.linkedUid ?? '',
          addedBy: actorLabel,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'adminSeats', seatKey), {
          seatKey,
          email: cleanEmail,
          displayName: cleanName.slice(0, FIELD_LIMITS.displayNameMax),
          roleLabel: newAdminRoleLabel.slice(0, 64),
          status: 'active',
          addedBy: actorLabel,
          linkedUid: matchedUser?.uid ?? '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (matchedUser) {
        batch.set(doc(db, 'admins', matchedUser.uid), {
          uid: matchedUser.uid,
          email: cleanEmail,
          displayName: cleanName.slice(0, FIELD_LIMITS.displayNameMax),
          seatKey,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', matchedUser.uid), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        queueTransactionWrite(batch, matchedUser.uid, {
          type: 'account_update',
          title: 'Administrator Access Granted',
          detail: `Assigned ${newAdminRoleLabel} seat by ${actorLabel}. Sign in with your verified email or Gmail to access the Admin Console.`,
          amountUsd: 0,
          status: 'info',
        });
      }

      await batch.commit();
      setNewAdminEmail('');
      setNewAdminName('');
      setActionFeedback({
        type: 'success',
        text: matchedUser
          ? `Authorized ${cleanEmail} — Admin access is live immediately.`
          : `Seat reserved for ${cleanEmail}. Admin access activates automatically when they sign in with Gmail or verified email.`,
      });
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: cleanEmail,
          recipientName: cleanName,
          headline: `Administrator Seat Authorized (${newAdminRoleLabel})`,
          details: `You have been assigned an active ExxonFx ${newAdminRoleLabel} seat. Sign in with this email to access the Admin Console.`,
          statusLabel: 'active',
          adminEmail: actorLabel,
          categoryLabel: 'Admin Team Assignment',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.WRITE, `adminSeats/${seatKey}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Failed to assign administrator seat.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSeat = async (seat: AdminSeat) => {
    if (seat.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
      setActionFeedback({ type: 'error', text: 'Primary owner seat cannot be revoked.' });
      return;
    }
    setBusy(true);
    setActionFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'adminSeats', seat.seatKey), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });

      const targetUid =
        seat.linkedUid ||
        usersList.find((u) => u.email.toLowerCase() === seat.email.toLowerCase())?.uid ||
        '';

      if (targetUid) {
        batch.delete(doc(db, 'admins', targetUid));
        batch.update(doc(db, 'users', targetUid), {
          role: 'trader',
          updatedAt: serverTimestamp(),
        });
        queueTransactionWrite(batch, targetUid, {
          type: 'account_update',
          title: 'Administrator Seat Revoked',
          detail: `Your admin privileges were revoked by ${actorLabel}. Your standard client account remains active.`,
          amountUsd: 0,
          status: 'info',
        });
      }

      await batch.commit();
      setActionFeedback({
        type: 'success',
        text: `Revoked administrator seat for ${seat.email}.`,
      });
      setGmailDraft(
        buildCustomerUpdateEmail({
          recipientEmail: seat.email,
          recipientName: seat.displayName,
          headline: 'Administrator Seat Revoked',
          details: 'Your ExxonFx administrator privileges have been revoked. Your standard client account remains intact.',
          statusLabel: 'revoked',
          adminEmail: actorLabel,
          categoryLabel: 'Admin Team Assignment',
        })
      );
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.UPDATE, `adminSeats/${seat.seatKey}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setActionFeedback({ type: 'error', text: 'Could not revoke administrator seat.' });
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-5 shadow-sm">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <ExxonFxLogo size="md" />
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Restricted Staff Portal
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in with authorized staff credentials to continue.
            </p>
          </div>

          <button
            type="button"
            disabled={adminAuthBusy}
            onClick={handleAdminGoogleLogin}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-lg bg-white text-slate-900 border border-slate-300 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-60"
          >
            <GoogleSignInMark className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="shrink mx-3 text-[11px] text-slate-400">or email sign-in</span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <form onSubmit={handleAdminEmailLogin} className="space-y-3.5" autoComplete="off">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  autoComplete="off"
                  value={adminEmailInput}
                  onChange={(e) => setAdminEmailInput(e.target.value)}
                  placeholder="Enter staff email"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  autoComplete="off"
                  value={adminPasswordInput}
                  onChange={(e) => setAdminPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {adminAuthError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                {adminAuthError}
              </div>
            )}

            <button
              type="submit"
              disabled={adminAuthBusy}
              className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              {adminAuthBusy ? 'Verifying...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-10 space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Access Restricted to Primary Owner
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            Signed in as <strong className="text-slate-900 dark:text-slate-200">{user.email}</strong>. Only the verified owner account can open this Admin Console.
          </p>
          {!user.emailVerified && (
            <button
              type="button"
              onClick={onRefreshVerification}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
            >
              Refresh Email Verification
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Admin Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Owner-only operations desk locked to {BOOTSTRAP_ADMIN_EMAIL}. Updates push live to customer dashboards and branded Gmail alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleResetAdminView}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset View</span>
          </button>
          {gmailConnected ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <Mail className="w-3.5 h-3.5" />
              <span>Gmail Alerts Connected</span>
              <button
                type="button"
                disabled={gmailConnecting}
                onClick={handleConnectGmail}
                className="underline ml-1 hover:opacity-80"
              >
                Reconnect
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={gmailConnecting}
              onClick={handleConnectGmail}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-slate-900 border border-slate-300 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <GoogleSignInMark className="w-4 h-4" />
              <span>{gmailConnecting ? 'Connecting Gmail...' : 'Connect Gmail for Alerts'}</span>
            </button>
          )}
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`inline-flex items-center gap-2 text-xs font-medium px-3.5 py-2 rounded-lg border ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {actionFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{actionFeedback.text}</span>
        </div>
      )}

      {/* Admin KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Customer Accounts</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {adminMetrics.totalUsers}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Executed Volume</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatUsd(adminMetrics.totalVolume, true)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending / Flagged</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {adminMetrics.pendingOrFlagged}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Open Tickets</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {adminMetrics.openTickets}
          </p>
        </div>
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Admin Access</p>
          <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400 truncate">
            Owner Only
          </p>
        </div>
      </div>

      {/* Section Tabs (Strictly Brokerage Operations — No Ads/Promos) */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'users', label: `Users (${usersList.length})`, icon: Users },
            { id: 'analytics', label: 'Analytics & Broadcast', icon: BarChart3 },
            { id: 'enquiries', label: `Enquiries (${onboardingEnquiries.length})`, icon: ClipboardList },
            { id: 'transactions', label: 'Transactions & Funding', icon: ArrowLeftRight },
            { id: 'trades', label: `Trades (${allTrades.length})`, icon: Activity },
            { id: 'tickets', label: `Support (${generalTickets.length})`, icon: Headphones },
            { id: 'drive', label: 'Drive Vault', icon: HardDrive },
            { id: 'settings', label: 'Brand & Support', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab: Google Drive Compliance & Broker Document Vault */}
      {activeTab === 'drive' && (
        <GoogleDriveVault
          title="Broker Google Drive Vault"
          subtitle="Organize compliance documents, upload verification records, and export client registry CSV snapshots directly to Google Drive."
          exportCsvLabel="Export Users CSV"
          buildExportCsv={() => {
            const rows: string[] = [
              'UID,Name,Email,Status,KYC Tier,Cash USD',
              ...usersList.map(
                (u) =>
                  `${u.uid},"${u.displayName.replace(/"/g, '""')}",${u.email},${u.status},${u.kycTier},${u.cashUsdBalance.toFixed(2)}`
              ),
            ];
            return {
              filename: `Broker_Clients_${new Date().toISOString().slice(0, 10)}.csv`,
              content: rows.join('\n'),
            };
          }}
        />
      )}

      {/* Tab: Operations Analytics, CSV Exports & Customer Broadcast */}
      {activeTab === 'analytics' && (
        <AdminAnalyticsPanel
          users={usersList}
          trades={allTrades}
          tickets={allTickets}
          broadcastTitle={broadcastTitle}
          broadcastMessage={broadcastMessage}
          onBroadcastTitleChange={setBroadcastTitle}
          onBroadcastMessageChange={setBroadcastMessage}
          onBroadcastSubmit={handleBroadcastNotice}
          busy={busy}
        />
      )}

      {/* Tab 1: User Management */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by email, name, or UID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
              {(['all', 'active', 'restricted', 'suspended'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Client</th>
                  <th className="py-3 px-4 font-medium">Security</th>
                  <th className="py-3 px-4 font-medium text-right">USD Balance</th>
                  <th className="py-3 px-4 font-medium">KYC Tier</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {u.displayName}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      <span>{u.mfaEnabled ? `MFA: ${u.mfaMethod.toUpperCase()}` : 'MFA Off'}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span>{u.biometricEnrolled ? 'Bio On' : 'Bio Off'}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatUsd(u.cashUsdBalance)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={busy}
                        value={u.kycTier}
                        onChange={(e) =>
                          handleUpdateUser(u, { kycTier: e.target.value as KycTier })
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Tier 1">Tier 1</option>
                        <option value="Tier 2">Tier 2</option>
                        <option value="Institutional">Institutional</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={busy || u.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()}
                        value={u.role}
                        onChange={(e) =>
                          handleUpdateUser(u, { role: e.target.value as UserRole })
                        }
                        className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="trader">Trader</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={busy}
                        value={u.status}
                        onChange={(e) =>
                          handleUpdateUser(u, { status: e.target.value as AccountStatus })
                        }
                        className={`px-2 py-1 rounded border text-xs font-medium ${
                          u.status === 'active'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : u.status === 'restricted'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        <option value="active">Active</option>
                        <option value="restricted">Restricted</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setGmailDraft(
                            buildCustomerUpdateEmail({
                              recipientEmail: u.email,
                              recipientName: u.displayName,
                              headline: 'Direct Message from ExxonFx Desk',
                              details: 'Write your message to this account holder below before sending.',
                              adminEmail: actorLabel,
                              categoryLabel: 'Direct Client Email',
                            })
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerUid(u.uid);
                          setActiveTab('transactions');
                        }}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-medium hover:opacity-90 whitespace-nowrap"
                      >
                        Adjust / Pend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Client Account Opening Enquiries (Account & KYC) */}
      {activeTab === 'enquiries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredOnboardingEnquiries.length} of {onboardingEnquiries.length} onboarding &amp; KYC enquiries
            </p>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'resolved', label: 'Resolved' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setEnquiryStatusFilter(pill.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    enquiryStatusFilter === pill.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredOnboardingEnquiries.length === 0 ? (
            <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {onboardingEnquiries.length === 0
                ? 'No account opening enquiries submitted yet. New registrations from the Account Holders portal appear here in real time.'
                : 'No enquiries match the selected status filter.'}
            </div>
          ) : (
            filteredOnboardingEnquiries.map((enquiry) => (
              <div
                key={enquiry.id}
                className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {enquiry.subject}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {enquiry.userEmail} · {enquiry.assignedDesk} · {formatDateTime(enquiry.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold uppercase ${
                      enquiry.status === 'resolved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {enquiry.status.replace('_', ' ')}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 leading-relaxed">
                  {enquiry.lastMessage}
                </pre>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={replyInput[enquiry.id] ?? ''}
                    onChange={(e) =>
                      setReplyInput((prev) => ({ ...prev, [enquiry.id]: e.target.value }))
                    }
                    placeholder="Onboarding response / KYC decision note..."
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondTicket(enquiry, 'in_progress')}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
                  >
                    Review & Reply
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondTicket(enquiry, 'resolved')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    Approve / Close Enquiry
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Transactions & Funding Controls */}
      {activeTab === 'transactions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handlePostCustomerTransaction}
            className="lg:col-span-5 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Post Customer Transaction or Pending Notice
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Customer Account
              </label>
              <select
                value={selectedCustomerUid}
                onChange={(e) => setSelectedCustomerUid(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                {usersList.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email}) — {formatUsd(u.cashUsdBalance)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Action Type
                </label>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'admin_credit' | 'admin_debit' | 'account_update')}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="admin_credit">Credit USD Balance</option>
                  <option value="admin_debit">Debit USD Balance</option>
                  <option value="account_update">Account Notice</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Initial Status
                </label>
                <select
                  value={txStatus}
                  onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="completed">Completed (Settle Now)</option>
                  <option value="pending">Pending Review</option>
                  <option value="flagged">Flagged / Hold</option>
                  <option value="info">Info Notice</option>
                </select>
              </div>
            </div>

            {txType !== 'account_update' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Amount (USD)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Headline (Visible to Customer)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.txTitleMax}
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Details / Note
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.txDetailMax}
                value={txDetail}
                onChange={(e) => setTxDetail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !selectedCustomer}
              className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? 'Posting...' : 'Apply & Push to Customer Dashboard'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedCustomer
                    ? `${selectedCustomer.displayName} — Activity & Pending Ledger`
                    : 'Customer Ledger'}
                </h2>
                {selectedCustomer && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current USD Balance:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatUsd(selectedCustomer.cashUsdBalance)}
                    </span>
                  </p>
                )}
              </div>
              <span className="text-xs font-mono text-slate-500">
                {customerTransactions.length} entries
              </span>
            </div>

            {customerTransactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No transactions or desk updates recorded for this customer yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-[520px] overflow-y-auto">
                {customerTransactions.map((tx) => (
                  <div key={tx.id} className="p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{tx.title}</p>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{tx.detail}</p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {formatDateTime(tx.createdAt)} · By {tx.performedBy} ({tx.performedByRole})
                        </p>
                      </div>
                      <div className="text-right space-y-1 shrink-0">
                        {tx.amountUsd > 0 && (
                          <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatUsd(tx.amountUsd)}
                          </p>
                        )}
                        <span
                          className={`inline-block font-semibold uppercase text-[10px] ${
                            tx.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : tx.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : tx.status === 'flagged' || tx.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </div>

                    {tx.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResolvePendingTx(tx, 'completed')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-500"
                        >
                          Approve & Settle
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResolvePendingTx(tx, 'flagged')}
                          className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium hover:bg-amber-500"
                        >
                          Hold / Flag
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResolvePendingTx(tx, 'rejected')}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white font-medium hover:bg-rose-500"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Trade Surveillance */}
      {activeTab === 'trades' && (
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Order & Execution Surveillance
            </h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'high_value', label: '$10k+' },
                  { id: 'filled', label: 'Filled' },
                  { id: 'open', label: 'Open' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'flagged', label: 'Flagged' },
                  { id: 'cancelled', label: 'Cancelled' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTradeFilter(f.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    tradeFilter === f.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredTrades.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No orders match the current filter.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Trader</th>
                    <th className="py-3 px-4 font-medium">Order</th>
                    <th className="py-3 px-4 font-medium text-right">Notional</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Desk Note</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-xs">
                  {filteredTrades.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{t.userEmail}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            t.side === 'buy'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {t.side.toUpperCase()}
                        </span>{' '}
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatAssetQty(t.quantity)} {t.baseAsset}
                        </span>{' '}
                        <span className="text-slate-500">@ {formatUsd(t.priceUsd)}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatUsd(t.totalUsd)}
                      </td>
                      <td className="py-3 px-4 font-semibold capitalize">
                        <span
                          className={
                            t.status === 'flagged'
                              ? 'text-rose-600 dark:text-rose-400'
                              : t.status === 'filled'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : t.status === 'cancelled'
                              ? 'text-slate-500'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          maxLength={FIELD_LIMITS.complianceNoteMax}
                          value={noteInput[t.id] ?? t.complianceNote}
                          onChange={(e) =>
                            setNoteInput((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          placeholder="Note shown to client..."
                          className="w-44 px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {t.status !== 'pending' && t.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateTradeStatus(t, 'pending')}
                            className="px-2 py-1 rounded bg-amber-600 text-white font-medium hover:bg-amber-500"
                          >
                            Pend
                          </button>
                        )}
                        {t.status !== 'filled' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateTradeStatus(t, 'filled')}
                            className="px-2 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-500"
                          >
                            Fill / Approve
                          </button>
                        )}
                        {t.status !== 'flagged' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateTradeStatus(t, 'flagged')}
                            className="px-2 py-1 rounded bg-rose-600 text-white font-medium hover:bg-rose-500"
                          >
                            Flag
                          </button>
                        )}
                        {t.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateTradeStatus(t, 'cancelled')}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: General Support Desk Queue */}
      {activeTab === 'tickets' && (
        <div className="space-y-4">
          {generalTickets.length === 0 ? (
            <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No general support tickets have been submitted yet. Account opening enquiries appear under Enquiries.
            </div>
          ) : (
            generalTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {ticket.subject}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {ticket.userEmail} · {ticket.category} · Priority: {ticket.priority}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold capitalize ${
                      ticket.status === 'resolved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {ticket.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  {ticket.lastMessage}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={replyInput[ticket.id] ?? ''}
                    onChange={(e) =>
                      setReplyInput((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder="Send official specialist response..."
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondTicket(ticket, 'in_progress')}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
                  >
                    Reply & Mark In Progress
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespondTicket(ticket, 'resolved')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    Resolve Ticket
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 6: 5-Seat Admin Team Roster */}
      {activeTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddAdminSeat}
            className="lg:col-span-5 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-500" />
                <span>Authorize Admin Seat</span>
              </h2>
              <span className="font-mono text-xs text-slate-500">
                {activeAdminSeats.length} / {MAX_ADMIN_SEATS} used
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Add up to 5 administrator emails. Each authorized colleague can sign in with Gmail or verified Email/Password simultaneously without conflicts.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Administrator Email (Gmail or Verified Email)
              </label>
              <input
                type="email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="colleague@gmail.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.displayNameMax}
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Operations Officer"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Desk Role Label
              </label>
              <select
                value={newAdminRoleLabel}
                onChange={(e) => setNewAdminRoleLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Operations Admin">Operations Admin</option>
                <option value="Compliance Admin">Compliance Admin</option>
                <option value="Treasury Admin">Treasury Admin</option>
                <option value="Support Admin">Support Admin</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy || activeAdminSeats.length >= MAX_ADMIN_SEATS}
              className="w-full py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
            >
              {activeAdminSeats.length >= MAX_ADMIN_SEATS
                ? 'All 5 Seats Occupied'
                : busy
                ? 'Saving Seat...'
                : 'Authorize Administrator'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Authorized Administrator Seats ({activeAdminSeats.length} / {MAX_ADMIN_SEATS})
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {adminSeats.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                  Primary Owner ({BOOTSTRAP_ADMIN_EMAIL}) occupies Seat 1. Add up to 4 additional administrators on the left.
                </div>
              ) : (
                adminSeats.map((seat, idx) => {
                  const isOwner = seat.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
                  return (
                    <div
                      key={seat.seatKey}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Seat {idx + 1}: {seat.displayName}{' '}
                          <span className="font-normal text-slate-500">· {seat.roleLabel}</span>
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {seat.email}{' '}
                          {seat.linkedUid ? '· Linked & Active' : '· Ready for first sign-in'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-semibold uppercase text-[10px] ${
                            seat.status === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {seat.status}
                        </span>
                        {!isOwner && seat.status === 'active' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRevokeSeat(seat)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 7: Brand Identity, Logo, Institutional Name & Support Contacts (Editable by Owner Admin) */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveSupportSettings}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Left: Brand Identity & Custom Logo */}
          <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Brand Name, Institutional Name &amp; Logo
              </h2>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <ExxonFxLogo size="lg" showWordmark={false} />
              <div className="flex-1 min-w-0 space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {brokerNameDraft || DEFAULT_BROKER_NAME}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {institutionalNameDraft || DEFAULT_INSTITUTIONAL_NAME}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer hover:bg-amber-400">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                  </label>
                  {(logoDataUrlDraft || logoUrlInput) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDataUrlDraft('');
                        setLogoUrlInput('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Use Default Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Or Paste Logo Image URL (HTTPS)
              </label>
              <input
                type="url"
                value={logoUrlInput}
                onChange={(e) => {
                  setLogoUrlInput(e.target.value);
                  if (e.target.value.trim()) setLogoDataUrlDraft(e.target.value.trim());
                }}
                placeholder="https://your-domain.com/logo.png"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Broker Display Name
              </label>
              <input
                type="text"
                maxLength={60}
                value={brokerNameDraft}
                onChange={(e) => setBrokerNameDraft(e.target.value)}
                placeholder={DEFAULT_BROKER_NAME}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Institutional / Legal Entity Name
              </label>
              <input
                type="text"
                maxLength={120}
                value={institutionalNameDraft}
                onChange={(e) => setInstitutionalNameDraft(e.target.value)}
                placeholder={DEFAULT_INSTITUTIONAL_NAME}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Registered Office Address
              </label>
              <input
                type="text"
                maxLength={200}
                value={officeAddressDraft}
                onChange={(e) => setOfficeAddressDraft(e.target.value)}
                placeholder={DEFAULT_OFFICE_ADDRESS}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Right: Support Email, Hours & Add/Remove Phone Numbers */}
          <div className="lg:col-span-6 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Support Email, Desk &amp; Phone Numbers
              </h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Official Support Email
              </label>
              <input
                type="email"
                value={supportEmailDraft}
                onChange={(e) => setSupportEmailDraft(e.target.value)}
                placeholder={DEFAULT_SUPPORT_EMAIL}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Support Desk Name
              </label>
              <input
                type="text"
                value={deskNameDraft}
                onChange={(e) => setDeskNameDraft(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Coverage Hours
              </label>
              <input
                type="text"
                value={supportHoursDraft}
                onChange={(e) => setSupportHoursDraft(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Support Phone Numbers ({supportPhonesDraft.length})
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={newPhoneInput}
                  onChange={(e) => setNewPhoneInput(e.target.value)}
                  placeholder="+1 (212) 555-0199"
                  className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddSupportPhone}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {supportPhonesDraft.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No support phone numbers added yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {supportPhonesDraft.map((phone) => (
                    <li
                      key={phone}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <span className="font-mono text-slate-900 dark:text-slate-100">{phone}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSupportPhone(phone)}
                        className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
              >
                Save Brand &amp; Support Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  const reset = resetSupportSettings();
                  setBrokerNameDraft(reset.brokerName);
                  setInstitutionalNameDraft(reset.institutionalName);
                  setOfficeAddressDraft(reset.officeAddress);
                  setLogoDataUrlDraft('');
                  setLogoUrlInput('');
                  setSupportEmailDraft(reset.supportEmail);
                  setSupportPhonesDraft(reset.supportPhones);
                  setSupportHoursDraft(reset.supportHours);
                  setDeskNameDraft(reset.deskName);
                  setActionFeedback({
                    type: 'success',
                    text: 'Reset brand identity, logo, and support contacts to defaults.',
                  });
                }}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Reset Defaults
              </button>
            </div>
          </div>
        </form>
      )}

      <GmailConfirmModal
        draft={gmailDraft}
        gmailConnected={gmailConnected}
        adminSenderEmail={user?.email ?? actorLabel}
        onConnectGmail={handleConnectGmail}
        onConfirmSend={handleConfirmSendGmail}
        onClose={() => setGmailDraft(null)}
      />
    </div>
  );
};
