import assert from "node:assert/strict";
import { test } from "node:test";
import { isLocalDevDatabase, localDevStackEnabled } from "../localDevDatabase.js";

const local = "postgresql://skaleclub_dev:pw@dev-postgres:5432/skaleclub_dev";

test("the local development database is recognised on the home lab and through a tunnel", () => {
  assert.equal(isLocalDevDatabase(local), true);
  assert.equal(isLocalDevDatabase(local.replace("dev-postgres:5432", "127.0.0.1:55432")), true);
});

test("any other database is refused", () => {
  for (const url of [
    undefined,
    "",
    "not a url",
    "postgresql://postgres.ref:pw@aws-1-us-east-2.pooler.supabase.com:6543/postgres",
    "postgresql://postgres:pw@127.0.0.1:5432/postgres",
    "postgresql://skaleclub:pw@127.0.0.1:5432/skaleclub",
    "postgresql://skaleclub_dev:pw@db.example.com:5432/skaleclub_dev",
    `${local}?host=db.example.com`,
  ]) {
    assert.equal(isLocalDevDatabase(url), false, String(url));
  }
});

test("the development sign-in is off unless the server runs in development on that database", () => {
  assert.equal(localDevStackEnabled({ NODE_ENV: "development", DATABASE_URL: local }), true);
  assert.equal(localDevStackEnabled({ NODE_ENV: "production", DATABASE_URL: local }), false);
  assert.equal(localDevStackEnabled({ DATABASE_URL: local }), false);
  assert.equal(localDevStackEnabled({ NODE_ENV: "development", POSTGRES_URL: "postgresql://postgres:pw@127.0.0.1/postgres" }), false);
  // server/db.ts prefers DATABASE_URL, so it decides here too.
  assert.equal(localDevStackEnabled({ NODE_ENV: "development", DATABASE_URL: "postgresql://a:b@db.example.com/x", POSTGRES_URL: local }), false);
});
