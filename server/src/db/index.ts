export type Value = string | number | null | Uint8Array;
export type Query = [sql: string, ...values: Value[]];

export interface Database {
  all<T>(sql: string, ...values: Value[]): Promise<T[]>;
  run(sql: string, ...values: Value[]): Promise<number>;
  batch(queries: Query[]): Promise<number[]>;
}

export async function first<T>(db: Database, sql: string, ...values: Value[]) {
  return (await db.all<T>(sql, ...values))[0];
}

interface D1Result<T> { results: T[]; meta: { changes: number } }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}
export interface D1Binding {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result<unknown>[]>;
}

export function d1(binding: D1Binding): Database {
  const statement = (sql: string, values: Value[]) => binding.prepare(sql).bind(...values.map(value =>
    value instanceof Uint8Array ? Uint8Array.from(value).buffer : value));
  return {
    async all<T>(sql: string, ...values: Value[]) { return (await statement(sql, values).all<T>()).results; },
    async run(sql, ...values) { return (await statement(sql, values).run()).meta.changes; },
    async batch(queries) {
      return (await binding.batch(queries.map(([sql, ...values]) => statement(sql, values))))
        .map(result => result.meta.changes);
    },
  };
}
