# Limits

[RFC 0001](rfc/0001-bugcut.md#limits) has the full list and the exact rules.

## Where it runs

- It doesn't run on Windows or on Macs with an Intel processor.
- The migration runs in SQLite 3.55.0, not in the version inside your app. A bug that needs that version needs `--check`.
- Functions, collations and modules that only your app brings are missing. If the schema needs one, bugcut can't cut that database: it exits with 2 and names what is missing.

## What it can miss

- A bug that shows only sometimes ends without an answer.
- bugcut counts rows. A `DELETE` that you meant looks like damage, and a wrong value doesn't, though the report lists changed values. `--check` can describe the bug in both cases.
- With `--check`, a smaller copy can print the same text for another reason. The more exact your text, the smaller that risk.

## What a case can't do

- It can't hold the rows of a virtual table such as FTS5.
- It is small, but not always the smallest possible.
- It isn't anonymous. If the bug needs a real value, that value stays and the report names its column. Table names, column names and text inside your SQL stay too. Read a case before you share it.
