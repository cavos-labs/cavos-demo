import { EVM_NETWORKS } from '@cavos/kit/evm';

/** The demo runs on testnets, so it offers every EVM testnet the kit knows. */
export const EVM_TESTNETS = EVM_NETWORKS.filter((network) => network.testnet);
export type EvmTestnet = (typeof EVM_TESTNETS)[number];

export const DEFAULT_EVM_CHAIN_ID = 84532; // Base Sepolia

export const USDC_DECIMALS = 6;
export const USDC_FAUCET = 'https://faucet.circle.com';

/** Circle's testnet USDC, on the networks its faucet serves. */
export const USDC: Record<number, string> = {
  11155111: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
  84532: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  763373: '0xFabab97dCE620294D2B0b0e46C68964e326300Ac',
  421614: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d',
  11155420: '0x5fd84259d66Cd46123540766Be93DFE6D43130D7',
  80002: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
};

/** Faucets for the asset fees are paid in. Networks without one here have their own. */
export const FAUCETS: Record<number, string> = {
  11155111: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia',
  84532: 'https://portal.cdp.coinbase.com/products/faucet',
  763373: 'https://inkonchain.com/faucet',
};

export function evmNetworkOf(chainId: number): EvmTestnet {
  return EVM_TESTNETS.find((network) => network.id === chainId) ?? EVM_TESTNETS[0];
}

export function evmAddressUrl(chainId: number, address: string): string | null {
  const { explorer } = evmNetworkOf(chainId);
  return explorer ? `${explorer}/address/${address}` : null;
}
