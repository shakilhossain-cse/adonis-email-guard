import knex, {Knex} from 'knex';

/**
 * Minimal DatabaseContract-shaped facade over a knex instance.
 * Just enough surface for SuppressionService to work against SQLite in tests.
 */
export function makeFakeDatabase(k: Knex) {
  const client = {
    get schema() {
      return k.schema;
    },
    from: (t: string) => k.from(t),
    table: (t: string) => k.table(t),
  };
  return {
    connection: (_name?: string) => client,
  } as any;
}

export function makeKnex(): Knex {
  return knex({
    client: 'better-sqlite3',
    connection: {filename: ':memory:'},
    useNullAsDefault: true,
  });
}
