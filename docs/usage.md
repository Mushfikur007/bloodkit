# Usage

Some bugs show up only on a real database. That database is too big to read and too private to share, so the bug report stalls at "can't reproduce". bugcut makes a short SQL file from it that shows the same bug in plain `sqlite3`.

- [A migration](#a-migration)
- [A command of your own](#a-command-of-your-own)
- [The report and the case](#the-report-and-the-case)
- [Options](#options) and [exit codes](#exit-codes)
- [The six steps](#the-six-steps)
- [Downloaded with a browser on a Mac](#downloaded-with-a-browser-on-a-mac)

## A migration

```sh
bugcut shop.db --migration rebuild_users.sql
```

bugcut runs the migration on a copy and sees by itself when it fails, loses rows or breaks foreign keys.

The whole file runs in one transaction with foreign keys on. bugcut follows the markers of goose, dbmate, sqlx and Atlas for "no transaction". Prisma runs its files without a transaction and has no marker for it, so pass `--no-transaction`. The RFC lists [the markers](rfc/0001-bugcut.md#how-the-migration-runs) and [what counts as damage](rfc/0001-bugcut.md#damage).

## A command of your own

For every other bug, give bugcut a command that prints a text when the bug shows. The command gets the path of each smaller copy in `BUGCUT_DB`. The README has [an example in Python](../README.md#quick-start).

```sh
bugcut shop.db --check "python3 repro.py" --match "two users share an e-mail address"
```

- **Make the text exact.** A smaller copy can print the same text for another reason. The more exact your text, the smaller that risk.
- **The command isn't in a sandbox.** It runs with your rights. If it opens the original instead of `BUGCUT_DB`, it can change the original.
- **A bug that shows only after a migration** needs `--migration` and `--check` together.
- **Migrations in your app's code:** let the command run the app's own migrator on `BUGCUT_DB`. The RFC has [the rules for such a script](rfc/0001-bugcut.md#when-the-migration-isnt-a-sql-file).

## The report and the case

The example is a migration that rebuilds the `users` table. It reports no error, SQLite's `integrity_check` says `ok`, and every order is gone. The database comes from [`tests/fixtures/shop.sql`](../tests/fixtures/shop.sql) and the migration is [`tests/fixtures/rebuild_users.sql`](../tests/fixtures/rebuild_users.sql).

bugcut prints this report. It is for you: it describes your real database.

```
Problem:           the migration deletes rows from orders (5,000 before, 0 after)
                   If that is intended, describe the bug with --check instead
Where:             statement 4, DROP TABLE users
Also:              order_items (10,000 before, 0 after)
Gone:              none
New:               column products.sku
Changed values:    none
Mode:              one transaction (the default), foreign keys on
                   PRAGMA foreign_keys=OFF in the file has no effect there
SQLite:            3.55.0, legacy_alter_table off, unknown double-quoted names are errors
Cut:               12 tables to 2, 32,500 rows to 2, 7 statements to 4 (50 tries, 0.7 s)
Real values left:  none
Same shape:        none
Values in SQL:     none
Wrote case.sql. Run it with: sqlite3 new.db < case.sql
```

`case.sql` is for everybody else:

```sql
-- Made with bugcut 0.1.0 and SQLite 3.55.0.
-- The migration deletes rows from orders.
-- Columns that still hold real values: none
-- Columns whose made-up values keep the real shape: none
PRAGMA foreign_keys=OFF;
CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT, created_at TEXT);
INSERT INTO "users"("id", "name", "email", "created_at") VALUES (1, 'a', 'a', 'a');
CREATE TABLE orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
INSERT INTO "orders"("id", "user_id") VALUES (1, 1);
-- the migration
PRAGMA legacy_alter_table=OFF;
PRAGMA foreign_keys=ON;
BEGIN;
CREATE TABLE __new_users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, created_at TEXT);
INSERT INTO __new_users(id,name,email,created_at) SELECT id,name,email,created_at FROM users;
DROP TABLE users;
ALTER TABLE __new_users RENAME TO users;
COMMIT;
-- what it shows
SELECT count(*) || ' of 1 orders left' FROM "orders";
```

Run it with `sqlite3 new.db < case.sql`, and SQLite prints `0 of 1 orders left`. At this size you can see the cause: `DROP TABLE users` deletes the orders too, through `ON DELETE CASCADE`.

Before you share a case, read it, and look at three lines of the report:

| Line | What it lists |
|---|---|
| `Real values left` | Columns where a real value stays, because the bug depends on it |
| `Same shape` | Columns whose made-up values keep the shape of the real ones, such as `'01111'` for `'01234'` |
| `Values in SQL` | Text, numbers and blobs inside your SQL, such as defaults and checks. They stay, and so do table and column names |

## Options

| Option | Default | Meaning |
|---|---|---|
| `--migration FILE` | | The migration to run on a copy |
| `--check COMMAND` | | A command that shows the bug |
| `--match TEXT` | | The text that the command prints when the bug shows. `--check` needs it |
| `-o FILE`, `--out FILE` | `case.sql` | Where the case goes. bugcut replaces a file only if bugcut wrote it |
| `--timeout SECONDS` | 60, or twice the first full run of the migration if that took longer | The limit for each run of the command and each try of the migration |
| `--foreign-keys on`, `off` | `on` | Run the migration with foreign keys on or off |
| `--no-transaction` | | Run the statements as they are, without a transaction around them |

`bugcut --help` prints them too.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | No problem found |
| 1 | A case was written |
| 2 | Bad input, or bugcut can't run |
| 3 | No clear answer |

## The six steps

1. **Copy.** bugcut opens the original read-only and works on a private copy.
2. **Look.** It runs the migration or your command to see the problem first.
3. **Sample.** It tries a few rows from each table first, because that is often enough.
4. **Cut.** It removes half, then a quarter, down to single tables, rows, columns and statements. A cut stays only if the same bug still shows.
5. **Swap.** It replaces real values with made-up ones. A value the bug depends on stays.
6. **Confirm.** It rebuilds the database from the SQL file and looks for the bug again.

This is called test case reduction. [C-Reduce](https://github.com/csmith-project/creduce) does it for C programs, and [DBReduce](https://github.com/0then0/dbreduce) does it for rows and tables in Postgres. bugcut does it for SQLite. It also cuts columns and migration statements, and replaces real values.

## Downloaded with a browser on a Mac

Apple hasn't checked bugcut, so macOS blocks it when it comes from a browser. Check the checksum [as in the README](../README.md#install) and unpack the archive. Then take the browser's mark off this one file:

```sh
xattr -d com.apple.quarantine bugcut-macos-arm64/bugcut
```

Leave Gatekeeper on.
