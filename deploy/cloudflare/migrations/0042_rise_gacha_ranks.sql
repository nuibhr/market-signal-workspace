CREATE TABLE IF NOT EXISTS quay_rise_gacha_inventory_v2 (
  profile TEXT NOT NULL REFERENCES quay_profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK(rarity IN ('C', 'R', 'SR', 'SSR', 'NM', 'GOLD')),
  count INTEGER NOT NULL DEFAULT 1,
  equipped INTEGER NOT NULL DEFAULT 0 CHECK(equipped IN (0, 1)),
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (profile, item_id)
);
INSERT OR IGNORE INTO quay_rise_gacha_inventory_v2(profile,item_id,rarity,count,equipped,acquired_at)
SELECT profile,item_id,CASE WHEN rarity='S' THEN 'C' ELSE rarity END,count,equipped,acquired_at
FROM quay_rise_gacha_inventory;
DROP TABLE IF EXISTS quay_rise_gacha_inventory;
ALTER TABLE quay_rise_gacha_inventory_v2 RENAME TO quay_rise_gacha_inventory;
