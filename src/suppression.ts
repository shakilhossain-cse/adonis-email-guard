import type { Database } from '@adonisjs/lucid/database'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'

import type { SuppressionReason, SuppressionRow, SuppressionSource } from './types.js'

export type SuppressionServiceOptions = {
  tableName: string
  connection?: string
}

export class SuppressionService {
  private readonly tableName: string
  private readonly connection?: string

  constructor(
    private readonly db: Database,
    opts: SuppressionServiceOptions
  ) {
    this.tableName = opts.tableName
    this.connection = opts.connection
  }

  private client(): QueryClientContract {
    return this.connection ? this.db.connection(this.connection) : this.db.connection()
  }

  private normalize(email: string): string {
    return email.trim().toLowerCase()
  }

  public async ensureTable(): Promise<void> {
    const client = this.client()
    const exists = await client.schema.hasTable(this.tableName)
    if (exists) return

    await client.schema.createTable(this.tableName, (table) => {
      table.bigIncrements('id').primary()
      table.string('email', 320).notNullable().unique()
      table.string('reason', 64).nullable()
      table.string('source', 64).nullable()
      table.json('metadata').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.index(['reason'])
      table.index(['source'])
    })
  }

  public async isSuppressed(email: string): Promise<boolean> {
    const row = await this.client()
      .from(this.tableName)
      .where('email', this.normalize(email))
      .select('id')
      .first()
    return !!row
  }

  public async find(email: string): Promise<SuppressionRow | null> {
    const row = await this.client()
      .from(this.tableName)
      .where('email', this.normalize(email))
      .first()
    return row ? this.hydrate(row) : null
  }

  public async suppress(
    email: string,
    reason: SuppressionReason | null = 'manual',
    source: SuppressionSource | null = 'manual',
    metadata: Record<string, unknown> | null = null
  ): Promise<SuppressionRow> {
    const normalized = this.normalize(email)
    const now = new Date()
    const client = this.client()

    const existing = await client.from(this.tableName).where('email', normalized).first()
    const meta = metadata !== null ? JSON.stringify(metadata) : null

    if (existing) {
      await client
        .from(this.tableName)
        .where('email', normalized)
        .update({ reason, source, metadata: meta, updated_at: now })
    } else {
      await client.table(this.tableName).insert({
        email: normalized,
        reason,
        source,
        metadata: meta,
        created_at: now,
        updated_at: now,
      })
    }

    const row = await client.from(this.tableName).where('email', normalized).first()
    return this.hydrate(row)
  }

  public async unsuppress(email: string): Promise<boolean> {
    const count = await this.client()
      .from(this.tableName)
      .where('email', this.normalize(email))
      .delete()
    return Number(count) > 0
  }

  private hydrate(row: any): SuppressionRow {
    let metadata: Record<string, unknown> | null = null
    if (row.metadata !== null && row.metadata !== undefined) {
      metadata =
        typeof row.metadata === 'string'
          ? safeParseJson(row.metadata)
          : (row.metadata as Record<string, unknown>)
    }
    return {
      id: Number(row.id),
      email: row.email,
      reason: row.reason ?? null,
      source: row.source ?? null,
      metadata,
      created_at: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
      updated_at: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at),
    }
  }
}

function safeParseJson(value: string): Record<string, unknown> | null {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}
