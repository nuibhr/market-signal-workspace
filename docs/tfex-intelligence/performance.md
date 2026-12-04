# TFEX Intelligence performance and verification

Measured 1 December 2026 in headless Chromium (Chrome channel) on the development Mac, loopback production-mode Next.js build with disposable SQLite. A fresh browser context was used for each viewport, then the first chart was rendered. No simulated mobile CPU or network throttle was applied. Measurements are single-run observations that include the app shell and may vary with font loading and runtime warm-up.

| Viewport | Copy button top | TTFB | First contentful paint | Same-origin resources |
|---|---:|---:|---:|---:|
| 360 × 800 | 574 px | 200 ms | 1308 ms | 37 |
| 390 × 844 | 574 px | 15 ms | 1024 ms | 38 |
| 430 × 932 | 556 px | 11 ms | 232 ms | 38 |
| 1280 × 900 | 647 px | 11 ms | 200 ms | 38 |
| 1440 × 900 | 631 px | 10 ms | 212 ms | 38 |
| 1920 × 1080 | 631 px | 9 ms | 224 ms | 38 |

- First-screen HTML was 19,025 encoded bytes. Same-origin JavaScript was 526,671 encoded bytes, including shared NUGAOM providers and the lazy-loaded chart. The Gold fixture API response was 62,458 uncompressed bytes. Figures are total route measurements.
- The QA browser found zero horizontal overflow on all six viewports in SET50, Gold and Dark Mode. Desktop keeps the sidebar and chart beside the setup. Mobile shows the setup ahead of the chart, with five touch targets of at least 44px in the bottom navigation.
- From initial load, SET50 copy takes one tap. Switching to Gold and copying takes two taps. Risk, alerts, and performance panels each have a one-tap navigation path. Tested clipboard contained DEMO, contract and side, trigger, expiry, TP1/TP2, SL and net modeled RR.
- Tested offline and reconnect on 390 px, demo preference persistence, real-mode guest rejection, no demo stats presented as verified history, and preservation of the explicit legacy view and symbol deep links. A separate HTTP check used a locally minted session with trial rights to verify market access is permitted while paid preferences and historical reports remain forbidden.
- Verified 48 targeted engine, integration and regression tests. The native local D1 check covered migration, worker lease, plan dedup and audit transitions. SQLite schema opened at v33. The production-mode build completed.
- Worker work is centralized and bounded, but no licensed network throughput or production VPS load was benchmarked. The large initial JS cost includes the existing shell. Per-user traffic for the scan route is a bounded snapshot read with reconnect/backoff, rather than a provider call.
