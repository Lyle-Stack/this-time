import {query, Transaction} from "trailbase-wasm/db";

type Value = Parameters<Transaction["execute"]>[1][number];

type Plain = null | number | string | Uint8Array;
const into = (v: Plain): Value => (typeof v === "number" ? BigInt(v) : v);
const out = (v: Value): Plain => {
  if (typeof v === "bigint" || typeof v === "boolean") return Number(v);

  // Bytes come from outside this program, so they are no Uint8Array to it until they are copied
  return v !== null && typeof v === "object" ? Uint8Array.from(v) : v;
};

/** SQL with its values as an array, inside one transaction */
export interface Db {
  rows: <T extends Plain[]>(sql: string, ...values: Plain[]) => T[];
  row: <T extends Plain[]>(sql: string, ...values: Plain[]) => T | undefined;
  /** How many rows it changed */
  run: (sql: string, ...values: Plain[]) => number;
}

/** Only reads. Unlike the one below it waits for nobody, and nobody waits for it. */
export const look = async <T extends Plain[]>(sql: string, ...values: Plain[]) => (await query(sql, values.map(into))).map((r) => r.map(out) as T);

/** Everything in here happens, or nothing. Other writers wait, so what was checked is still true when it is written. */
export function inOne<T>(work: (db: Db) => T): T {
  const t = new Transaction();
  const rows = <R extends Plain[]>(sql: string, ...values: Plain[]) => t.query(sql, values.map(into)).map((r) => r.map(out) as R);
  try {
    const result = work({rows, row: <R extends Plain[]>(sql: string, ...values: Plain[]) => rows<R>(sql, ...values)[0], run: (sql, ...values) => t.execute(sql, values.map(into))});
    t.commit();

    return result;
  } catch (e) {
    t.rollback();
    throw e;
  }
}
