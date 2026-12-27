// Copy board data from the old Postgres database (Render) to Supabase Postgres.
//
// Usage:
//   SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://..." \
//     node scripts/migrate-to-supabase.mjs
//
// Both URLs must be reachable from this computer. Supabase: use the
// "Session pooler" connection string (port 5432, user postgres.<project-ref>)
// and add ?sslmode=require. Run this BEFORE you change DATABASE_URL on Render,
// or copy the old Render Postgres connection string first.
import pg from 'pg'

const SOURCE = process.env.SOURCE_DATABASE_URL || ''
const TARGET = process.env.TARGET_DATABASE_URL || ''

if (!SOURCE || !TARGET) {
  console.error('Missing env. Usage: SOURCE_DATABASE_URL="..." TARGET_DATABASE_URL="..." node scripts/migrate-to-supabase.mjs')
  process.exit(1)
}

const sslFor = (url) => (/localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false })

const source = new pg.Client({ connectionString: SOURCE, ssl: sslFor(SOURCE) })
const target = new pg.Pool({ connectionString: TARGET, ssl: sslFor(TARGET), max: 2 })

async function ensureTargetTables() {
  await target.query(
    `create table if not exists boards (
       id text primary key,
       data jsonb not null,
       updated_at timestamptz not null default now()
     )`,
  )
  await target.query(
    `create table if not exists blobs (
       id text primary key,
       board text not null,
       name text not null,
       type text not null,
       data bytea not null,
       created_at timestamptz not null default now()
     )`,
  )
  await target.query(
    `create table if not exists user_accounts (
       google_uid text primary key,
       user_id text not null,
       email text,
       name text,
       picture text,
       linked_at bigint not null
     )`,
  )
  await target.query(
    `create table if not exists push_subs (
       endpoint text primary key,
       board text not null,
       user_id text,
       name text,
       sub jsonb not null,
       updated_at timestamptz not null default now()
     )`,
  )
  await target.query(
    `create table if not exists push_config (
       id text primary key,
       data jsonb not null
     )`,
  )
}

async function main() {
  await source.connect()
  await ensureTargetTables()

  // boards: every board record (tasks, posts, members, chat, profiles…)
  try {
    const r = await source.query('select id, data, updated_at from boards')
    for (const row of r.rows) {
      await target.query(
        `insert into boards (id, data, updated_at) values ($1, $2::jsonb, $3)
         on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at`,
        [row.id, JSON.stringify(row.data), row.updated_at || new Date()],
      )
    }
    console.log(`boards: copied ${r.rows.length}`)
  } catch (err) {
    console.log('boards: skipped (' + err.message + ')')
  }

  // blobs: uploaded images and files
  try {
    const r = await source.query('select id, board, name, type, data, created_at from blobs')
    for (const row of r.rows) {
      await target.query(
        `insert into blobs (id, board, name, type, data, created_at) values ($1, $2, $3, $4, $5, $6)
         on conflict (id) do update set board = excluded.board, name = excluded.name,
           type = excluded.type, data = excluded.data`,
        [row.id, row.board, row.name, row.type, row.data, row.created_at || new Date()],
      )
    }
    console.log(`blobs: copied ${r.rows.length}`)
  } catch (err) {
    console.log('blobs: skipped (' + err.message + ')')
  }

  // user_accounts: Google login links (keeps every user id on the new database)
  try {
    const r = await source.query('select google_uid, user_id, email, name, picture, linked_at from user_accounts')
    for (const row of r.rows) {
      await target.query(
        `insert into user_accounts (google_uid, user_id, email, name, picture, linked_at)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (google_uid) do update set user_id = excluded.user_id, email = excluded.email,
           name = excluded.name, picture = excluded.picture, linked_at = excluded.linked_at`,
        [row.google_uid, row.user_id, row.email, row.name, row.picture, row.linked_at],
      )
    }
    console.log(`user_accounts: copied ${r.rows.length}`)
  } catch (err) {
    console.log('user_accounts: skipped (' + err.message + ')')
  }

  // push_subs + push_config: phone notification subscriptions and keys
  try {
    const r = await source.query('select endpoint, board, user_id, name, sub, updated_at from push_subs')
    for (const row of r.rows) {
      await target.query(
        `insert into push_subs (endpoint, board, user_id, name, sub, updated_at)
         values ($1, $2, $3, $4, $5::jsonb, $6)
         on conflict (endpoint) do update set board = excluded.board, user_id = excluded.user_id,
           name = excluded.name, sub = excluded.sub, updated_at = excluded.updated_at`,
        [row.endpoint, row.board, row.user_id, row.name, JSON.stringify(row.sub), row.updated_at || new Date()],
      )
    }
    console.log(`push_subs: copied ${r.rows.length}`)
  } catch (err) {
    console.log('push_subs: skipped (' + err.message + ')')
  }

  try {
    const r = await source.query('select id, data from push_config')
    for (const row of r.rows) {
      await target.query(
        `insert into push_config (id, data) values ($1, $2::jsonb)
         on conflict (id) do update set data = excluded.data`,
        [row.id, JSON.stringify(row.data)],
      )
    }
    console.log(`push_config: copied ${r.rows.length}`)
  } catch (err) {
    console.log('push_config: skipped (' + err.message + ')')
  }

  console.log('done: data copied to the target database. Now put the target URL in Render as DATABASE_URL.')
}

main()
  .catch((err) => {
    console.error('migration failed:', err.message)
    process.exitCode = 1
  })
  .finally(async () => {
    try {
      await source.end()
    } catch {
      /* ignore */
    }
    await target.end()
  })
