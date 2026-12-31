# SQLite 3.55.0

`sqlite3.c` and `sqlite3.h` are SQLite's own source, which is in the public domain. They come from [sqlite-src-3550000.zip](https://sqlite.org/2026/sqlite-src-3550000.zip) (SHA3-256 `1f452f4ec87773effe57e6cb21a437383b90837d4ad68873de3cecca3c193f0f`, as published on sqlite.org):

```
./configure --enable-update-limit && make sqlite3.c
```

The ready-made download can't do `DELETE ... ORDER BY ... LIMIT`, which the SQLite of macOS and Debian can. Don't edit these files.
