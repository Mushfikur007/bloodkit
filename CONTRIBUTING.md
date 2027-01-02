# Contributing

- **A bug:** [fill in the form](https://github.com/Mushfikur007/bugcut/issues/new?template=bug.yml). Don't attach your database.
- **A security problem:** follow [SECURITY.md](SECURITY.md), not a public issue.
- **A new feature:** open an issue before you write code. bugcut stays small on purpose, and the [roadmap](#roadmap) says what is planned.

## Build and test

bugcut is written in Blood. Install [Blood 0.0.27](https://github.com/anomalyco/blood/releases/tag/v0.0.27) and have `sqlite3` and `python3` on your `PATH`. On Linux, [`test.yml`](.github/workflows/test.yml) shows the other packages.

```sh
blood check
blood lint
./test.sh --skip-tag slow
./test.sh
```

`./test.sh` builds `bugcut` and runs every test against it. `--skip-tag slow` leaves out the random tests. To run single tests, give a part of the name:

```sh
./test.sh -k "leading zeros"
```

## Where things are

| Folder | What is in it |
|---|---|
| `cli/` | The command, the cutting loop, the value swap, the case and the report |
| `sqlite/` | SQLite's own source, compiled in. Don't edit `sqlite/vendor` |
| `tests/` | Tests that run the built program |
| `tests/fixtures/` | SQL that builds the test databases |
| `docs/rfc/` | [RFC 0001](docs/rfc/0001-bugcut.md), the rules that the code follows, and [RFC 0002](docs/rfc/0002-website.md) for the website |
| `site/` | The website: plain HTML, CSS and JavaScript, without a build step |
| `art/` | The code that paints the website's pictures and the README banner |

## Pull requests

- Write a test that fails without your change.
- Use made-up data only. No row, name or value from a real database.
- If the behavior changes, change the RFC and `docs/` too.
- If the README, `docs/` or the example changes, change `site/index.html` too. `python3 art/check.py` shows where they differ.
- The tests run on macOS 15, macOS 26, Linux x86_64 and Linux arm64. All four have to pass.

## Roadmap

- **Now:** the command line, for SQLite.
- **Later, if people use it:** PostgreSQL, a desktop app that shows the cutting, and queries that fail or return the wrong rows.
- **Not planned:** a database browser, an SQL client, a migration runner, accounts or telemetry.
