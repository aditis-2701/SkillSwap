import { useEffect, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { apiDownload, apiRequest } from '../lib/api.ts';
import { useSkillSwap } from '../context/SkillSwapContext.tsx';
import type { WalletSummary } from '../types.ts';

const TX_TYPE_LABELS: Record<string, string> = {
  initial_grant: 'Initial Grant',
  booking_deduction: 'Booking Deduction',
  cancellation_refund: 'Cancellation Refund',
  mentor_earning: 'Mentor Earning',
  mentor_cancellation_refund: 'Mentor Cancel Refund',
  admin_adjustment: 'Admin Adjustment',
};

export function WalletPage() {
  const { mode, member, selectDemoMember, setAuthModalOpen, notify } = useSkillSwap();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!member || mode === 'guest') {
      setWallet(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<WalletSummary>('/api/wallet')
      .then((res) => {
        if (active) setWallet(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load wallet ledger.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [member?.id, mode]);

  if (!member || mode === 'guest') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="nb-card rounded-3xl bg-[#1C1C1F] p-8 space-y-4">
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">Credit Wallet</h1>
          <p className="text-sm text-[#B8B8BD]">
            Enter Demo Mode or sign in to view your credit balance and audited ledger transactions.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => selectDemoMember('demo-aarav')}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] text-[#F1F1F1] text-sm font-extrabold cursor-pointer"
            >
              Enter Demo Mode
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="nb-btn px-5 py-2.5 rounded-xl bg-[#252529] hover:bg-[#39393E]/60 border-[#C5C5C9]/45 text-[#F1F1F1] text-sm font-bold cursor-pointer"
            >
              Sign In / Register
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div className="nb-card rounded-2xl bg-[#141414] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#F1F1F1]">Credit Wallet</h1>
          <p className="text-sm text-[#B8B8BD] font-medium mt-1">
            Internal learning credits for {member.displayName}. Credits cannot be exchanged for cash.
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              await apiDownload('/api/wallet/export', `skillswap-ledger-${member.id}.csv`);
            } catch (err) {
              notify('error', err instanceof Error ? err.message : 'Unable to export wallet ledger.');
            } finally {
              setExporting(false);
            }
          }}
          className="nb-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#9E202B] hover:bg-[#B52D38] disabled:opacity-60 text-xs font-extrabold text-[#F1F1F1] whitespace-nowrap self-start cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporting...' : 'Export Ledger CSV'}
        </button>
      </div>

      {error ? (
        <div className="nb-card rounded-2xl bg-[#252529] border-[#9E202B] p-5 text-sm font-bold text-[#FCA5A5]">{error}</div>
      ) : loading || !wallet ? (
        <div className="h-48 rounded-2xl bg-[#1C1C1F] border-2 border-[#39393E] animate-pulse" />
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F] border-[#9E202B] text-[#F1F1F1]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#C5C5C9]">Current Balance</div>
              <div className="font-display text-3xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-1">
                {wallet.balance} cr
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FCA5A5]">
                <ShieldCheck className="w-3.5 h-3.5" />
                {wallet.isReconciled
                  ? `Ledger reconciled (${wallet.reconciledBalance} cr)`
                  : `Reconciliation delta`}
              </div>
            </div>

            <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Total Earned Teaching</div>
              <div className="font-display text-3xl font-extrabold text-[#B52D38] font-mono-tabular mt-1">
                +{wallet.totalEarned} cr
              </div>
              <div className="mt-2 text-[11px] text-[#85858B]">Credited upon mentor completion</div>
            </div>

            <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Total Spent Learning</div>
              <div className="font-display text-3xl font-extrabold text-[#F1F1F1] font-mono-tabular mt-1">
                -{wallet.totalSpent} cr
              </div>
              <div className="mt-2 text-[11px] text-[#85858B]">Deducted atomically at booking</div>
            </div>

            <div className="nb-card p-5 rounded-2xl bg-[#1C1C1F]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#85858B]">Total Refunded</div>
              <div className="font-display text-3xl font-extrabold text-[#C5C5C9] font-mono-tabular mt-1">
                +{wallet.totalRefunded} cr
              </div>
              <div className="mt-2 text-[11px] text-[#85858B]">Separate reversal entries</div>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="nb-card-lg rounded-2xl bg-[#1C1C1F] overflow-hidden">
            <div className="px-5 py-4 bg-[#141414] border-b-2 border-[#39393E] flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-[#F1F1F1]">Ledger History</h2>
              <span className="font-mono-tabular text-xs font-bold text-[#C5C5C9]">
                {wallet.transactions.length} posted entries
              </span>
            </div>

            {wallet.transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#85858B]">No ledger transactions yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#39393E] text-xs text-[#85858B] bg-[#141414]">
                      <th className="py-3 px-4 font-extrabold">Timestamp</th>
                      <th className="py-3 px-4 font-extrabold">Type</th>
                      <th className="py-3 px-4 font-extrabold">Description</th>
                      <th className="py-3 px-4 font-extrabold">Booking Ref</th>
                      <th className="py-3 px-4 font-extrabold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y-2 divide-[#39393E]/60">
                    {wallet.transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#252529]">
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#85858B] whitespace-nowrap">
                          {new Date(tx.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-xs font-bold text-[#F1F1F1] whitespace-nowrap">
                          {TX_TYPE_LABELS[tx.type] || tx.type}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#B8B8BD] max-w-md">{tx.description}</td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#85858B] whitespace-nowrap">
                          {tx.publicBookingId || '—'}
                        </td>
                        <td
                          className={`py-3 px-4 font-mono-tabular text-xs font-extrabold text-right whitespace-nowrap ${
                            tx.direction === 'CREDIT' ? 'text-[#C5C5C9]' : 'text-[#FCA5A5]'
                          }`}
                        >
                          {tx.direction === 'CREDIT' ? `+${tx.amount}` : `-${tx.amount}`} cr
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
