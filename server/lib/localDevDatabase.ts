/**
 * The local development database (docs/runbooks/local-dev-database.md).
 *
 * Development conveniences (one-click admin sign-in, listening beyond loopback)
 * exist only while the server runs in development on this database, which holds
 * fictional data. The role and database name are checked too, so an SSH tunnel to
 * a real database on 127.0.0.1 does not qualify.
 */
const LOCAL_HOSTS = new Set(["dev-postgres", "127.0.0.1", "localhost", "[::1]"]);
const LOCAL_NAME = "skaleclub_dev";

export function isLocalDevDatabase(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      /^postgres(ql)?:$/.test(parsed.protocol) &&
      LOCAL_HOSTS.has(parsed.hostname) &&
      parsed.username === LOCAL_NAME &&
      parsed.pathname === `/${LOCAL_NAME}` &&
      // pg lets ?host=, ?user= and ?dbname= override the parts checked above.
      parsed.search === ""
    );
  } catch {
    return false;
  }
}

export function localDevStackEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "development" && isLocalDevDatabase(env.DATABASE_URL || env.POSTGRES_URL);
}
