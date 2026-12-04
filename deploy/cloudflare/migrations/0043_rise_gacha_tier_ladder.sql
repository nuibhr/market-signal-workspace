CREATE TABLE IF NOT EXISTS quay_rise_gacha_inventory_v3 (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK(rarity IN ('E', 'C', 'B', 'R', 'SR', 'SSR')),
  count INTEGER NOT NULL DEFAULT 1,
  equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0, 1)),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (profile, item_id)
);
INSERT OR IGNORE INTO quay_rise_gacha_inventory_v3(profile,item_id,rarity,count,equipped,acquired_at)
SELECT profile,item_id,
  CASE rarity
    WHEN 'GOLD' THEN 'SSR'
    WHEN 'NM' THEN 'SR'
    WHEN 'SSR' THEN 'R'
    WHEN 'SR' THEN 'B'
    WHEN 'R' THEN 'C'
    ELSE 'E'
  END,
  count,equipped,acquired_at
FROM quay_rise_gacha_inventory;
DROP TABLE IF EXISTS quay_rise_gacha_inventory;
ALTER TABLE quay_rise_gacha_inventory_v3 RENAME TO quay_rise_gacha_inventory;
