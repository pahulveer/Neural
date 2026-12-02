import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  libsqlClient?: Client;
};

const databaseUrl = process.env.DATABASE_URL?.trim() || "file:local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;

const client =
  globalForDb.libsqlClient ??
  createClient({
    url: databaseUrl,
    ...(authToken ? { authToken } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.libsqlClient = client;
}

export const db = drizzle(client, { schema });
export type DbClient = typeof db;
