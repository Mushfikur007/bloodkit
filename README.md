<p align="center">
  <img src="assets/banner.svg" alt="bugcut. Cut your database down to the bug." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-DB2B45?style=flat-square&labelColor=14161A" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/database-SQLite-59616F?style=flat-square&labelColor=14161A" alt="Database: SQLite">
  <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/written%20in-Blood-59616F?style=flat-square&labelColor=14161A" alt="Written in Blood"></a>
</p>

Some bugs show up only on a real database. That database is too big to read and too private to share, so the bug report stalls at "can't reproduce".

**bugcut** takes the database and the problem, cuts away everything that doesn't matter, and swaps real values for made-up ones. You get a short SQL file that shows the same bug in plain `sqlite3`.

## From 32,500 rows to 2

A migration rebuilds the `users` table. It reports no error, SQLite's `integrity_check` says `ok`, and every order is gone.

```sh
bugcut shop.db --migration 0042.sql
```

bugcut finds the damage by itself and prints this report. It is for you: it describes your real database.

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
Cut:               12 tables to 2, 32,500 rows to 2, 7 statements to 4 (50 tries, 1.1 s)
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

Run it, and SQLite prints `0 of 1 orders left`. At this size you can see the cause: `DROP TABLE users` deletes the orders too, through `ON DELETE CASCADE`.

You can repeat this. The database comes from `sqlite3 shop.db < tests/fixtures/shop.sql`, and the migration is `tests/fixtures/rebuild_users.sql`.

## Install

bugcut is one program without dependencies, for macOS 15 or newer on Apple silicon and for Linux on x86_64 and arm64.

**macOS**

```sh
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/bugcut-macos-arm64.tar.gz
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/SHA256SUMS
grep macos-arm64 SHA256SUMS | shasum -a 256 -c
tar xzf bugcut-macos-arm64.tar.gz
./bugcut-macos-arm64/bugcut --version
```

**Linux**, with `arm64` instead of `x86_64` where it applies

```sh
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/bugcut-linux-x86_64.tar.gz
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/SHA256SUMS
grep linux-x86_64 SHA256SUMS | sha256sum -c
tar xzf bugcut-linux-x86_64.tar.gz
./bugcut-linux-x86_64/bugcut --version
```

The third line has to end in `OK`. Then move `bugcut` to a folder on your `PATH`.

> [!IMPORTANT]
> **On a Mac, use `curl` and not the browser.** Apple hasn't checked bugcut, so macOS blocks it when it comes from a browser. If you have downloaded it that way, check the checksum as above, unpack the archive and take the browser's mark off this one file: `xattr -d com.apple.quarantine bugcut-macos-arm64/bugcut`. Leave Gatekeeper on.

## Use

**A migration that fails, loses rows or breaks foreign keys.** bugcut sees that by itself:

```sh
bugcut shop.db --migration 0042.sql
```

**Any bug that a command of yours can detect.** The command gets the path of each smaller copy in `BUGCUT_DB` and prints a text when the bug shows:

```python
# repro.py
import os, sqlite3
db = sqlite3.connect(os.environ["BUGCUT_DB"])
if db.execute("SELECT 1 FROM users GROUP BY email HAVING count(*) > 1").fetchone():
    print("two users share an e-mail address")
```

```sh
bugcut shop.db --check "python3 repro.py" --match "two users share an e-mail address"
```

That leaves 1 table and 2 rows of the same database. If your app keeps its migrations in code, let the command run the app's own migrator on `BUGCUT_DB`. Use both options together for a bug that shows only after a migration.

`bugcut --help` lists the other options. The exit code is 0 when there is no problem, 1 when a case was written, 2 for bad input or when bugcut can't run, and 3 when there is no clear answer.

## How it works

1. **Copy.** bugcut opens the original read-only and works on a private copy.
2. **Look.** It runs the migration or your command to see the problem first.
3. **Sample.** It tries a few rows from each table first, because that is often enough.
4. **Cut.** It removes half, then a quarter, down to single tables, rows, columns and statements. A cut stays only if the same bug still shows.
5. **Swap.** It replaces real values with made-up ones. A value the bug depends on stays.
6. **Confirm.** It rebuilds the database from the SQL file and looks for the bug again.

This is called test case reduction. [C-Reduce](https://github.com/csmith-project/creduce) does it for C programs, and [DBReduce](https://github.com/0then0/dbreduce) does it for rows and tables in Postgres. bugcut does it for SQLite. It also cuts columns and migration statements, and replaces real values.

## Your data

- bugcut only reads the original database. It refuses a migration that opens another file.
- bugcut asks for no network access. Your own command runs with your rights, like any other command.
- bugcut tries to replace every row value, so nothing depends on guessing which columns are private.
- Table names, column names and text inside your SQL stay. bugcut lists that text so you can check it before you share the file.
- bugcut never calls a case anonymous. If the bug needs a real value, that value stays and the report names its column.

Read a case before you share it.

## Limits

- It doesn't run on Windows or on Macs with an Intel processor.
- The migration runs in SQLite 3.55.0, not in the version inside your app. A bug that needs that version needs `--check`.
- Functions, collations and modules that only your app brings are missing. If the schema needs one, bugcut can't cut that database: it exits with 2 and names what is missing.
- A bug that shows only sometimes ends without an answer.
- bugcut counts rows. A `DELETE` that you meant looks like damage, and a wrong value doesn't, though the report lists changed values. `--check` can describe the bug in both cases.
- With `--check`, a smaller copy can print the same text for another reason. The more exact your text, the smaller that risk.
- A case can't hold the rows of a virtual table such as FTS5.
- The case is small, but not always the smallest possible.

[RFC 0001](docs/rfc/0001-bugcut.md) has the full list and the exact rules.

## Report a bug

[Open an issue](https://github.com/Mushfikur007/bugcut/issues/new) with:

- what `bugcut --version` prints, and your system
- the command you ran, and everything it printed
- what you expected
- the case file, if there is one

Please don't attach your database. The report names your tables and columns and can quote values, so read it first.

## Roadmap

- **Now:** the command line, for SQLite.
- **Later, if people use it:** PostgreSQL, a desktop app that shows the cutting, and queries that fail or return the wrong rows.
- **Not planned:** a database browser, an SQL client, a migration runner, accounts or telemetry.

## License

[MIT](LICENSE) © 2026 Mushfikur Rahman. The programs also contain parts of Blood, Unicode, SQLite and musl, see the [third-party notices](THIRD-PARTY-NOTICES.txt).

bugcut is an independent project. It isn't affiliated with the Blood language project.
