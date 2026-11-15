import mysql, {
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { env } from "../config/env";

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  charset: "utf8mb4",
  connectionLimit: 10,
  waitForConnections: true,
  // DATE / TIME / DATETIME come back as plain strings, not JS Date objects.
  dateStrings: true,
  decimalNumbers: true,
});

type Queryable = Pick<PoolConnection, "query">;

export async function query<T extends RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<T[]> {
  const [rows] = await conn.query<T[]>(sql, params);
  return rows;
}

export async function exec(
  sql: string,
  params: unknown[] = [],
  conn: Queryable = pool,
): Promise<ResultSetHeader> {
  const [result] = await conn.query<ResultSetHeader>(sql, params);
  return result;
}

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export function isDuplicateEntry(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null && (err as { code?: string }).code === "ER_DUP_ENTRY"
  );
}
