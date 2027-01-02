<p align="center">
  <img src="assets/banner.svg" alt="bugcut. Cut your database down to the bug." width="100%">
</p>

<p align="center">
  <a href="https://github.com/Mushfikur007/bugcut/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/Mushfikur007/bugcut/test.yml?branch=main&label=tests&style=flat-square&labelColor=14161A" alt="Tests on main"></a>
  <a href="https://github.com/Mushfikur007/bugcut/releases/latest"><img src="https://img.shields.io/github/v/release/Mushfikur007/bugcut?label=release&style=flat-square&labelColor=14161A&color=59616F" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-DB2B45?style=flat-square&labelColor=14161A" alt="License: MIT"></a>
</p>

**bugcut cuts a SQLite database down to a short SQL file that still shows your bug, and swaps real values for made-up ones.**

<p align="center">
  <img src="assets/terminal.svg" alt="A terminal. The command bugcut shop.db --migration rebuild_users.sql reports that the migration deletes rows from orders, 5,000 before and 0 after, at statement 4, DROP TABLE users. It cuts 12 tables to 2, 32,500 rows to 2 and 7 statements to 4, and writes case.sql. Then sqlite3 new.db < case.sql prints: 0 of 1 orders left." width="100%">
</p>

The migration in this run reports no error, SQLite's `integrity_check` says `ok`, and every order is gone. See [the report as text and the case file](docs/usage.md#the-report-and-the-case).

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
> **On a Mac, use `curl` and not the browser.** Apple hasn't checked bugcut, so macOS blocks it when it comes from a browser. [What to do if you used one](docs/usage.md#downloaded-with-a-browser-on-a-mac).

## Quick start

**A migration that fails, loses rows or breaks foreign keys.** bugcut sees that by itself. This is the run in the picture:

```sh
curl -fLO https://raw.githubusercontent.com/Mushfikur007/bugcut/v0.1.0/tests/fixtures/shop.sql
curl -fLO https://raw.githubusercontent.com/Mushfikur007/bugcut/v0.1.0/tests/fixtures/rebuild_users.sql
sqlite3 shop.db < shop.sql
bugcut shop.db --migration rebuild_users.sql
sqlite3 new.db < case.sql
```

**Any bug that a command of yours can detect.** The command gets the path of each smaller copy in `BUGCUT_DB` and prints a text when the bug shows. Save this as `repro.py`:

```python
import os, sqlite3
db = sqlite3.connect(os.environ["BUGCUT_DB"])
if db.execute("SELECT 1 FROM users GROUP BY email HAVING count(*) > 1").fetchone():
    print("two users share an e-mail address")
```

```sh
bugcut shop.db --check "python3 repro.py" --match "two users share an e-mail address"
```

That leaves 1 table and 2 rows. [Usage](docs/usage.md) has the options, the exit codes and migrations that live in your app's code.

## How it works

bugcut copies the database and looks for the problem on the copy. Then it cuts away tables, rows, columns and migration statements, and keeps a cut only if the same bug still shows. It swaps real values for made-up ones, rebuilds the database from the SQL file and looks for the bug again. [The six steps](docs/usage.md#the-six-steps).

## Your data

- bugcut only reads the original database. It refuses a migration that opens another file.
- bugcut asks for no network access. Your own command runs with your rights, like any other command.
- bugcut tries to replace every row value, so nothing depends on guessing which columns are private.
- If the bug needs a real value, that value stays and the report names its column. bugcut never calls a case anonymous.
- Table names, column names and text inside your SQL stay. The report lists that text.
- The report describes your real database. It is for you, and the case is for everybody else.

**Read a case before you share it.**

## Limits

- It doesn't run on Windows or on Macs with an Intel processor.
- The migration runs in SQLite 3.55.0, not in the version inside your app.
- A bug that shows only sometimes ends without an answer.
- bugcut counts rows. A `DELETE` that you meant looks like damage, and a wrong value doesn't. `--check` can describe the bug in both cases.

Read [all limits](docs/limits.md) before you rely on a result.

## Links

- [Usage](docs/usage.md), [limits](docs/limits.md) and the exact rules in [RFC 0001](docs/rfc/0001-bugcut.md)
- [Report a bug](https://github.com/Mushfikur007/bugcut/issues/new?template=bug.yml), without your database
- [Report a security problem](SECURITY.md)
- [Contribute](CONTRIBUTING.md), with the [roadmap](CONTRIBUTING.md#roadmap)

[MIT](LICENSE) © 2026 Mushfikur Rahman. The programs also contain parts of Blood, Unicode, SQLite and musl, see the [third-party notices](THIRD-PARTY-NOTICES.txt). bugcut is written in [Blood](https://github.com/anomalyco/blood). It is an independent project and isn't affiliated with the Blood language project.
