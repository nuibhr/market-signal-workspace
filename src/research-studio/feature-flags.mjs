/**
 * NUGAOM Global Research Studio — Feature Flags & Configurable Entitlements
 * Keeps plan prices & quotas in declarative configuration (never hardcoded in UI logic).
 */

export function isResearchStudioEnabled(env = process.env) {
  const raw = env?.NEXT_PUBLIC_RESEARCH_STUDIO_ENABLED;
  if (raw === 'false' || raw === '0' || raw === 'off') return false;
  return true;
}

export const RESEARCH_STUDIO_PLANS = Object.freeze([
  {
    id: 'free',
    name: 'Free',
    priceThb: 0,
    aiMonthlyQuota: 5,
    maxPeers: 2,
    features: {
      interactiveChart: true,
      basicMetrics: true,
      basicWatchlist: true,
      technicalEngine: false,
      researchScore: false,
      financialOverview: true,
      valuationStudio: false,
      globalComparison: false,
      aiResearchPaper: false,
      exportPdf: false,
      advancedTemplates: false,
      customBranding: false,
      versionHistory: false,
      backtesting: false,
      publishCommunity: false,
      advancedLibrary: false,
    },
  },
  {
    id: 'plus',
    name: 'Plus',
    priceThb: 159,
    legacyPlanId: 'starter',
    aiMonthlyQuota: 30,
    maxPeers: 3,
    features: {
      interactiveChart: true,
      basicMetrics: true,
      basicWatchlist: true,
      technicalEngine: true,
      researchScore: true,
      financialOverview: true,
      valuationStudio: false,
      globalComparison: false,
      aiResearchPaper: true,
      exportPdf: false,
      advancedTemplates: false,
      customBranding: false,
      versionHistory: false,
      backtesting: false,
      publishCommunity: false,
      advancedLibrary: false,
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    priceThb: 399,
    legacyPlanId: 'pro',
    aiMonthlyQuota: 150,
    maxPeers: 6,
    features: {
      interactiveChart: true,
      basicMetrics: true,
      basicWatchlist: true,
      technicalEngine: true,
      researchScore: true,
      financialOverview: true,
      valuationStudio: true,
      globalComparison: true,
      aiResearchPaper: true,
      exportPdf: true,
      advancedTemplates: false,
      customBranding: false,
      versionHistory: true,
      backtesting: false,
      publishCommunity: false,
      advancedLibrary: true,
    },
  },
  {
    id: 'analyst',
    name: 'Analyst',
    priceThb: 990,
    legacyPlanId: 'ultimate',
    aiMonthlyQuota: 600,
    maxPeers: 6,
    features: {
      interactiveChart: true,
      basicMetrics: true,
      basicWatchlist: true,
      technicalEngine: true,
      researchScore: true,
      financialOverview: true,
      valuationStudio: true,
      globalComparison: true,
      aiResearchPaper: true,
      exportPdf: true,
      advancedTemplates: true,
      customBranding: true,
      versionHistory: true,
      backtesting: true,
      publishCommunity: true,
      advancedLibrary: true,
    },
  },
]);

export function resolveStudioEntitlement(planId = 'analyst', { previewAll = true } = {}) {
  if (previewAll) {
    const analyst = RESEARCH_STUDIO_PLANS.find((p) => p.id === 'analyst');
    return {
      ...analyst,
      isDemoPreview: true,
      previewNote: 'Prototype Preview Mode — ทดลองใช้งานครบทุกฟีเจอร์ (Production จะเชื่อมสิทธิ์จาก NUGAOM Subscription)',
    };
  }
  const found =
    RESEARCH_STUDIO_PLANS.find((p) => p.id === planId || p.legacyPlanId === planId) ||
    RESEARCH_STUDIO_PLANS[0];
  return { ...found, isDemoPreview: false, previewNote: null };
}
