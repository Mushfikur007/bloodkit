<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/banner.png">
    <img src="assets/banner.gif" alt="bugcut. Cut your database down to the bug. 12 tables and 32,500 rows in, 2 tables and 2 rows out." width="100%">
  </picture>
</p>

<p align="center">
  <b>Turn a bug in a big, private database into a small SQL file that anyone can run.</b>
</p>

<p align="center">
  <a href="https://github.com/Mushfikur007/bugcut/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Mushfikur007/bugcut/test.yml?branch=main&label=tests&style=flat-square&labelColor=14161A" alt="Tests on main"></a>
  <a href="https://github.com/Mushfikur007/bugcut/releases/latest"><img src="https://img.shields.io/github/v/release/Mushfikur007/bugcut?label=release&style=flat-square&labelColor=14161A&color=DB2B45" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/SQLite-3.55.0-59616F?style=flat-square&labelColor=14161A&logo=sqlite&logoColor=white" alt="SQLite 3.55.0">
  <img src="https://img.shields.io/badge/macOS%20%7C%20Linux-59616F?style=flat-square" alt="Runs on macOS and Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-59616F?style=flat-square&labelColor=14161A" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="https://bugcut.vercel.app/">Website</a> &nbsp;·&nbsp;
  <a href="#install">Install</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#your-data">Your data</a> &nbsp;·&nbsp;
  <a href="#limits">Limits</a> &nbsp;·&nbsp;
  <a href="docs/usage.md">Docs</a>
</p>

---

Some bugs show up only on a real database. That database is too big to read and too private to share, so the bug report stalls at "can't reproduce".

**bugcut** takes the database and the problem, cuts away everything that doesn't matter, and swaps real values for made-up ones. You get a short SQL file that shows the same bug in plain `sqlite3`.

<p align="center">
  <img src="assets/demo.svg" alt="A terminal. bugcut shop.db --migration rebuild_users.sql reports that the migration deletes rows from orders, 5,000 before and 0 after, at statement 4, DROP TABLE users. It cuts 12 tables to 2, 32,500 rows to 2 and 7 statements to 4, and writes case.sql. sqlite3 new.db < case.sql then prints: 0 of 1 orders left." width="100%">
</p>

<p align="center">
  <sub>This migration reports no error and <code>integrity_check</code> says <code>ok</code>, but every order is gone.</sub>
</p>

## What you get

This is the case from the run above. You can read it in a minute and paste it into an issue.

```sql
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

Now the cause is easy to see: `DROP TABLE users` also deletes the orders, through `ON DELETE CASCADE`. Only the four comment lines at the top of the file are left out here. [The full report and case](docs/usage.md#the-report-and-the-case).

## Why bugcut

| What it does | What that means for you |
|---|---|
| **Finds the damage itself** | A migration that fails, loses rows or breaks foreign keys needs no script from you. |
| **Takes any bug you can detect** | Give it a command that prints a text when the bug shows. |
| **Cuts everything** | Tables, rows, columns and migration statements. |
| **Swaps real values** | A real value stays only if the bug needs it, and the report names its column. |
| **Leaves the original alone** | bugcut opens your database read-only and works on a copy. |
| **Checks its own result** | It rebuilds the database from the SQL file and looks for the bug again. |
| **Is one program** | No dependencies, no account and no telemetry. |

## Install

**macOS 15 or newer**, Apple silicon

```sh
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/bugcut-macos-arm64.tar.gz &&
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/SHA256SUMS &&
grep macos-arm64 SHA256SUMS | shasum -a 256 -c &&
tar xzf bugcut-macos-arm64.tar.gz &&
./bugcut-macos-arm64/bugcut --version
```

<details>
<summary><b>Linux on x86_64</b></summary>

```sh
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/bugcut-linux-x86_64.tar.gz &&
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/SHA256SUMS &&
grep linux-x86_64 SHA256SUMS | sha256sum -c &&
tar xzf bugcut-linux-x86_64.tar.gz &&
./bugcut-linux-x86_64/bugcut --version
```

</details>

<details>
<summary><b>Linux on arm64</b></summary>

```sh
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/bugcut-linux-arm64.tar.gz &&
curl -fLO https://github.com/Mushfikur007/bugcut/releases/latest/download/SHA256SUMS &&
grep linux-arm64 SHA256SUMS | sha256sum -c &&
tar xzf bugcut-linux-arm64.tar.gz &&
./bugcut-linux-arm64/bugcut --version
```

</details>

The commands stop if the checksum is wrong. Then move `bugcut` to a folder on your `PATH`.

> [!IMPORTANT]
> **On a Mac, use `curl` and not the browser.** Apple hasn't checked bugcut, so macOS blocks it when it comes from a browser. [What to do if you used one](docs/usage.md#downloaded-with-a-browser-on-a-mac).

## Quick start

### A migration that goes wrong

This is the run in the picture:

```sh
curl -fLO https://raw.githubusercontent.com/Mushfikur007/bugcut/v0.1.0/tests/fixtures/shop.sql
curl -fLO https://raw.githubusercontent.com/Mushfikur007/bugcut/v0.1.0/tests/fixtures/rebuild_users.sql
sqlite3 shop.db < shop.sql
bugcut shop.db --migration rebuild_users.sql
sqlite3 new.db < case.sql
```

### Any other bug

Write a command that prints a text when the bug shows. It gets the path of each smaller copy in `BUGCUT_DB`. Save this as `repro.py`:

```python
import os, sqlite3
db = sqlite3.connect(os.environ["BUGCUT_DB"])
if db.execute("SELECT 1 FROM users GROUP BY email HAVING count(*) > 1").fetchone():
    print("two users share an e-mail address")
```

```sh
bugcut shop.db --check "python3 repro.py" --match "two users share an e-mail address"
```

That leaves 1 table and 2 rows. [Usage](docs/usage.md) has all options, the exit codes and migrations that live in your app's code.

## How it works

<p align="center">
  <img src="assets/steps.svg" alt="Six steps. Copy: opens the original read-only. Look: finds the problem on the copy. Sample: tries a few rows per table first. Cut: halves it until only the bug is left. Swap: puts in made-up values. Confirm: rebuilds from the file and looks again." width="100%">
</p>

A cut stays only if the **same** bug still shows. This is called test case reduction. [C-Reduce](https://github.com/csmith-project/creduce) does it for C programs, and bugcut does it for SQLite. [The six steps in detail](docs/usage.md#the-six-steps).

## Your data

- bugcut only reads the original database. It refuses a migration that opens another file.
- bugcut asks for no network access. Your own command runs with your rights, like any other command.
- bugcut tries to replace every row value, so nothing depends on guessing which columns are private.
- If the bug needs a real value, that value stays and the report names its column. bugcut never calls a case anonymous.
- Table names, column names and text inside your SQL stay. The report lists that text.
- The report describes your real database. It is for you, and the case is for everybody else.

> [!WARNING]
> **Read a case before you share it.**

## Limits

- It doesn't run on Windows or on Macs with an Intel processor.
- The migration runs in SQLite 3.55.0, not in the version inside your app.
- A bug that shows only sometimes ends without an answer.
- bugcut counts rows. A `DELETE` that you meant looks like damage, and a wrong value doesn't. `--check` can describe the bug in both cases.

Read [all limits](docs/limits.md) before you rely on a result.

## Documentation

| Page | What is in it |
|---|---|
| [Usage](docs/usage.md) | Options, exit codes, the report and the case |
| [Limits](docs/limits.md) | What bugcut can't do, and what it can miss |
| [RFC 0001](docs/rfc/0001-bugcut.md) | The exact rules that the code follows |
| [Contributing](CONTRIBUTING.md) | Build, tests and the [roadmap](CONTRIBUTING.md#roadmap) |
| [Security](SECURITY.md) | How to report a security problem |

Found a bug? [Report it](https://github.com/Mushfikur007/bugcut/issues/new?template=bug.yml), without your database.

## License

[MIT](LICENSE) © 2026 Mushfikur Rahman. The programs also contain parts of Blood, Unicode, SQLite and musl, see the [third-party notices](THIRD-PARTY-NOTICES.txt).

bugcut is written in [Blood](https://github.com/anomalyco/blood). It is an independent project and isn't affiliated with the Blood language project.
