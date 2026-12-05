import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
  __erc20padSql?: ReturnType<typeof neon>;
};

const sql = globalForDb.__erc20padSql ?? neon(databaseUrl);

if (process.env.NODE_ENV !== "production") {
  globalForDb.__erc20padSql = sql;
}

export const db = drizzle(sql);
