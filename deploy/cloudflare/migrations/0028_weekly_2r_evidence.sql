ALTER TABLE community_weekly_2r_plans ADD COLUMN evidence_json TEXT;
ALTER TABLE community_weekly_2r_plans ADD COLUMN data_state TEXT CHECK(data_state IN ('missing', 'unverified'));
CREATE INDEX IF NOT EXISTS community_weekly_2r_ranked ON community_weekly_2r_plans(result_ms)
  WHERE result IN ('hit_tp', 'hit_sl') AND evidence_json IS NOT NULL;
