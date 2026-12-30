import React, { useEffect, useRef, useState } from 'react';
import { Bot, Headphones, Send, X, Mail } from 'lucide-react';
import { useSupportSettings } from '../lib/supportSettings';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AiLiveSupportWidgetProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onOpenSupportPage: () => void;
}

const QUICK_PROMPTS = [
  'How do I create an account?',
  'Can I add my Passport or ID later?',
  'How do trading bots work?',
  'How do I contact support?',
];

export const AiLiveSupportWidget: React.FC<AiLiveSupportWidgetProps> = ({
  open,
  onOpenChange,
  onOpenSupportPage,
}) => {
  const supportSettings = useSupportSettings();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Welcome to ${supportSettings.brokerName} 24/7 AI Live Support. Ask anything about creating an account, optional ID verification in Settings, trading bots, markets, custody, or legal guidelines.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const response = await fetch('/api/support-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brokerName: supportSettings.brokerName,
          institutionalName: supportSettings.institutionalName,
          officeAddress: supportSettings.officeAddress,
          supportEmail: supportSettings.supportEmail,
          supportPhones: supportSettings.supportPhones,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        setErrorMsg(data.error || 'Unable to get a response right now. Please try again.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.reply as string,
        },
      ]);
    } catch {
      setErrorMsg('Network error reaching AI Live Support. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-amber-500 text-slate-950 font-semibold text-xs shadow-xl hover:bg-amber-400 transition-colors"
        >
          <Bot className="w-4 h-4 shrink-0" />
          <span>24/7 AI Live Support</span>
        </button>
      ) : (
        <div
          className="w-[340px] sm:w-[380px] h-[520px] max-h-[82vh] bg-white dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-label={`${supportSettings.brokerName} 24/7 AI Live Support`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#090B0E] border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">{supportSettings.brokerName} AI Live Support</p>
                <p className="text-[11px] text-emerald-400">Available 24/7 · Instant Help</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close AI Live Support"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 dark:bg-[#090B0E]/60">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-amber-500 text-slate-950 font-medium'
                      : 'bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 hover:border-amber-500 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-xl px-3.5 py-2 text-xs bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 text-slate-500">
                  Thinking...
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300 space-y-1.5">
                <p>{errorMsg}</p>
                <a
                  href={`mailto:${supportSettings.supportEmail}`}
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  <Mail className="w-3 h-3" />
                  <span>{supportSettings.supportEmail}</span>
                </a>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask ${supportSettings.brokerName} 24/7 AI support...`}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="p-2 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Never share passwords or private keys.</span>
              <button
                type="button"
                onClick={onOpenSupportPage}
                className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline font-medium"
              >
                <Headphones className="w-3 h-3" />
                <span>Human Desk</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
