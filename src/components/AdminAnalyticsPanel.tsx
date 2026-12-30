import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Send } from 'lucide-react';
import { formatUsd } from '../lib/marketData';
import type { SupportTicket, TradeOrder, UserAccount } from '../types/broker';

interface AdminAnalyticsPanelProps {
  users: UserAccount[];
  trades: TradeOrder[];
  tickets: SupportTicket[];
  broadcastTitle: string;
  broadcastMessage: string;
  onBroadcastTitleChange: (val: string) => void;
  onBroadcastMessageChange: (val: string) => void;
  onBroadcastSubmit: (e: React.FormEvent) => void;
  busy: boolean;
}

const CHART_COLORS = ['#10b981', '#f59e0b', '#f43f5e', '#64748b'];

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (cell: string | number) => `"${String(cell).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({
  users,
  trades,
  tickets,
  broadcastTitle,
  broadcastMessage,
  onBroadcastTitleChange,
  onBroadcastMessageChange,
  onBroadcastSubmit,
  busy,
}) => {
  const statusData = useMemo(() => {
    const active = users.filter((u) => u.status === 'active').length;
    const restricted = users.filter((u) => u.status === 'restricted').length;
    const suspended = users.filter((u) => u.status === 'suspended').length;
    return [
      { name: 'Active', value: active },
      { name: 'Restricted', value: restricted },
      { name: 'Suspended', value: suspended },
    ].filter((d) => d.value > 0);
  }, [users]);

  const ticketCategoryData = useMemo(() => {
    const map: Record<string, number> = {};
    tickets.forEach((t) => {
      map[t.category] = (map[t.category] ?? 0) + 1;
    });
    return Object.entries(map).map(([category, count]) => ({
      category: category.replace(' & ', '\n'),
      count,
    }));
  }, [tickets]);

  const volumeByPairData = useMemo(() => {
    const map: Record<string, number> = {};
    trades.forEach((t) => {
      map[t.pair] = (map[t.pair] ?? 0) + t.totalUsd;
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([pair, volume]) => ({ pair, volume: Number(volume.toFixed(2)) }));
  }, [trades]);

  const totalCustodyUsd = useMemo(
    () => users.reduce((sum, u) => sum + (u.cashUsdBalance ?? 0), 0),
    [users]
  );

  const handleExportUsersCsv = () => {
    downloadCsv(
      `exxonfx-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['UID', 'Display Name', 'Email', 'Role', 'KYC Tier', 'Status', 'Cash USD', 'MFA Enabled'],
      users.map((u) => [
        u.uid,
        u.displayName,
        u.email,
        u.role,
        u.kycTier,
        u.status,
        u.cashUsdBalance,
        u.mfaEnabled ? 'Yes' : 'No',
      ])
    );
  };

  const handleExportTradesCsv = () => {
    downloadCsv(
      `exxonfx-trades-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Trade ID', 'User ID', 'Pair', 'Side', 'Type', 'Qty', 'Price USD', 'Total USD', 'Status'],
      trades.map((t) => [
        t.id,
        t.userId,
        t.pair,
        t.side,
        t.orderType,
        t.quantity,
        t.priceUsd,
        t.totalUsd,
        t.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Quick Reports & Totals Bar */}
      <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Operations Analytics &amp; Reports
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live client custody total:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {formatUsd(totalCustodyUsd)}
            </strong>{' '}
            across {users.length} registered accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportUsersCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-amber-500" />
            <span>Export Customers CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportTradesCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-amber-500" />
            <span>Export Trades CSV</span>
          </button>
        </div>
      </div>

      {/* 3 Recharts Visual Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Account Status Distribution
          </h3>
          <div className="h-52">
            {statusData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No accounts loaded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {statusData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1117',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            {statusData.map((d, idx) => (
              <span key={d.name} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                <span>
                  {d.name}: {d.value}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Enquiries &amp; Tickets by Category
          </h3>
          <div className="h-56">
            {ticketCategoryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No enquiries recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketCategoryData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1117',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Executed Volume by Pair (USD)
          </h3>
          <div className="h-56">
            {volumeByPairData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No trade executions recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeByPairData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="pair" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatUsd(Number(val)), 'Volume']}
                    contentStyle={{
                      backgroundColor: '#0D1117',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="volume" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Broadcast Desk Notice to All Customers */}
      <form
        onSubmit={onBroadcastSubmit}
        className="bg-white dark:bg-[#11151C] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Broadcast Desk Notice to All Customers
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Send a live operational announcement straight into every registered customer&apos;s private dashboard updates feed (up to 40 accounts per batch).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            maxLength={100}
            value={broadcastTitle}
            onChange={(e) => onBroadcastTitleChange(e.target.value)}
            placeholder="Announcement headline (e.g. Scheduled Maintenance Notice)"
            className="md:col-span-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            maxLength={320}
            value={broadcastMessage}
            onChange={(e) => onBroadcastMessageChange(e.target.value)}
            placeholder="Clear message shown on all customer dashboards..."
            className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || users.length === 0 || !broadcastTitle.trim() || !broadcastMessage.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{busy ? 'Broadcasting...' : `Send to All ${Math.min(40, users.length)} Customers`}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
