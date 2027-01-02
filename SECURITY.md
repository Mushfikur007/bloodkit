# Security

## Report a problem

[Report it privately on GitHub](https://github.com/Mushfikur007/bugcut/security/advisories/new), not in a public issue. Say which version and system you use, and give the steps with made-up data. Don't attach a database.

These count as security problems:

- bugcut changes the original database.
- A real value reaches the case, and the report doesn't name its column or list it under `Values in SQL`.
- A case or a migration makes bugcut or `sqlite3` run a program, or read or write another file.
- Other users of the computer can read bugcut's temporary copy.

These are known and documented:

- `--check` isn't a sandbox. Your command runs with your rights.
- A case isn't anonymous. Table names, column names and text inside your SQL stay, and so does a value that the bug needs. Read a case before you share it.

## Versions

Fixes go into a new release. Only the [latest release](https://github.com/Mushfikur007/bugcut/releases/latest) gets them. A published file is never replaced.
