CREATE TABLE IF NOT EXISTS community_weekly_2r_plans (
  idea_id TEXT PRIMARY KEY REFERENCES community_trade_ideas(id) ON DELETE CASCADE,
  last_checked_ms INTEGER NOT NULL DEFAULT 0,
  result TEXT CHECK(result IN ('hit_tp', 'hit_sl', 'closed')),
  result_ms INTEGER,
  rewarded_ms INTEGER
);
CREATE INDEX IF NOT EXISTS community_weekly_2r_due ON community_weekly_2r_plans(last_checked_ms) WHERE result IS NULL;
CREATE INDEX IF NOT EXISTS community_weekly_2r_rewards_due ON community_weekly_2r_plans(result_ms) WHERE result='hit_tp' AND rewarded_ms IS NULL;
