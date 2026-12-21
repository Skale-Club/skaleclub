/**
 * Builds the local development database (docs/runbooks/local-dev-database.md):
 * tables, migration ledger and fictional sample data. Safe to repeat: tables are
 * created only on an empty database and samples only where there are none.
 *
 *   npm run dev:db-setup              create or update
 *   npm run dev:db-setup -- --reset   empty the database first
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { isLocalDevDatabase } from "../../server/lib/localDevDatabase.js";
import { DEV_ADMIN_EMAIL } from "../../server/auth/devLogin.js";
import { pool } from "../../server/db.js";

// baseline.sql is the structure of the public schema right after this migration.
// The migrations before it cannot rebuild a database: the first tables predate them.
const BASELINE_VERSION = "20261207190000";
const MIGRATIONS = "supabase/migrations";
// Migrations up to the baseline that also carry public catalog content.
const CONTENT_MIGRATIONS = [
  "20261111180000_downloadable_apps.sql",
  "20261111192000_app_landing_pages.sql",
  "20261111210000_xpeed_platform.sql",
];

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!isLocalDevDatabase(url)) {
  console.error("dev:db-setup refused: DATABASE_URL is not the local development database (skaleclub_dev).");
  process.exit(1);
}

function run(label: string, args: string[]) {
  console.log(`\n> ${label}`);
  const result = spawnSync(process.execPath, args, {
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: url, POSTGRES_URL: url, MIGRATION_DATABASE_URL: url },
  });
  console.log(result.stdout.trim().split("\n").slice(-4).join("\n"));
  if (result.status !== 0) throw new Error(`${label} failed`);
}
const seed = (file: string, ...args: string[]) => run(file, ["--import", "tsx", `scripts/${file}`, ...args]);

async function main() {
  // Its own connection: baseline.sql changes session settings such as search_path.
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  let fresh = false;
  try {
    if (process.argv.includes("--reset")) {
      await client.query("DROP SCHEMA IF EXISTS supabase_migrations CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log("database emptied");
    }
    fresh = !(await client.query("SELECT to_regclass('public.company_settings') IS NOT NULL AS present")).rows[0].present;
    if (fresh) {
      const versions = readdirSync(MIGRATIONS)
        .filter((file) => file.endsWith(".sql"))
        .map((file) => ({ version: file.split("_")[0], name: file.replace(/^[^_]+_/, "").replace(/\.sql$/, "") }))
        .filter(({ version }) => version <= BASELINE_VERSION);
      await client.query("BEGIN");
      await client.query(readFileSync(path.join("scripts", "dev-db", "baseline.sql"), "utf8"));
      await client.query("SET search_path = public");
      await client.query(`CREATE SCHEMA IF NOT EXISTS supabase_migrations;
        CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text)`);
      for (const { version, name } of versions) {
        await client.query(
          "INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ($1, '{}', $2) ON CONFLICT DO NOTHING",
          [version, name],
        );
      }
      // The live schema keeps a mandatory tenant_id from the retired multi-tenant model.
      await client.query("INSERT INTO tenants (id, slug, name, status) VALUES (1, 'skaleclub', 'Skale Club', 'live')");
      for (const file of CONTENT_MIGRATIONS) await client.query(readFileSync(path.join(MIGRATIONS, file), "utf8"));
      await client.query("COMMIT");
      console.log(`tables created, ${versions.length} migrations registered`);
    }
  } finally {
    await client.end();
  }

  run("pending migrations", ["scripts/apply-migrations.mjs", "--apply"]);
  await pool.query(
    `INSERT INTO users (email, first_name, last_name, is_admin) VALUES ($1, 'Dev', 'Admin', true)
     ON CONFLICT (email) DO UPDATE SET is_admin = true`,
    [DEV_ADMIN_EMAIL],
  );

  if (fresh) seed("seed-tech-content.ts", "--apply");
  seed("seed.ts");
  const empty = async (table: string) => (await pool.query(`SELECT NOT EXISTS (SELECT 1 FROM ${table}) AS empty`)).rows[0].empty;
  if (await empty("pages")) {
    // Forms first: the keychain landing page needs its order form.
    for (const file of [
      "seed-nfc-order-form.ts", "seed-nfc-order-page.ts", "seed-nfc-order-translations.ts",
      "seed-nfc-plaque-order-form.ts", "seed-nfc-plaque-order-translations.ts",
      "seed-products-landing.ts", "seed-websites-landing.ts",
      "seed-barbershop-landing.ts", "seed-barbershop-translations.ts",
      "seed-nfc-keychains-landing.ts", "seed-nfc-keychains-translations.ts",
      "seed-skale-hub-group-landing.ts",
    ]) seed(file, "--apply");
  }
  if (await empty("blog_posts")) seed("seed-example-blog-posts.ts");
  if (await empty("estimates")) seed("seed-random-estimates.ts");
  if (await empty("presentations")) seed("seed-random-presentations.ts");

  const { rows } = await pool.query(`SELECT
    (SELECT count(*)::int FROM portfolio_services) AS services, (SELECT count(*)::int FROM faqs) AS faqs,
    (SELECT count(*)::int FROM downloadable_apps) AS apps, (SELECT count(*)::int FROM blog_posts) AS posts,
    (SELECT count(*)::int FROM estimates) AS estimates, (SELECT count(*)::int FROM presentations) AS presentations`);
  console.log("\nready", rows[0]);
}

main()
  .catch((error) => {
    console.error("dev:db-setup failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
