-- Track ASL 050 sub-teams (kaija / mira) across partner leads and verified members.

ALTER TABLE partner_account_leads ADD COLUMN broker_team TEXT;
ALTER TABLE members ADD COLUMN broker_team TEXT;
CREATE INDEX IF NOT EXISTS partner_leads_team_idx ON partner_account_leads(broker_id, broker_team, created_at DESC);
