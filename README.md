<p align="center">
  <img src="assets/banner.svg" alt="BloodKit. Cut your database down to the bug." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-DB2B45?style=flat-square&labelColor=14161A" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/status-in%20design-59616F?style=flat-square&labelColor=14161A" alt="Status: in design">
  <img src="https://img.shields.io/badge/first%20database-SQLite-59616F?style=flat-square&labelColor=14161A" alt="First database: SQLite">
  <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/written%20in-Blood-59616F?style=flat-square&labelColor=14161A" alt="Written in Blood"></a>
</p>

Some bugs show up only on a real database. That database is too big to read and too private to share, so the bug report stalls at "can't reproduce".

BloodKit takes the database and the problem, cuts away everything that doesn't matter, and swaps real values for made-up ones. You get a short SQL file that shows the same bug in plain `sqlite3`.

> [!NOTE]
> **BloodKit is in design. There is nothing to install yet.** A working prototype produced every result on this page. Watch the repository to hear about the first release.

## From 32,500 rows to 2

A migration rebuilds the `users` table. It reports no error, SQLite's `integrity_check` says `ok`, and every order is gone.

The prototype cut that test database down to this. One long line is wrapped to fit the page.

```sql
CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT, created_at TEXT);
INSERT INTO "users"("id", "name", "email", "created_at") VALUES (1, 'a', 'a', 'a');
CREATE TABLE orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL
  REFERENCES users(id) ON DELETE CASCADE);
INSERT INTO "orders"("id", "user_id") VALUES (1, 1);
-- the migration
PRAGMA foreign_keys=ON;
BEGIN;
CREATE TABLE __new_users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, created_at TEXT);
INSERT INTO __new_users(id,name,email,created_at) SELECT id,name,email,created_at FROM users;
DROP TABLE users;
ALTER TABLE __new_users RENAME TO users;
COMMIT;
SELECT count(*) || ' of 1 orders left' FROM "orders";
```

Run it, and SQLite prints `0 of 1 orders left`. At this size you can see the cause: `DROP TABLE users` deletes the orders too, through `ON DELETE CASCADE`.

|  | Before | After |
|---|---:|---:|
| Tables | 12 | 2 |
| Rows | 32,500 | 2 |
| Migration statements | 7 | 4 |
| Real values | all of them | none |

## How you will use it

This is the planned command line for v0.1. It may still change.

```sh
# A migration that fails, loses rows or breaks foreign keys
bloodkit shrink shop.db --migration 0042.sql

# Any bug your own script can detect
bloodkit shrink shop.db --check "python repro.py" --match "total is negative"
```

Your script gets the path of each smaller copy in `BLOODKIT_DB`. A JSON report and clear exit codes make it easy to run in CI.

## How it works

1. **Copy.** BloodKit opens the original read-only and works on a private copy.
2. **Look.** It runs the migration or your script to see the problem first.
3. **Sample.** It tries a few rows from each table first, because that is often enough.
4. **Cut.** It removes half, then a quarter, down to single tables, rows, columns and statements. A cut stays only if the same bug still shows.
5. **Swap.** It replaces real values with made-up ones. A value the bug depends on stays.
6. **Confirm.** It rebuilds the database from the SQL file and looks for the bug again.

This is called test case reduction. [C-Reduce](https://github.com/csmith-project/creduce) does it for C programs, and [DBReduce](https://github.com/0then0/dbreduce) does it for rows and tables in Postgres. BloodKit does it for SQLite. It also cuts columns and migration statements, and replaces real values.

## Prototype results

| Problem | Before | After | Tries |
|---|---|---|---:|
| A migration silently deletes every order | 12 tables, 32,500 rows, 7 statements | 2 tables, 2 rows, 4 statements | 83 |
| A unique index can't be created | 12 tables, 32,500 rows, 3 statements | 1 table, 2 rows, 1 statement | 86 |
| A script finds a negative invoice total | 4 tables, 8,900 rows | 3 tables, 3 rows | 108 |
| A migration drops leading zeros from zip codes | 2 tables, 6,000 rows, 6 statements | 1 table, 1 row, 4 statements | 41 |

A 62 MB database with 3.25 million rows took 6 to 15 seconds and 32 MB of memory.

All test databases are made up. Measured on 30 December 2026 on one Mac (arm64) with Blood 0.0.27 and SQLite 3.54.0.

## Your data

v0.1 follows these rules:

- BloodKit only reads the original database. It refuses a migration that opens another file.
- BloodKit asks for no network access. Your own script runs with your rights, like any other command.
- BloodKit tries to replace every row value, so nothing depends on guessing which columns are private.
- Table names, column names and text inside your SQL stay. BloodKit lists that text so you can check it before you share the file.
- BloodKit never calls a case anonymous. If the bug needs a real value, that value stays and the report names its column.

## Roadmap

- **v0.1:** the command line, for SQLite.
- **Later:** PostgreSQL, a desktop app that shows the cutting, and queries that fail or return the wrong rows.
- **Not planned:** a database browser, an SQL client, a migration runner, accounts or telemetry.

## Get involved

The design is still open. If you have a bug that shows up on only one database, [open an issue](https://github.com/Mushfikur007/bloodkit/issues/new) and describe it. Please don't attach real data.

## License

[MIT](LICENSE) © 2026 Mushfikur Rahman

BloodKit is an independent project. It isn't affiliated with the Blood language project.
