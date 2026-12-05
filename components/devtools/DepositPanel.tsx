'use client';

import { useState } from 'react';
import { useCavos } from '@cavos/kit/react';
import { OnrampClosedError, OnrampUnavailableError, type OnrampNetwork, type OnrampStatus } from '@cavos/kit';
import type { Chain } from '@/lib/chains';

const NETWORK: Partial<Record<Chain, OnrampNetwork>> = {
  solana: 'solana-devnet',
  stellar: 'stellar-testnet',
};

const UNAVAILABLE: Record<string, string> = {
  onramp_disabled: 'Card deposits are not enabled for this app.',
  onramp_unavailable: 'Card deposits are not available for you here.',
  onramp_network_unavailable: 'Development apps buy on devnet/testnet, production apps on mainnet.',
  no_wallet: 'This wallet is not registered yet. Try again in a moment.',
};

const RESULT: Record<OnrampStatus, string> = {
  initialized: 'Closed before buying.',
  requires_payment: 'Closed before paying.',
  fulfillment_processing: 'Paid. The USDC is on its way to this wallet.',
  fulfillment_complete: 'Done. The USDC was sent to this wallet.',
  rejected: 'Stripe declined the purchase.',
};

/**
 * Buy USDC with a card into this wallet through Stripe's onramp, in a Cavos
 * modal over this page. The backend locks the destination to the wallet it has
 * on record. Sandbox: OTP 000000, SSN 000000000, address line 1
 * address_full_match, card 4242 4242 4242 4242.
 */
export function DepositPanel({ chain }: { chain: Chain }) {
  const { openOnramp } = useCavos();
  const network = NETWORK[chain];
  const [state, setState] = useState<'idle' | 'open' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  if (!network) return null;

  const deposit = async () => {
    setState('open');
    setMessage('');
    try {
      const result = await openOnramp(network);
      setState('done');
      setMessage(result.status ? RESULT[result.status] : 'Closed.');
    } catch (error) {
      if (error instanceof OnrampClosedError) {
        setState('idle');
        return;
      }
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
        disabled={state === 'open'}
        className="mt-3 rounded-md bg-brand px-3 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:opacity-60"
      >
        {state === 'open' ? 'Buying…' : 'Buy USDC'}
      </button>
      {message && (
        <p className={`mt-2 text-[12.5px] ${state === 'error' ? 'text-red-600' : 'text-muted'}`}>{message}</p>
      )}
    </div>
  );
}
