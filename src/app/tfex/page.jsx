import Workspace from '../../components/workspace/workspace.jsx';
import { currentMember } from '../../membership/server.mjs';
import { tfexEntitlements } from '../../tfex-intelligence/entitlements.mjs';
import { demoFor } from '../../tfex-intelligence/demo.mjs';
import Intelligence from '../../components/tfex-intelligence/intelligence.jsx';

export const metadata = { title: 'TFEX | Nugaom AI Pick' };

export default async function MarketPage({ searchParams }) {
  const params = await searchParams;
  // Explicit standalone preview only when ?view=intelligence is requested;
  // default /tfex stays inside the unified Nugaom Workspace with TFEX Intelligence integrated as Tab #1.
  if (params.view === 'intelligence') {
    const rights = tfexEntitlements(await currentMember());
    const mode = params.mode === 'market' ? 'market' : 'demo';
    const product = params.product === 'GO' ? 'GO' : 'S50';
    return <Intelligence key={mode} mode={mode} initialProduct={product} rights={rights}
      initialSnapshot={mode === 'demo' ? demoFor(product) : null}/>;
  }
  return <Workspace key="tfex" marketId="tfex" initialSymbol={typeof params.symbol === 'string' ? params.symbol : null}/>;
}
