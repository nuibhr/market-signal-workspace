-- Stripe invoice payment ledger for accurate per-customer totals, revenue reporting, and ordered affiliate tracking.

CREATE TABLE IF NOT EXISTS billing_payments (
  invoice_id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK(mode IN ('test','live')),
  subscription_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  plan_id TEXT,
  interval TEXT NOT NULL DEFAULT 'month' CHECK(interval IN ('month','year')),
  amount_paid_satang INTEGER NOT NULL CHECK(amount_paid_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'thb',
  status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','refunded','void')),
  period_start TEXT,
  period_end TEXT,
  paid_at TEXT NOT NULL,
  invoice_number TEXT,
  hosted_invoice_url TEXT,
  stripe_event_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS billing_payments_member_idx ON billing_payments(member_id, mode, paid_at DESC);
CREATE INDEX IF NOT EXISTS billing_payments_paid_at_idx ON billing_payments(mode, paid_at DESC);
