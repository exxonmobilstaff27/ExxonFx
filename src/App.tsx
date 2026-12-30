import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Moon, Sun, X, Bell } from 'lucide-react';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  buildFirestoreErrorInfo,
  clearDriveAccessToken,
  clearGmailAccessToken,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import {
  formatUsd,
  generateCandleHistory,
  INITIAL_MARKETS,
  type TimeframeKey,
} from './lib/marketData';
import {
  fetchLiveCandles,
  fetchLiveMarketStats,
  fetchLiveOrderBook,
  subscribeLiveMarketStream,
  type StreamConnectionState,
} from './lib/liveMarketFeed';
import {
  emailToSeatKey,
  type AdCampaign,
  type CandlePoint,
  type ConnectedWallet,
  type CustomerTransaction,
  type LiveOrderBookSnapshot,
  type MarketAsset,
  type MarketTradePrint,
  type PortfolioHolding,
  type SupportTicket,
  type TradeOrder,
  type UserAccount,
} from './types/broker';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewPage } from './components/OverviewPage';
import { TradingDashboard } from './components/TradingDashboard';
import { WalletSecurityCenter } from './components/WalletSecurityCenter';
import { MobileAppSection } from './components/MobileAppSection';
import { SupportCenter } from './components/SupportCenter';
import { AdminPanel } from './components/AdminPanel';
import { AdvertisingServices } from './components/AdvertisingServices';
import { AuthModal } from './components/AuthModal';
import { AccountHoldersPanel } from './components/AccountHoldersPanel';
import { TradingBotsSection } from './components/TradingBotsSection';
import { ExxonFxLogo } from './components/ExxonFxLogo';
import { LivePrice } from './components/LivePrice';
import { useSupportSettings } from './lib/supportSettings';
import { PortfolioAnalyticsTab } from './components/PortfolioAnalyticsTab';
import {
  fireBrowserNotification,
  loadAlertPreferences,
  loadPriceAlerts,
  playAlertChime,
  savePriceAlerts,
  usePriceAlerts,
  type PriceAlert,
} from './lib/priceAlerts';

type ViewKey =
  | 'overview'
  | 'trading'
  | 'analytics'
  | 'wallet'
  | 'mobile'
  | 'support'
  | 'admin'
  | 'advertising'
  | 'account_holders'
  | 'bots';

function BrokerageShell() {
  const [view, setView] = useState<ViewKey>('overview');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [authVersion, setAuthVersion] = useState<number>(0);
  const [hasAdminDoc, setHasAdminDoc] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([]);
  const [wallets, setWallets] = useState<ConnectedWallet[]>([]);
  const [transactions, setTransactions] = useState<CustomerTransaction[]>([]);
  const [trades, setTrades] = useState<TradeOrder[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<AdCampaign[]>([]);
  const [myCampaigns, setMyCampaigns] = useState<AdCampaign[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  // Market stream state (runs silently in background without telemetry labels)
  const [markets, setMarkets] = useState<MarketAsset[]>(INITIAL_MARKETS);
  const [feedStatus, setFeedStatus] = useState<StreamConnectionState>('connecting');
  const [selectedPair, setSelectedPair] = useState<string>('BTC/USD');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('15m');
  const [candles, setCandles] = useState<CandlePoint[]>(() =>
    generateCandleHistory(INITIAL_MARKETS[0].price, '15m')
  );
  const [liveOrderBook, setLiveOrderBook] = useState<LiveOrderBookSnapshot | null>(null);
  const [tradePrintsByPair, setTradePrintsByPair] = useState<Record<string, MarketTradePrint[]>>({});
  const [autoFillNotice, setAutoFillNotice] = useState<string | null>(null);
  const [triggeredToasts, setTriggeredToasts] = useState<PriceAlert[]>([]);

  const selectedPairRef = useRef(selectedPair);
  selectedPairRef.current = selectedPair;
  const timeframeRef = useRef(timeframe);
  timeframeRef.current = timeframe;
  const marketsRef = useRef(markets);
  marketsRef.current = markets;
  const fillingOrderIdsRef = useRef<Set<string>>(new Set());

  const brandSettings = useSupportSettings();
  const alertScopeId = user?.uid ?? 'guest';
  const { alerts: activeUserAlerts } = usePriceAlerts(alertScopeId);

  useEffect(() => {
    document.title = `${brandSettings.brokerName} | ${brandSettings.institutionalName}`;
  }, [brandSettings.brokerName, brandSettings.institutionalName]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // 1. Bootstrap market stats + live stream
  useEffect(() => {
    let active = true;
    fetchLiveMarketStats(INITIAL_MARKETS).then((liveMarkets) => {
      if (active) setMarkets(liveMarkets);
    });

    const pairList = INITIAL_MARKETS.map((m) => m.pair);
    const timeframeMs: Record<TimeframeKey, number> = {
      '1m': 60_000,
      '15m': 900_000,
      '1h': 3_600_000,
      '4h': 14_400_000,
      '1d': 86_400_000,
    };

    const unsubscribeStream = subscribeLiveMarketStream(
      pairList,
      (tick) => {
        setMarkets((prev) =>
          prev.map((m) =>
            m.pair === tick.pair
              ? {
                  ...m,
                  price: tick.price,
                  bestBid: tick.bestBid ?? m.bestBid,
                  bestAsk: tick.bestAsk ?? m.bestAsk,
                  open24h: tick.open24h ?? m.open24h,
                  high24h: tick.high24h ?? Math.max(m.high24h, tick.price),
                  low24h: tick.low24h ?? Math.min(m.low24h, tick.price),
                  change24h: tick.change24h ?? m.change24h,
                  volume24hUsd: tick.volume24hUsd ?? m.volume24hUsd,
                  lastUpdatedMs: tick.timeMs,
                }
              : m
          )
        );

        if (tick.pair === selectedPairRef.current) {
          const stepMs = timeframeMs[timeframeRef.current];
          setCandles((prev) => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            const bucketStart = Math.floor(tick.timeMs / stepMs) * stepMs;
            if (bucketStart > last.time) {
              const nextCandle: CandlePoint = {
                time: bucketStart,
                open: last.close,
                high: Math.max(last.close, tick.price),
                low: Math.min(last.close, tick.price),
                close: tick.price,
                volume: 0.25,
              };
              return [...prev.slice(-71), nextCandle];
            }
            const updatedLast: CandlePoint = {
              ...last,
              close: tick.price,
              high: Math.max(last.high, tick.price),
              low: Math.min(last.low, tick.price),
            };
            return [...prev.slice(0, -1), updatedLast];
          });
        }
      },
      (tradePrint) => {
        setTradePrintsByPair((prev) => {
          const existing = prev[tradePrint.pair] ?? [];
          if (existing[0]?.id === tradePrint.id) return prev;
          return {
            ...prev,
            [tradePrint.pair]: [tradePrint, ...existing].slice(0, 25),
          };
        });

        if (tradePrint.pair === selectedPairRef.current) {
          setCandles((prev) => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                close: tradePrint.price,
                high: Math.max(last.high, tradePrint.price),
                low: Math.min(last.low, tradePrint.price),
                volume: Number((last.volume + tradePrint.size).toFixed(4)),
              },
            ];
          });
        }
      },
      (status) => {
        if (active) setFeedStatus(status);
      }
    );

    return () => {
      active = false;
      unsubscribeStream();
    };
  }, []);

  // 2. Fetch historical OHLCV candles when pair or timeframe changes
  useEffect(() => {
    let cancelled = false;
    const activeMarket =
      marketsRef.current.find((m) => m.pair === selectedPair) ?? marketsRef.current[0];

    fetchLiveCandles(selectedPair, timeframe, activeMarket.price).then(({ candles: nextCandles }) => {
      if (!cancelled) {
        setCandles(nextCandles);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedPair, timeframe]);

  // 3. Refresh order book depth
  useEffect(() => {
    let cancelled = false;
    const loadBook = async () => {
      const m = marketsRef.current.find((mk) => mk.pair === selectedPair) ?? marketsRef.current[0];
      const book = await fetchLiveOrderBook(selectedPair, m.price, m.bestBid, m.bestAsk);
      if (!cancelled) {
        setLiveOrderBook(book);
      }
    };

    loadBook();
    const timer = window.setInterval(loadBook, view === 'trading' ? 3000 : 12000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedPair, view]);

  // 4. Silent micro-tick fallback when socket cannot open
  useEffect(() => {
    if (feedStatus === 'live') return;
    const interval = setInterval(() => {
      setMarkets((prevMarkets) => {
        const updated = prevMarkets.map((m) => {
          const pctDelta = (Math.random() - 0.495) * 0.0018;
          const nextPrice = Number(
            Math.max(0.01, m.price * (1 + pctDelta)).toFixed(m.price < 10 ? 4 : 2)
          );
          const nextChange = Number((m.change24h + pctDelta * 100).toFixed(2));
          return {
            ...m,
            price: nextPrice,
            change24h: nextChange,
            high24h: Math.max(m.high24h, nextPrice),
            low24h: Math.min(m.low24h, nextPrice),
            lastUpdatedMs: Date.now(),
          };
        });

        const currentActive = updated.find((m) => m.pair === selectedPairRef.current);
        if (currentActive) {
          setCandles((prevCandles) => {
            if (prevCandles.length === 0) return prevCandles;
            const last = prevCandles[prevCandles.length - 1];
            const updatedLast: CandlePoint = {
              ...last,
              close: currentActive.price,
              high: Math.max(last.high, currentActive.price),
              low: Math.min(last.low, currentActive.price),
              volume: Number((last.volume + Math.random() * 4).toFixed(2)),
            };
            return [...prevCandles.slice(0, -1), updatedLast];
          });
        }
        return updated;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [feedStatus]);

  // Provision user account immediately on sign-up/login AND auto-claim any pre-authorized admin seat
  const ensureUserProvisioned = useCallback(async (firebaseUser: User) => {
    setAuthError(null);
    try {
      const emailLower = (firebaseUser.email ?? '').trim().toLowerCase();
      const isBootstrapAdmin =
        firebaseUser.emailVerified && emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      const seatKey = emailLower ? emailToSeatKey(emailLower) : '';

      // Check whether this verified email holds a pre-authorized active admin seat
      let activeSeatData: { seatKey: string; displayName: string; roleLabel: string; linkedUid: string } | null = null;
      if (firebaseUser.emailVerified && seatKey) {
        try {
          const seatSnap = await getDoc(doc(db, 'adminSeats', seatKey));
          if (seatSnap.exists()) {
            const data = seatSnap.data() as {
              status?: string;
              email?: string;
              displayName?: string;
              roleLabel?: string;
              linkedUid?: string;
            };
            if (data.status === 'active' && data.email?.toLowerCase() === emailLower) {
              activeSeatData = {
                seatKey,
                displayName: data.displayName || firebaseUser.displayName || 'Administrator',
                roleLabel: data.roleLabel || 'Operations Admin',
                linkedUid: data.linkedUid || '',
              };
            }
          }
        } catch {
          // Non-blocking: regular traders simply have no seat.
        }
      }

      const shouldBeAdmin = isBootstrapAdmin;
      const userRef = doc(db, 'users', firebaseUser.uid);
      const adminRef = doc(db, 'admins', firebaseUser.uid);

      const [userSnap, existingAdminSnap] = await Promise.all([
        getDoc(userRef),
        firebaseUser.emailVerified ? getDoc(adminRef).catch(() => null) : Promise.resolve(null),
      ]);

      const batch = writeBatch(db);
      let hasBatchWork = false;

      if (!userSnap.exists()) {
        hasBatchWork = true;
        batch.set(userRef, {
          uid: firebaseUser.uid,
          email: firebaseUser.email ?? 'client@exxonfx.com',
          displayName: (
            firebaseUser.displayName ||
            (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'ExxonFx Client')
          ).slice(0, 100),
          role: shouldBeAdmin ? 'admin' : 'trader',
          status: 'active',
          kycTier: shouldBeAdmin ? 'Institutional' : 'Tier 1',
          mfaEnabled: false,
          mfaMethod: 'none',
          biometricEnrolled: false,
          pushNotificationsEnabled: true,
          cashUsdBalance: 100000,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Starter portfolio balances
        batch.set(doc(db, 'users', firebaseUser.uid, 'holdings', 'BTC'), {
          assetSymbol: 'BTC',
          assetName: 'Bitcoin',
          quantity: 0.45,
          avgCostUsd: 43500,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', firebaseUser.uid, 'holdings', 'ETH'), {
          assetSymbol: 'ETH',
          assetName: 'Ethereum',
          quantity: 3.2,
          avgCostUsd: 2390,
          updatedAt: serverTimestamp(),
        });
      } else if (shouldBeAdmin) {
        const userData = userSnap.data() as UserAccount;
        if (userData.role !== 'admin') {
          hasBatchWork = true;
          batch.update(userRef, {
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Ensure /admins/{uid} exists for bootstrap admin and pre-authorized admin seats
      if (shouldBeAdmin && (!existingAdminSnap || !existingAdminSnap.exists())) {
        hasBatchWork = true;
        batch.set(adminRef, {
          uid: firebaseUser.uid,
          email: emailLower || BOOTSTRAP_ADMIN_EMAIL,
          displayName: (
            firebaseUser.displayName ||
            activeSeatData?.displayName ||
            'ExxonFx Administrator'
          ).slice(0, 100),
          seatKey: seatKey || 'bootstrap_admin',
          createdAt: serverTimestamp(),
        });
      }

      // Ensure bootstrap admin always holds Seat 1 in /adminSeats
      if (isBootstrapAdmin && seatKey) {
        try {
          const ownSeatSnap = await getDoc(doc(db, 'adminSeats', seatKey));
          if (!ownSeatSnap.exists()) {
            hasBatchWork = true;
            batch.set(doc(db, 'adminSeats', seatKey), {
              seatKey,
              email: emailLower,
              displayName: (firebaseUser.displayName || 'Primary Administrator').slice(0, 100),
              roleLabel: 'Primary Owner',
              status: 'active',
              addedBy: emailLower,
              linkedUid: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (ownSeatSnap.data()?.linkedUid !== firebaseUser.uid) {
            hasBatchWork = true;
            batch.update(doc(db, 'adminSeats', seatKey), {
              linkedUid: firebaseUser.uid,
              status: 'active',
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-blocking
        }
      } else if (activeSeatData && activeSeatData.linkedUid !== firebaseUser.uid) {
        hasBatchWork = true;
        batch.update(doc(db, 'adminSeats', activeSeatData.seatKey), {
          linkedUid: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (hasBatchWork) {
        await batch.commit();
      }
      setHasAdminDoc(Boolean(isBootstrapAdmin || activeSeatData || existingAdminSnap?.exists()));
    } catch (err) {
      const info = buildFirestoreErrorInfo(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
      console.error('Firestore Error:', JSON.stringify(info));
      setAuthError('Unable to initialize account record. Please sign out and sign in again.');
    }
  }, []);

  // Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        clearGmailAccessToken();
        clearDriveAccessToken();
        setProfile(null);
        setHasAdminDoc(false);
        setHoldings([]);
        setWallets([]);
        setTransactions([]);
        setTrades([]);
        setTickets([]);
        setMyCampaigns([]);
        setAuthError(null);
        return;
      }

      await ensureUserProvisioned(firebaseUser);
    });

    return unsub;
  }, [ensureUserProvisioned]);

  // Real-time user-scoped Firestore subscriptions
  const uid = user?.uid ?? null;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid) return;

    const getSeconds = (ts: unknown): number => {
      if (ts && typeof ts === 'object' && 'seconds' in ts) {
        return Number((ts as { seconds: number }).seconds);
      }
      return 0;
    };

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile({ ...(snap.data() as UserAccount), uid: snap.id });
        }
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.GET, `users/${uid}`);
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', uid),
      (snap) => {
        setHasAdminDoc(snap.exists() && emailVerified);
      },
      () => {
        setHasAdminDoc(false);
      }
    );

    const unsubHoldings = onSnapshot(
      query(collection(db, 'users', uid, 'holdings'), limit(30)),
      (snap) => {
        setHoldings(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PortfolioHolding, 'id'>),
          }))
        );
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, `users/${uid}/holdings`);
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubWallets = onSnapshot(
      query(collection(db, 'users', uid, 'wallets'), orderBy('createdAt', 'desc'), limit(20)),
      (snap) => {
        setWallets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ConnectedWallet, 'id'>),
          }))
        );
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, `users/${uid}/wallets`);
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubTransactions = onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CustomerTransaction, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setTransactions(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, `users/${uid}/transactions`);
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubTrades = onSnapshot(
      query(collection(db, 'trades'), where('userId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TradeOrder, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setTrades(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'trades');
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubTickets = onSnapshot(
      query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.updatedAt) - getSeconds(a.updatedAt));
        setTickets(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'supportTickets');
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    const unsubMyAds = onSnapshot(
      query(collection(db, 'adCampaigns'), where('ownerId', '==', uid), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdCampaign, 'id'>),
          }))
          .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
        setMyCampaigns(list);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'adCampaigns');
        console.error('Firestore Error:', JSON.stringify(info));
      }
    );

    return () => {
      unsubProfile();
      unsubAdmin();
      unsubHoldings();
      unsubWallets();
      unsubTransactions();
      unsubTrades();
      unsubTickets();
      unsubMyAds();
    };
  }, [authReady, uid, emailVerified, authVersion]);

  // Public active advertising placements
  useEffect(() => {
    const unsubActiveAds = onSnapshot(
      query(collection(db, 'adCampaigns'), where('status', '==', 'active'), limit(15)),
      (snap) => {
        setActiveCampaigns(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdCampaign, 'id'>),
          }))
        );
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'adCampaigns');
        console.warn('Firestore ads listener notice:', JSON.stringify(info));
      }
    );
    return unsubActiveAds;
  }, []);

  // 5. Open Limit & Stop-Limit Auto-Matching Engine (strictly skips admin 'pending' / 'flagged')
  useEffect(() => {
    if (!user || !profile || profile.status !== 'active') return;
    const openOrders = trades.filter((t) => t.status === 'open');
    if (openOrders.length === 0) return;

    openOrders.forEach(async (order) => {
      if (fillingOrderIdsRef.current.has(order.id)) return;
      const m = markets.find((mk) => mk.pair === order.pair);
      if (!m) return;

      const shouldFill =
        order.orderType === 'limit'
          ? (order.side === 'buy' && m.price <= order.priceUsd) ||
            (order.side === 'sell' && m.price >= order.priceUsd)
          : order.orderType === 'stop_limit'
          ? (order.side === 'buy' && m.price >= order.priceUsd) ||
            (order.side === 'sell' && m.price <= order.priceUsd)
          : false;

      if (!shouldFill) return;

      const totalWithFee =
        order.side === 'buy'
          ? order.totalUsd + order.feeUsd
          : Math.max(0, order.totalUsd - order.feeUsd);
      const holding = holdings.find((h) => h.assetSymbol === order.baseAsset);
      const prevQty = holding?.quantity ?? 0;

      if (order.side === 'buy' && profile.cashUsdBalance < totalWithFee) return;
      if (order.side === 'sell' && prevQty < order.quantity) return;

      fillingOrderIdsRef.current.add(order.id);
      try {
        const batch = writeBatch(db);
        const tradeRef = doc(db, 'trades', order.id);
        const userRef = doc(db, 'users', user.uid);
        const holdingRef = doc(db, 'users', user.uid, 'holdings', order.baseAsset);

        batch.update(tradeRef, {
          status: 'filled',
          updatedAt: serverTimestamp(),
        });

        const nextCash =
          order.side === 'buy'
            ? Number((profile.cashUsdBalance - totalWithFee).toFixed(2))
            : Number((profile.cashUsdBalance + totalWithFee).toFixed(2));

        batch.update(userRef, {
          cashUsdBalance: Math.max(0, nextCash),
          updatedAt: serverTimestamp(),
        });

        const prevCost = holding?.avgCostUsd ?? order.priceUsd;
        if (order.side === 'buy') {
          const newQty = Number((prevQty + order.quantity).toFixed(6));
          const newAvgCost =
            newQty > 0
              ? Number(((prevQty * prevCost + order.quantity * order.priceUsd) / newQty).toFixed(4))
              : order.priceUsd;
          batch.set(holdingRef, {
            assetSymbol: order.baseAsset,
            assetName: m.name,
            quantity: newQty,
            avgCostUsd: newAvgCost,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newQty = Math.max(0, Number((prevQty - order.quantity).toFixed(6)));
          batch.set(holdingRef, {
            assetSymbol: order.baseAsset,
            assetName: m.name,
            quantity: newQty,
            avgCostUsd: prevCost,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        setAutoFillNotice(
          `${order.orderType.replace('_', '-').toUpperCase()} ${order.side.toUpperCase()} ${order.quantity} ${order.baseAsset} filled at ${formatUsd(m.price)}.`
        );
      } catch {
        // Released on retry if transient error
      } finally {
        fillingOrderIdsRef.current.delete(order.id);
      }
    });
  }, [markets, trades, user, profile, holdings]);

  // 6. Global live price alert monitor (evaluates thresholds across all tabs)
  useEffect(() => {
    const currentAlerts = loadPriceAlerts(alertScopeId);
    if (currentAlerts.length === 0) return;

    const newlyTriggered: PriceAlert[] = [];
    let changed = false;

    const updatedAlerts = currentAlerts.map((alert) => {
      if (alert.status !== 'active') return alert;
      const live = markets.find((m) => m.pair === alert.pair);
      if (!live) return alert;

      const hit =
        alert.condition === 'above'
          ? live.price >= alert.targetPrice
          : live.price <= alert.targetPrice;

      if (!hit) return alert;

      changed = true;
      const fired: PriceAlert = {
        ...alert,
        status: 'triggered',
        triggeredAt: Date.now(),
        triggeredPrice: live.price,
      };
      newlyTriggered.push(fired);
      return fired;
    });

    if (!changed) return;

    savePriceAlerts(alertScopeId, updatedAlerts);
    setTriggeredToasts((prev) => [...newlyTriggered, ...prev].slice(0, 4));

    const prefs = loadAlertPreferences();
    if (prefs.soundEnabled) {
      playAlertChime();
    }
    if (prefs.browserNotifications) {
      newlyTriggered.forEach((al) => {
        fireBrowserNotification(
          `${brandSettings.brokerName} Price Alert: ${al.pair}`,
          `${al.symbol} ${al.condition === 'above' ? 'rose above' : 'dropped below'} ${formatUsd(
            al.targetPrice
          )} (now ${formatUsd(al.triggeredPrice ?? al.targetPrice)})`
        );
      });
    }
  }, [markets, alertScopeId, brandSettings.brokerName]);

  const handleSignIn = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(true);
  }, []);

  const handleRefreshVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    setAuthVersion((v) => v + 1);
    await ensureUserProvisioned(refreshed);
  }, [ensureUserProvisioned]);

  const handleNavigate = (target: ViewKey, pair?: string) => {
    if (pair) setSelectedPair(pair);
    setView(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAuthorizedAdmin = useMemo(
    () =>
      Boolean(
        user &&
          user.emailVerified &&
          user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
      ),
    [user]
  );

  const unreadAdminUpdatesCount = useMemo(
    () => transactions.filter((t) => t.performedByRole === 'admin' && !t.readByUser).length,
    [transactions]
  );

  const btcQuote = useMemo(() => markets[0], [markets]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090B0E] dark:text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#090B0E]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            aria-label="ExxonFx Home"
          >
            <ExxonFxLogo size="md" />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              view === 'overview' && !user
                ? ([
                    { key: 'trading', label: 'Markets' },
                    { key: 'bots', label: 'Trading Bots' },
                    { key: 'support', label: 'Support' },
                  ] as const)
                : view === 'overview' && user
                ? ([
                    { key: 'trading', label: 'Markets' },
                    { key: 'bots', label: 'Trading Bots' },
                    { key: 'support', label: 'Support' },
                  ] as const)
                : view === 'account_holders'
                ? ([
                    { key: 'trading', label: 'Markets' },
                    { key: 'analytics', label: 'Analytics' },
                    { key: 'bots', label: 'Trading Bots' },
                    { key: 'wallet', label: 'Wallet & MFA' },
                  ] as const)
                : ([
                    { key: 'trading', label: 'Markets' },
                    { key: 'analytics', label: 'Analytics' },
                    { key: 'bots', label: 'Trading Bots' },
                    { key: 'wallet', label: 'Wallet & MFA' },
                    { key: 'support', label: 'Support' },
                  ] as const)
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === item.key
                    ? 'border-amber-500 text-slate-900 dark:text-slate-50'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0 flex items-center gap-2.5">
            {user ? (
              <>
                {view === 'overview' && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('account_holders')}
                    className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    My Dashboard
                  </button>
                )}
                <button
                  type="button"
                  onClick={signOutUser}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('account_holders')}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                Open Account
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C0F14] px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
        {(
          view === 'overview'
            ? ([
                { key: 'overview', label: 'Home' },
                { key: 'trading', label: 'Markets' },
                { key: 'bots', label: 'Trading Bots' },
                { key: 'mobile', label: 'Mobile' },
                { key: 'support', label: 'Support' },
              ] as const)
            : view === 'account_holders'
            ? ([
                { key: 'trading', label: 'Markets' },
                { key: 'analytics', label: 'Analytics' },
                { key: 'bots', label: 'Trading Bots' },
                { key: 'wallet', label: 'Wallet & MFA' },
                { key: 'mobile', label: 'Mobile' },
              ] as const)
            : ([
                { key: 'overview', label: 'Home' },
                { key: 'trading', label: 'Markets' },
                { key: 'analytics', label: 'Analytics' },
                { key: 'bots', label: 'Trading Bots' },
                { key: 'wallet', label: 'Wallet & MFA' },
                { key: 'mobile', label: 'Mobile' },
                { key: 'support', label: 'Support' },
              ] as const)
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => handleNavigate(item.key)}
            className={`whitespace-nowrap shrink-0 py-1 ${
              view === item.key
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Contextual Workspace Utility Bar */}
      <div className="border-b border-slate-200/80 dark:border-slate-800/60 bg-slate-100/70 dark:bg-[#0D1016]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('trading', 'BTC/USD')}
              className="inline-flex items-center gap-2 font-mono tabular-nums hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ticker-dot shrink-0"
              />
              <span>BTC/USD</span>
              <LivePrice
                price={btcQuote.price}
                resetKey="BTC/USD"
                showArrow
                className="font-semibold text-slate-900 dark:text-slate-100"
              />
              <span
                className={
                  btcQuote.change24h >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {btcQuote.change24h >= 0
                  ? `+${btcQuote.change24h.toFixed(2)}%`
                  : `${btcQuote.change24h.toFixed(2)}%`}
              </span>
            </button>
            {profile && view !== 'overview' && (
              <>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  {profile.displayName} ({profile.kycTier})
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  Cash: {formatUsd(profile.cashUsdBalance)}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {view !== 'overview' && activeUserAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('analytics')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  Alerts ({activeUserAlerts.filter((a) => a.status === 'active').length} active
                  {activeUserAlerts.filter((a) => a.status === 'triggered').length > 0
                    ? ` · ${activeUserAlerts.filter((a) => a.status === 'triggered').length} hit`
                    : ''}
                  )
                </span>
              </button>
            )}
            {view !== 'overview' && user && unreadAdminUpdatesCount > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('account_holders')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Updates ({unreadAdminUpdatesCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavigate('mobile')}
              className={`text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                view === 'mobile'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Mobile App
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              aria-label="Toggle Light or Dark Theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </div>

      {autoFillNotice && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 w-full">
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-300">
            <span>{autoFillNotice}</span>
            <button
              type="button"
              onClick={() => setAutoFillNotice(null)}
              aria-label="Dismiss execution alert"
              className="p-1 hover:opacity-75"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {authError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 w-full">
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {authError}
          </div>
        </div>
      )}

      {/* Primary Viewport */}
      <main className="flex-1">
        {view === 'overview' && (
          <OverviewPage
            user={user}
            profile={profile}
            holdings={holdings}
            markets={markets}
            trades={trades}
            transactions={transactions}
            activeCampaigns={activeCampaigns}
            onRequireSignIn={handleSignIn}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'trading' && (
          <TradingDashboard
            user={user}
            profile={profile}
            markets={markets}
            selectedPair={selectedPair}
            onSelectPair={setSelectedPair}
            candles={candles}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            liveOrderBook={liveOrderBook}
            recentPrints={tradePrintsByPair[selectedPair] ?? []}
            holdings={holdings}
            trades={trades}
            activeCampaigns={activeCampaigns}
            onRequireSignIn={handleSignIn}
            onNavigateWallet={() => handleNavigate('wallet')}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'analytics' && (
          <PortfolioAnalyticsTab
            user={user}
            profile={profile}
            holdings={holdings}
            markets={markets}
            trades={trades}
            onRequireSignIn={handleSignIn}
            onNavigateTrading={(pair) => handleNavigate('trading', pair)}
          />
        )}
        {view === 'wallet' && (
          <WalletSecurityCenter
            user={user}
            profile={profile}
            wallets={wallets}
            transactions={transactions}
            onRequireSignIn={handleSignIn}
          />
        )}
        {view === 'mobile' && (
          <MobileAppSection
            profile={profile}
            markets={markets}
            onOpenTrading={() => handleNavigate('trading')}
          />
        )}
        {view === 'support' && (
          <SupportCenter
            user={user}
            profile={profile}
            tickets={tickets}
            onRequireSignIn={handleSignIn}
          />
        )}
        {view === 'advertising' && (
          <AdvertisingServices
            user={user}
            profile={profile}
            myCampaigns={myCampaigns}
            activeCampaigns={activeCampaigns}
            onRequireSignIn={handleSignIn}
            onPreviewNavigate={(v, pair) => handleNavigate(v, pair)}
          />
        )}
        {view === 'account_holders' && (
          <AccountHoldersPanel
            user={user}
            profile={profile}
            isAuthorizedAdmin={isAuthorizedAdmin}
            holdings={holdings}
            wallets={wallets}
            trades={trades}
            transactions={transactions}
            tickets={tickets}
            markets={markets}
            onRequireSignIn={handleSignIn}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'bots' && (
          <TradingBotsSection
            user={user}
            profile={profile}
            markets={markets}
            onRequireSignIn={handleSignIn}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'admin' && (
          <AdminPanel
            user={user}
            profile={profile}
            isAuthorizedAdmin={isAuthorizedAdmin}
            onRequireSignIn={handleSignIn}
            onRefreshVerification={handleRefreshVerification}
          />
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={user}
        onRefreshVerification={handleRefreshVerification}
      />

      {/* Live Triggered Price Alert Toasts */}
      {triggeredToasts.length > 0 && (
        <div
          className="fixed bottom-5 left-5 z-50 flex flex-col gap-2.5 w-[340px] max-w-[calc(100vw-2.5rem)]"
          role="status"
          aria-live="polite"
        >
          {triggeredToasts.map((al) => (
            <div
              key={al.id}
              className="rounded-xl bg-[#0D1117] border border-amber-500/50 text-white shadow-2xl p-4 flex items-start justify-between gap-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>Price Alert Triggered · {al.pair}</span>
                </div>
                <p className="text-slate-200 leading-relaxed">
                  {al.symbol} {al.condition === 'above' ? 'rose above' : 'dropped below'}{' '}
                  <span className="font-mono font-semibold">{formatUsd(al.targetPrice)}</span> — live at{' '}
                  <span className="font-mono font-semibold text-emerald-400">
                    {formatUsd(al.triggeredPrice ?? al.targetPrice)}
                  </span>
                </p>
                {al.note && (
                  <p className="text-[11px] text-slate-400 truncate">{al.note}</p>
                )}
                <div className="pt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleNavigate('trading', al.pair);
                      setTriggeredToasts((prev) => prev.filter((item) => item.id !== al.id));
                    }}
                    className="font-semibold text-amber-400 hover:underline"
                  >
                    Trade {al.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleNavigate('analytics');
                      setTriggeredToasts((prev) => prev.filter((item) => item.id !== al.id));
                    }}
                    className="text-slate-300 hover:text-white"
                  >
                    Manage Alerts
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTriggeredToasts((prev) => prev.filter((item) => item.id !== al.id))
                }
                aria-label="Dismiss price alert"
                className="p-1 text-slate-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrokerageShell />
    </ErrorBoundary>
  );
}
