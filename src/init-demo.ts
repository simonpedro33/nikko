import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath = path.resolve(process.cwd(), "data", "atlas.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    country TEXT,
    city TEXT,
    website TEXT,
    scan_status TEXT NOT NULL DEFAULT 'pending'
  ) STRICT;

  CREATE VIEW IF NOT EXISTS v_nikko_queue AS
  SELECT id, name, type, country, city, website
  FROM organizations
  WHERE website IS NOT NULL AND trim(website) <> '' AND scan_status = 'pending';

  CREATE VIEW IF NOT EXISTS v_nikko_eval_set AS
  SELECT id, name, type, country, city, website
  FROM organizations
  WHERE website IS NOT NULL AND trim(website) <> '' AND scan_status = 'mapped_manual';
`);

const insert = db.prepare(`
  INSERT OR IGNORE INTO organizations (id, name, type, country, city, website, scan_status)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const demoOrgs = [
  ["org_demo_001", "Mozilla Foundation", "Foundation", "USA", "San Francisco", "https://foundation.mozilla.org/", "pending"],
  ["org_demo_002", "Linux Foundation", "Non-Profit", "USA", "San Francisco", "https://www.linuxfoundation.org/", "pending"],
  ["org_demo_003", "Wikimedia Foundation", "Foundation", "USA", "San Francisco", "https://wikimediafoundation.org/", "mapped_manual"],
];

for (const row of demoOrgs) {
  insert.run(...row);
}

db.close();
console.log(`✅ Synthetic demo Atlas initialized at: ${dbPath}`);
