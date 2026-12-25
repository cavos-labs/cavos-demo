'use client';

import { useCallback, useEffect, useState } from 'react';
import { useCavos } from '@cavos/kit/react';
import { evmExplorerTxUrl, type CavosEvm } from '@cavos/kit/evm';
import { ArrowDownToLine, Check, ExternalLink, RefreshCw, Send } from 'lucide-react';
import { formatNative, parseNative } from '@/lib/chains';
import { EVM_TESTNETS, FAUCETS, USDC, USDC_DECIMALS, USDC_FAUCET, evmNetworkOf } from '@/lib/evm';

const NATIVE_DECIMALS = 18;
const FIELD =
  'w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-base text-ink outline-none transition-colors focus:border-ink sm:text-[13px]';

type Asset = 'native' | 'usdc';
type SendState =
  | { kind: 'idle' }
  | { kind: 'busy'; label: string }
  | { kind: 'done'; hash: string }
  | { kind: 'error'; message: string; hash?: string };

interface Props {
  chainId: number;
  setChainId: (chainId: number) => void;
}

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/**
 * One address on every EVM network. The network is a choice per call, not per
 * wallet, so picking another one reconnects nothing. The account pays its own
 * fees, so it needs some of the network's own asset before it can send.
 */
export function EvmPanel({ chainId, setChainId }: Props) {
  const { wallet: active } = useCavos();
  const wallet = active?.chain === 'evm' ? (active as CavosEvm) : null;
  const network = evmNetworkOf(chainId);
  const usdc = USDC[chainId];

  const [balances, setBalances] = useState<{ native: bigint; usdc: bigint | null } | null>(null);
  const [balanceError, setBalanceError] = useState('');
  const [loading, setLoading] = useState(false);
  const [reads, setReads] = useState(0);
  const refresh = useCallback(() => setReads((n) => n + 1), []);

  useEffect(() => {
    if (!wallet) return;
    // A slow answer for the network the user just left must not land on this one.
    let current = true;
    setLoading(true);
    setBalances(null);
    setBalanceError('');
    Promise.all([wallet.balance(chainId), usdc ? wallet.balance(chainId, usdc) : null])
      .then(([native, token]) => current && setBalances({ native, usdc: token }))
      .catch((error) => current && setBalanceError(messageOf(error, 'Balance read failed')))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [wallet, chainId, usdc, reads]);

  const [asset, setAsset] = useState<Asset>('native');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [state, setState] = useState<SendState>({ kind: 'idle' });
  const sendsUsdc = asset === 'usdc' && usdc !== undefined;
  const symbol = sendsUsdc ? 'USDC' : network.symbol;
  const busy = state.kind === 'busy';

  const choose = (id: number) => {
    setChainId(id);
    setAsset('native');
    setState({ kind: 'idle' });
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!wallet || busy) return;
    if (!/^0x[0-9a-fA-F]{40}$/.test(to.trim())) return setState({ kind: 'error', message: 'Enter an address that starts with 0x' });
    if (!/^\d*\.?\d+$/.test(amount.trim())) return setState({ kind: 'error', message: 'Enter a valid amount' });
    const units = parseNative(amount, sendsUsdc ? USDC_DECIMALS : NATIVE_DECIMALS);
    if (units <= 0n) return setState({ kind: 'error', message: 'Amount too small' });

    let hash: string | undefined;
    try {
      setState({ kind: 'busy', label: 'Sending…' });
      hash = await wallet.transfer({ chainId, to: to.trim(), amount: units, ...(sendsUsdc ? { token: usdc } : {}) });
      setState({ kind: 'busy', label: 'Waiting for the network…' });
      const receipt = await wallet.waitForReceipt(chainId, hash);
      if (receipt.status === 'reverted') throw new Error('The network reverted this transaction');
      setState({ kind: 'done', hash });
      setAmount('');
    } catch (error) {
      setState({ kind: 'error', message: messageOf(error, 'Transaction failed'), hash });
    }
    refresh();
  };

  return (
    <>
      <div className="px-5 py-4">
        <Section title="Network">
          <select aria-label="Network" value={chainId} disabled={busy} onChange={(e) => choose(Number(e.target.value))} className={FIELD}>
            {EVM_TESTNETS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-[11px] text-muted">The address is the same on all of them. Each network has its own balance.</p>
        </Section>
      </div>

      <div className="px-5 py-4">
        <Section title="Balance">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <Balance amount={balances?.native} decimals={NATIVE_DECIMALS} symbol={network.symbol} />
              {usdc && <Balance amount={balances?.usdc ?? undefined} decimals={USDC_DECIMALS} symbol="USDC" />}
            </div>
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              aria-label="Refresh balance"
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
          {balanceError && <p className="mt-2 text-[12px] leading-relaxed text-red-600 [overflow-wrap:anywhere]">{balanceError}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {FAUCETS[chainId] && <FaucetLink href={FAUCETS[chainId]} symbol={network.symbol} />}
            {usdc && <FaucetLink href={USDC_FAUCET} symbol="USDC" />}
          </div>
        </Section>
      </div>

      <div className="px-5 py-4">
        <Section title="Send">
          <form onSubmit={send} className="space-y-2.5">
            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-muted">Destination</span>
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="0x…" className={`${FIELD} font-mono sm:text-[12px]`} />
            </label>
            <div className="flex items-end gap-2">
              <label className="block min-w-0 flex-1">
                <span className="mb-1 block text-[11.5px] font-medium text-muted">Amount</span>
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.0" className={FIELD} />
              </label>
              <select aria-label="Asset" value={sendsUsdc ? 'usdc' : 'native'} onChange={(e) => setAsset(e.target.value as Asset)} className={`${FIELD} !w-auto`}>
                <option value="native">{network.symbol}</option>
                {usdc && <option value="usdc">USDC</option>}
              </select>
            </div>
            <button
              type="submit"
              disabled={busy || !wallet}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-[13px] font-semibold text-white transition-all hover:bg-brand-hover active:scale-[0.99] disabled:opacity-60"
            >
              <Send size={14} />
              {state.kind === 'busy' ? state.label : `Send ${symbol}`}
            </button>
          </form>
          {state.kind === 'done' && (
            <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
              <Check size={13} className="shrink-0" /> Confirmed. <TxLink chainId={chainId} hash={state.hash} />
            </p>
          )}
          {state.kind === 'error' && (
            <p className="mt-2.5 rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-600 [overflow-wrap:anywhere]">
              {state.message} {state.hash && <TxLink chainId={chainId} hash={state.hash} />}
            </p>
          )}
          <p className="mt-2 text-[11px] text-muted">
            The network fee comes out of this account, in {network.symbol}. Small amounts are signed without asking.
          </p>
        </Section>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{title}</p>
      {children}
    </div>
  );
}

function Balance({ amount, decimals, symbol }: { amount: bigint | undefined; decimals: number; symbol: string }) {
  return (
    <p className="font-mono text-[20px] font-semibold text-ink">
      {amount === undefined ? <span className="font-normal text-muted">—</span> : formatNative(amount, decimals, 6)}
      <span className="ml-1.5 font-sans text-[13px] font-medium text-muted">{symbol}</span>
    </p>
  );
}

function FaucetLink({ href, symbol }: { href: string; symbol: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 py-1.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40"
    >
      <ArrowDownToLine size={13} />
      Get test {symbol}
      <ExternalLink size={12} className="text-muted" />
    </a>
  );
}

function TxLink({ chainId, hash }: { chainId: number; hash: string }) {
  if (!evmNetworkOf(chainId).explorer) return <code className="font-mono">{hash.slice(0, 12)}…</code>;
  return (
    <a href={evmExplorerTxUrl(chainId, hash) ?? undefined} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold underline">
      view tx <ExternalLink size={10} />
    </a>
  );
}
