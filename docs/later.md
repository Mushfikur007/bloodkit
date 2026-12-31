# Later

Ideas that came up while building v0.1. None of them is planned.

- Write text that isn't valid UTF-8 into a case as `CAST(x'...' AS TEXT)`. Today such a bug ends without an answer.
- Keep the counters of `AUTOINCREMENT` columns in a case.
- Warn when the database has a second name (a hard link) and is in WAL mode.
- Look at the points before and after the statement less often. With `--migration` and `--check`, the command runs about twice as often as before that rule.
- Leave a statement out of the case when it changed rows only after the damage was done.
