import knex, { type Knex } from 'knex'

/**
 * Minimal Database-shaped facade over a knex instance. Just enough surface
 * for SuppressionService to work against SQLite in tests, without booting
 * a real AdonisJS application.
 */
export function makeFakeDatabase(k: Knex): any {
  const client = {
    get schema() {
      return k.schema
    },
    from: (t: string) => k.from(t),
    table: (t: string) => k.table(t),
  }
  return {
    connection: (_name?: string) => client,
  }
}

export function makeKnex(): Knex {
  return knex({
    client: 'better-sqlite3',
    connection: { filename: ':memory:' },
    useNullAsDefault: true,
  })
}
