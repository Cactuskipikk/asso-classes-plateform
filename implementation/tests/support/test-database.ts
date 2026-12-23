const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** Tests wipe their database, so any other database must be refused. */
export function getTestDatabaseUrl(): string {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error("TEST_DATABASE_URL is required to run the tests.");
  }
  const url = new URL(value);
  if (!LOCAL_HOSTS.includes(url.hostname) || !url.pathname.endsWith("_test")) {
    throw new Error(
      "Tests refused: TEST_DATABASE_URL must be a local database whose name ends with _test."
    );
  }
  return value;
}
