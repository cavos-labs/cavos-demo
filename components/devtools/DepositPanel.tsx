'use client';

import { useState } from 'react';
import { useCavos } from '@cavos/kit/react';
import { OnrampUnavailableError, type OnrampNetwork } from '@cavos/kit';
import type { Chain } from '@/lib/chains';

const NETWORK: Partial<Record<Chain, OnrampNetwork>> = {
  solana: 'solana-devnet',
  stellar: 'stellar-testnet',
};

const UNAVAILABLE: Record<string, string> = {
  onramp_disabled: 'Card deposits are not enabled for this app.',
  onramp_unavailable: 'Card deposits are not available for you here.',
  onramp_network_unavailable: 'This backend serves the other mode (live keys serve mainnet only).',
  no_wallet: 'This wallet is not registered yet. Try again in a moment.',
};

/**
 * Buy USDC with a card into this wallet through Stripe's hosted onramp.
 * The backend locks the destination to the wallet it has on record.
 * Sandbox: OTP 000000, SSN 000000000, card 4242 4242 4242 4242, ≤ 100 USD.
 */
export function DepositPanel({ chain }: { chain: Chain }) {
  const { openOnramp } = useCavos();
  const network = NETWORK[chain];
  const [state, setState] = useState<'idle' | 'opening' | 'opened' | 'error'>('idle');
  const [message, setMessage] = useState('');

  if (!network) return null;

  const deposit = async () => {
    setState('opening');
    setMessage('');
    try {
      const session = await openOnramp(network);
      setState('opened');
      setMessage(`Stripe opened in a new tab. Purchase ${session.onrampId.slice(0, 8)}.`);
    } catch (error) {
      setState('error');
      setMessage(
        error instanceof OnrampUnavailableError
          ? UNAVAILABLE[error.reason]
          : error instanceof Error
            ? error.message
            : 'Could not start the deposit',
      );
    }
  };

  return (
    <div>
      <h3 className="text-[15px] font-medium text-ink">Deposit with card</h3>
      <p className="mt-1 text-[12px] text-muted">
        Buy USDC through Stripe. It arrives in this wallet.
        {chain === 'stellar' && ' The account needs a USDC trustline first.'}
      </p>
      <button
        type="button"
        onClick={deposit}
        disabled={state === 'opening'}
        className="mt-3 rounded-md bg-brand px-3 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:opacity-60"
      >
        {state === 'opening' ? 'Opening Stripe…' : 'Buy USDC'}
      </button>
      {message && (
        <p className={`mt-2 text-[12.5px] ${state === 'error' ? 'text-red-600' : 'text-muted'}`}>{message}</p>
      )}
    </div>
  );
}
