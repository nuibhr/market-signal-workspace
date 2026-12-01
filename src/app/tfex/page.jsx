import { currentMember } from '../../membership/server.mjs';
import { tfexEntitlements } from '../../tfex-intelligence/entitlements.mjs';
import { demoFor } from '../../tfex-intelligence/demo.mjs';
import Intelligence from '../../components/tfex-intelligence/intelligence.jsx';

export const metadata = { title: 'TFEX Intelligence | NUGAOM' };

export default async function MarketPage({ searchParams }) {
  const params = await searchParams;
  const legacy = params.view === 'workspace' || (params.view !== 'intelligence' && typeof params.symbol === 'string');
  if (legacy) {
    const { default: Workspace } = await import('../../components/workspace/workspace.jsx');
    return <Workspace key="tfex" marketId="tfex" initialSymbol={typeof params.symbol === 'string' ? params.symbol : null}/>;
  }
  const rights = tfexEntitlements(await currentMember());
  const defaultMode = process.env.TFEX_INTELLIGENCE_ENABLED === 'true' && rights.market ? 'market' : 'demo';
  const mode = params.mode === 'market' ? 'market' : params.mode === 'demo' ? 'demo' : defaultMode;
  const product = params.product === 'GO' ? 'GO' : 'S50';
  return <Intelligence key={mode} mode={mode} initialProduct={product} rights={rights}
    initialSnapshot={mode === 'demo' ? demoFor(product) : null}/>;
}
