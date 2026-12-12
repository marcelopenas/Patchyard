import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

interface D1Meta {
  changes: number
  last_row_id: number
  duration: number
}

interface D1Result<T> {
  results: T[]
  success: true
  meta: D1Meta
}

class Statement {
  private values: unknown[] = []

  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string
  ) {}

  bind(...values: unknown[]): Statement {
    this.values = values
    return this
  }

  all<T>(): D1Result<T> {
    const results = this.db.prepare(this.sql).all(...(this.values as never[])) as T[]
    return { results, success: true, meta: { changes: 0, last_row_id: 0, duration: 0 } }
  }

  first<T>(column?: string): T | null {
    const row = this.db.prepare(this.sql).get(...(this.values as never[])) as
      | Record<string, unknown>
      | undefined
    if (!row) return null
    return (column ? row[column] : row) as T
  }

  run<T>(): D1Result<T> {
    const result = this.db.prepare(this.sql).run(...(this.values as never[]))
    return {
      results: [] as T[],
      success: true,
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
        duration: 0,
      },
    }
  }
}

class Database {
  private readonly sqlite = new DatabaseSync(':memory:')

  constructor() {
    const migrationsDir = new URL('../../../migrations/', import.meta.url).pathname
    for (const file of readdirSync(migrationsDir).sort()) {
      if (file.endsWith('.sql')) {
        this.sqlite.exec(readFileSync(join(migrationsDir, file), 'utf8'))
      }
    }
  }

  prepare(sql: string): Statement {
    return new Statement(this.sqlite, sql)
  }

  async batch<T>(statements: Statement[]): Promise<Array<D1Result<T>>> {
    return statements.map((statement) =>
      /^\s*(select|pragma|with)\b/i.test(statement.sql) ? statement.all<T>() : statement.run<T>()
    )
  }

  exec(sql: string): number {
    this.sqlite.exec(sql)
    return 0
  }
}

export function createTestDb(): D1Database {
  return new Database() as unknown as D1Database
}

export { Database }
