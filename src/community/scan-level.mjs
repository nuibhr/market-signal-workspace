export const SCAN_DAY_SCHEMA = `CREATE TABLE IF NOT EXISTS community_scan_days (
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  scan_day TEXT NOT NULL,
  PRIMARY KEY(member_id, scan_day)
);
CREATE TABLE IF NOT EXISTS community_avatars (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  appearance TEXT NOT NULL,
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_avatars_seen ON community_avatars(seen);
`;

export function scanDayCredit(memberId, day, results) {
  if (!results.some(row => row.status === 'available' && row.signalEligible)) return [];
  return [{sql:'INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)',params:[memberId, day]}];
}
