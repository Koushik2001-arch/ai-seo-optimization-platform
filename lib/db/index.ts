import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const globalForDb = globalThis as typeof globalThis & { postgresPool?: Pool }

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl && process.env.NODE_ENV !== 'production') {
  console.warn(
    '[Database Warning] DATABASE_URL is not defined in your environment (.env.local). Database operations will require a valid PostgreSQL connection string.'
  )
}

export const pool =
  globalForDb.postgresPool ??
  new Pool(
    databaseUrl
      ? { connectionString: databaseUrl }
      : {
          host: process.env.PGHOST || 'localhost',
          port: Number(process.env.PGPORT) || 5432,
          user: process.env.PGUSER || 'postgres',
          password: process.env.PGPASSWORD || '',
          database: process.env.PGDATABASE || 'postgres',
        }
  )

if (process.env.NODE_ENV !== 'production') globalForDb.postgresPool = pool

export const db = drizzle(pool, { schema })
