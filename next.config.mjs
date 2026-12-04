const headers = [
  ...(process.env.NUGAOM_REVIEW_MODE === 'true' ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }] : []),
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'" },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];
export default {
  poweredByHeader: false,
  images: { unoptimized: true },
  serverExternalPackages: process.env.NUGAOM_CLOUD_BUILD==='true' ? [] : ['wrangler'],
  distDir: process.env.NUGAOM_REVIEW_MODE === 'true' ? '.next-review' : '.next',
  webpack(config) {
    if(process.env.NUGAOM_CLOUD_BUILD==='true'){
      config.resolve.alias['node:sqlite']=new URL('./deploy/cloudflare/node-sqlite-unavailable.mjs',import.meta.url).pathname;
      config.resolve.alias.wrangler=new URL('./deploy/cloudflare/development-bridge-unavailable.mjs',import.meta.url).pathname;
    }
    return config;
  },
  // Local databases, SDK runtimes and diagnostics are runtime state, not release files.
  outputFileTracingExcludes: { '/*': ['./data/**/*'] },
  outputFileTracingIncludes: { '/api/admin/webull': [
    './scripts/scan-webull.mjs', './scripts/webull-bars.py', './src/webull-lab/**/*.mjs',
    './src/analysis/technical.mjs', './src/analysis/pivots.mjs', './src/analysis/chart-levels.mjs',
    './src/analysis/us-candles.mjs', './src/markets/us-liquid-500.mjs', './src/markets/us-universe.mjs',
  ], '/api/forex/mt5/connector': [
    './src/forex-mt5/connector.mq5', './src/forex-mt5/connector.ex5',
    './src/forex-mt5/customer-relay.zip',
  ] },
  async redirects() {
    return [
      { source: '/dr-strategy', destination: '/dr', permanent: true },
      { source: '/thai-dividend', destination: '/thai', permanent: true },
    ];
  },
  async headers() {
    const sameOriginFrame = [
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'" },
    ];
    return [
      { source: '/:path*', headers },
      { source: '/thai', headers: sameOriginFrame },
      { source: '/dr', headers: sameOriginFrame },
      { source: '/us', headers: sameOriginFrame },
      { source: '/tfex', headers: sameOriginFrame },
      { source: '/research', headers: sameOriginFrame },
    ];
  },
};
