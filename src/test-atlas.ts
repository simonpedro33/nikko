import "dotenv/config";
import { DatabaseSync } from "node:sqlite";

const dbPath = process.env.ATLAS_DB_PATH;
if (!dbPath) {
  console.error("❌ Missing ATLAS_DB_PATH in .env");
  process.exit(1);
}

const db = new DatabaseSync(dbPath, { readOnly: true });

interface OrgRow {
  id: string;
  name: string;
  type: string | null;
  country: string | null;
  city: string | null;
  website: string;
}

const rows = db
  .prepare(
    `SELECT id, name, type, country, city, website
     FROM organizations
     WHERE website IS NOT NULL AND trim(website) <> ''
     ORDER BY updated_at DESC
     LIMIT 5`
  )
  .all() as unknown as OrgRow[];

console.log(`\n🦊 Nikko connected to Atlas (${dbPath})`);
console.log(`First ${rows.length} institutions with website:\n`);

for (const org of rows) {
  const loc = [org.city, org.country].filter(Boolean).join(", ") || "Unknown location";
  console.log(`- [${org.id}] ${org.name} (${org.type ?? "untyped"} · ${loc})`);
  console.log(`  URL: ${org.website}`);
}

db.close();
