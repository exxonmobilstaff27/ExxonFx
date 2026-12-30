import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { Headphones, Send, Clock, CheckCircle2, Mail, Phone } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useSupportSettings } from '../lib/supportSettings';
import supportDeskImg from '../assets/images/support_concierge_desk_1797455335696.jpg';
import {
  FIELD_LIMITS,
  type SupportMessage,
  type SupportTicket,
  type TicketCategory,
  type UserAccount,
} from '../types/broker';

interface SupportCenterProps {
  user: User | null;
  profile: UserAccount | null;
  tickets: SupportTicket[];
  onRequireSignIn: () => void;
}

const CATEGORIES: TicketCategory[] = [
  'Trading & Execution',
  'Wallet & Custody',
  'MFA & Security',
  'Account & KYC',
];

export const SupportCenter: React.FC<SupportCenterProps> = ({
  user,
  profile,
  tickets,
  onRequireSignIn,
}) => {
  const supportSettings = useSupportSettings();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('Trading & Execution');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [initialMessage, setInitialMessage] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;
  const activeTicketId = activeTicket?.id ?? null;

  useEffect(() => {
    if (!user || !activeTicketId) {
      setMessages([]);
      return;
    }
    const path = `supportTickets/${activeTicketId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SupportMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [user, activeTicketId]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!user || !profile) {
      onRequireSignIn();
      return;
    }

    const cleanSubject = subject.trim().slice(0, FIELD_LIMITS.ticketSubjectMax);
    const cleanBody = initialMessage.trim().slice(0, FIELD_LIMITS.ticketMessageMax);

    if (cleanSubject.length < FIELD_LIMITS.ticketSubjectMin || cleanBody.length < 1) {
      setErrorMsg('Provide a concise subject (3+ characters) and message for our 24/7 desk.');
      return;
    }

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const ticketRef = doc(collection(db, 'supportTickets'));
      const msgRef = doc(collection(db, 'supportTickets', ticketRef.id, 'messages'));

      batch.set(ticketRef, {
        userId: user.uid,
        userEmail: profile.email,
        subject: cleanSubject,
        category,
        priority,
        status: 'open',
        lastMessage: cleanBody.slice(0, 1000),
        assignedDesk: category === 'Wallet & Custody' ? 'New York Custody Desk' : 'ExxonFx 24/7 Support Desk',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(msgRef, {
        senderId: user.uid,
        senderName: profile.displayName,
        senderRole: 'client',
        body: cleanBody,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setSubject('');
      setInitialMessage('');
      setSelectedTicketId(ticketRef.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'supportTickets');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !activeTicket) return;
    const cleanBody = replyText.trim().slice(0, FIELD_LIMITS.ticketMessageMax);
    if (!cleanBody) return;

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const msgRef = doc(collection(db, 'supportTickets', activeTicket.id, 'messages'));
      const ticketRef = doc(db, 'supportTickets', activeTicket.id);

      batch.set(msgRef, {
        senderId: user.uid,
        senderName: profile.displayName,
        senderRole: 'client',
        body: cleanBody,
        createdAt: serverTimestamp(),
      });

      batch.update(ticketRef, {
        lastMessage: cleanBody.slice(0, 1000),
        status: activeTicket.status === 'resolved' ? 'resolved' : 'open',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportTickets/${activeTicket.id}/messages`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              {supportSettings.deskName}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Direct specialist desk coverage around the clock
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Speak directly with execution specialists, custody engineers, and compliance officers. Every inquiry is logged with full audit history and routed to the appropriate regional desk.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-6 text-xs text-slate-600 dark:text-slate-400 pt-4 border-t border-slate-200 dark:border-slate-800">
            <a
              href={`mailto:${supportSettings.supportEmail}`}
              className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400 hover:underline"
            >
              <Mail className="w-4 h-4" />
              <span>{supportSettings.supportEmail}</span>
            </a>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Median First Response: 3 minutes</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Headphones className="w-4 h-4 text-amber-500" />
              <span>Coverage: {supportSettings.supportHours}</span>
            </span>
            {supportSettings.supportPhones.map((phone) => (
              <a
                key={phone}
                href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-300 hover:text-amber-500"
              >
                <Phone className="w-4 h-4 text-amber-500" />
                <span>{phone}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 h-56 lg:h-auto overflow-hidden">
          <img
            src={supportDeskImg}
            alt={`${supportSettings.brokerName} 24/7 support concierge specialist`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Open a New Support Ticket */}
        <div className="lg:col-span-5 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Open Encrypted Support Ticket
          </h2>
          <form onSubmit={handleCreateTicket} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.ticketSubjectMax}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Hardware wallet withdrawal verification"
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Desk Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TicketCategory)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'normal' | 'urgent')}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent Desk Escalation</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Details
              </label>
              <textarea
                rows={4}
                maxLength={FIELD_LIMITS.ticketMessageMax}
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
                placeholder="Describe your order ID, wallet network, or security request..."
                className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
            )}

            {user ? (
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                {submitting ? 'Routing Ticket...' : 'Submit to 24/7 Desk'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors"
              >
                Sign In to Contact Support
              </button>
            )}
          </form>
        </div>

        {/* Active Tickets & Live Conversation */}
        <div className="lg:col-span-7 bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col min-h-[420px]">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Support Threads ({tickets.length})
            </h2>
            {activeTicket && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {activeTicket.assignedDesk} · <strong className="capitalize">{activeTicket.status.replace('_', ' ')}</strong>
              </span>
            )}
          </div>

          {!user ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
              Sign in with Email or Gmail to view your encrypted support history and live specialist responses.
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400">
              No active tickets. Use the form on the left to reach our 24/7 New York, USA support desk.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 flex-1">
              {/* Ticket List */}
              <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                {tickets.map((t) => {
                  const selected = activeTicket?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`w-full text-left p-4 transition-colors ${
                        selected
                          ? 'bg-slate-100 dark:bg-slate-800/70'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        <span>{t.category}</span>
                        <span
                          className={
                            t.status === 'resolved'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : t.priority === 'urgent'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.subject}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {t.lastMessage}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Conversation Thread */}
              <div className="md:col-span-7 flex flex-col justify-between p-4">
                {activeTicket && (
                  <>
                    <div className="space-y-3 overflow-y-auto max-h-72 pr-1">
                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3 rounded-lg text-xs leading-relaxed ${
                            m.senderRole === 'client'
                              ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 ml-6'
                              : 'bg-amber-500/10 border border-amber-500/30 text-slate-900 dark:text-slate-100 mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {m.senderName} ({m.senderRole})
                            </span>
                          </div>
                          <p>{m.body}</p>
                        </div>
                      ))}
                    </div>

                    {activeTicket.status === 'resolved' ? (
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>This ticket has been marked resolved by the specialist desk.</span>
                      </div>
                    ) : (
                      <form onSubmit={handleSendReply} className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write a follow-up message..."
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send</span>
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
