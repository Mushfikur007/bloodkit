# RFC 0001: `bugcut`

**Status:** agreed on 31 December 2026.
**Date:** 30 December 2026, last revised on 31 December 2026 after the third review.

## Problem

Some bugs show up only on a real database. That database is too big to read and too private to share, so the bug report stalls. Two public examples, both failing migrations:

- [MediaTracker #321](https://github.com/bonukai/MediaTracker/issues/321): the maintainer couldn't replicate the failure until the user emailed their whole database.
- [Jellyfin #17907](https://github.com/jellyfin/jellyfin/issues/17907): "I don't know how to reproduce it other than sending you my old DB or previous Backup."

No tool found so far cuts such a database down for SQLite. [DBReduce](https://github.com/0then0/dbreduce) does part of it for Postgres: it removes rows and whole tables.

## Goal

Give bugcut a database and a problem. It cuts away tables, rows, columns and migration statements until only the problem is left, swaps real values for made-up ones, and writes a short SQL file that shows the same problem in plain `sqlite3`.

The prototype produced this case from a database with 12 tables and 32,500 rows, where a migration silently deleted every order:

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
SELECT count(*) || ' of 1 orders left' FROM "orders";
```

It prints `0 of 1 orders left`.

## The command

```
bugcut DB --migration FILE
bugcut DB --check COMMAND --match TEXT
bugcut DB --migration FILE --check COMMAND --match TEXT
```

| Form | Who decides that something is wrong |
|---|---|
| `--migration` | bugcut. It runs the migration on a copy and looks for damage |
| `--check` | Your command. It gets the path of the copy in `BUGCUT_DB`, and no keyboard input |
| Both | Your command. It runs before and after the migration, and the bug may show only after |

| Option | Default | Meaning |
|---|---|---|
| `--match TEXT` | required with `--check` | Text the command prints when the bug shows. Plain text, case-sensitive |
| `-o FILE` | `case.sql` | Where the case goes. bugcut replaces a file only if bugcut wrote it |
| `--timeout SECONDS` | 60, or twice the first full run of the migration if that took longer | Limit for each run of the command and each try of the migration. Only the first full run of the migration has none |
| `--foreign-keys off` | on | Run the migration with foreign keys off |
| `--no-transaction` | one transaction | Run the statements as they are |
| `--help`, `--version` | | |

These are bad input:

- FILE has its own `BEGIN`, and neither a marker nor `--no-transaction` says that it runs without a transaction.
- FILE contains `ATTACH` or `VACUUM INTO`. The first could change the original, the second writes the data to another file. A plain `VACUUM` works.
- FILE holds a command of the `sqlite3` shell, such as `.bail on`, or calls one of its functions `edit`, `writefile`, `load_extension` and `tryeval`. The same goes for a view, trigger, table or index that is left in the case and calls one of them, also with `--check` alone. bugcut names it. Whoever loads the case could run it too.
- FILE begins a transaction and never commits it. Nothing that it does would stay.
- With both `--migration` and `--check`, the migration itself fails. Shrink that failure first, with `--migration` alone.

### When the migration isn't a SQL file

Many apps keep their migrations in code, so there is no FILE. Four of the five public bugs below are like that. Then the command runs the app's own migrator:

```
bugcut app.db --check ./migrate.sh --match 'NOT NULL constraint failed: jobs_new.updated_at'
```

`migrate.sh` points the app at `BUGCUT_DB`, or copies that file to where the app looks for it, and starts the migration. When the migration fails, TEXT is its error message. Three rules for the script:

- **TEXT is the whole message**, with the table and the column in it. With only `SqliteError` as TEXT, the test below confirmed a false case.
- **Some messages name neither.** `FOREIGN KEY constraint failed` is one. Then the script also prints the step it is in, and TEXT includes that.
- **A script that copies the file uses a new, empty folder each time.** A `-wal` file left from the run before spoils the next one.

Compared with a SQL file, three things are lost:

- **Statements can't be cut.** The case holds only the schema and the rows. Whoever runs it needs the app.
- **The before/after rule doesn't apply.** bugcut sees one command and can't look at what came before the migration. A cut or a made-up value can bring up the same text for another reason. Your script can catch part of that: look for the bug, migrate, look again, and print TEXT only if the bug is new. That doesn't catch a bug that another step of the migrator brings.
- **There is no list** of dropped tables, lost rows and changed values.

The case keeps `user_version` and `application_id`, because many apps read there which migrations to run. The report lists both numbers. The case also keeps the text encoding if that isn't UTF-8.

This way worked with Harbour's real migrator, see [Public bugs](#public-bugs).

### How the migration runs

Foreign keys are on and all of FILE runs in one transaction. A marker in FILE overrides the transaction:

| Marker | Tool |
|---|---|
| `-- +goose NO TRANSACTION` | goose |
| `-- migrate:up transaction:false` | dbmate |
| `-- no-transaction` at the very start | sqlx |
| `-- atlas:txmode none` | Atlas |

The report says which mode was used and why: `one transaction (the default)`, `no transaction (-- +goose NO TRANSACTION)` or `no transaction (--no-transaction)`.

SQLite ignores `PRAGMA foreign_keys` inside a transaction. When FILE has one and runs in a transaction, the report says that it had no effect. Prisma users need this hint most: Prisma runs its files without a transaction and has no marker for it, so they have to pass `--no-transaction`.

bugcut reads FILE only up to a `-- +goose Down` or `-- migrate:down` line, because goose and dbmate keep both directions in one file. It skips a byte order mark at the start.

### Damage

With `--migration` alone, these count as damage:

1. **The migration fails.**
2. **Rows are lost.** A table that still exists ends up with fewer rows.
3. **Links are lost.** A foreign key that still exists ends up with fewer rows that have a parent, or its parent table is gone. This covers broken links, and links that `ON DELETE SET NULL` emptied.

One migration can do several of these. bugcut chases one: a failure first, then lost rows, then lost links, each from the earliest statement that caused it. The report lists the others. A `DELETE` that is meant to happen looks like lost rows too, so bugcut can chase it before the real bug. The report on lost rows therefore says that `--check` can describe the bug instead.

These don't count, because most of them are intended. The report always lists them. The one exception is a migration that fails, because then there is no result to compare.

- **Dropped tables, with their row counts, and dropped columns.** New tables, with their row counts, and new columns stand next to them, because a rename looks like one of each.
- **Changed values:** each column whose values changed, and in how many rows. Rows are matched by primary key. Rows whose key is gone are listed too, unless the table already counts as damaged. A table without a primary key isn't compared, and the report says so. `--check` can decide whether a change is wrong.

Names are compared the way SQLite does it: `Users` and `users` are the same table.

A smaller copy shows the *same* problem only if both are true:

- The same statement fails with the same error, or the same statement damages the same table or link. `FOREIGN KEY constraint failed` names no key, so bugcut finds out which one fails, and it has to be the same.
- Every other table left in the copy ends the way it did in the full run. A table that survived still survives, and one that kept its rows still keeps them.

### Same bug

With `--check`, a copy shows the bug only if the command prints TEXT **and** ends with the same exit code or signal as on the full copy.

**With `--migration` as well, the same statement has to bring the bug.** A cut or a made-up value can make the bug by itself, or hand the blame to another statement. It isn't enough that the bug is absent before the migration and present after it: with that rule alone, the prototype blamed the wrong statement in 10 of 79 random migrations.

So bugcut looks for the statement that brings the bug. On the first sample that shows it, bugcut runs the command after each statement, from the last one back, until the bug is gone. For each of these points it runs the statements up to there on a fresh copy and commits them, so your command can see the result. The full copy then has to agree just before and just after that statement. If it doesn't, or if no sample shows the bug, bugcut takes the next bigger sample, and in the end the full copy itself.

Every try and the finished case then have to pass at four points:

| When | The command |
|---|---|
| Before the migration | Prints no TEXT and ends as it did there on the full copy |
| Just before the statement | The same |
| Just after the statement | Prints TEXT and ends as on the full copy |
| After the migration | The same |

- **"Ends as it did there"** means the same exit code or signal, and nothing on stderr if there was nothing on the full copy. A command that crashes hasn't looked, so its silence proves nothing. stderr counts because `check.py | head` hides the exit code of a crash.
- **An error on the full copy.** If the command ends with an error before the migration there, the report says so. It may not be able to read the old schema.
- **Some points can't be looked at.** While a table is rebuilt it is gone for a moment, and the command fails. A transaction with an open deferred foreign key can't be committed half way. bugcut then goes back further, and the report names all statements in between, such as "statements 4 to 5".

Before cutting, bugcut runs the command on the full copy:

| | `--check` alone | With `--migration` |
|---|---|---|
| Full copy | 3 times | 3 times before the migration, 3 times after it, and later once on each side of the statement |
| New, empty file | once | never |

It stops, exits with 3 and writes nothing in two situations:

- **Already there.** Before the migration, all three runs print TEXT and end the same way as after it. The report says so and suggests leaving out `--migration`.
- **Inconclusive.** The three runs disagree about TEXT or about how they end, a run hits the time limit, the command could not run at all (exit code 126 or 127), or the bug also shows on the empty file. It is also inconclusive when the command prints TEXT before the migration but ends differently there. An error message may be quoting TEXT, and the report says so.

Every run gets a copy with a new file name, so a process left over from an earlier run can't change it.

These rules cost runs of your command. bugcut checks the last point first, and only a try that passes there goes on to the others. In two test cases the command ran 63 and 122 times. Looking only at the end would have taken 21 and 34.

### SQLite settings

SQLite builds differ in two ways that matter here. bugcut sets both itself.

- **`legacy_alter_table`** is on in Apple's build and off in stock SQLite. In a test, the same table rebuild left no broken links with it on, and broke them with it off. bugcut turns it off and writes that into the case.
- **Double-quoted names.** Many builds read `"Album"` as the text Album when no such column exists. After a cut, a name could quietly turn into a value. bugcut turns this off, so a missing name is an error. If the schema or the migration works only with that habit, bugcut leaves it on and keeps every column that the SQL names in double quotes. The report says so, because such a case can't run on every build.

The report prints the settings and the SQLite version.

The `sqlite3` shell differs from an app's SQLite in one more: it turns `trusted_schema` off. A view or a trigger can't call `pragma_table_info()` there, and in SQLite 3.43 it can't write to an FTS5 table. So a case with a view or a trigger turns it on.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | No problem found |
| 1 | Problem found. The case is written and confirmed |
| 2 | Bad input, or bugcut could not run, for example because the database is busy or damaged, because it changed while it was being copied, or because the disk is full |
| 3 | No clear answer: inconclusive, already there before the migration, or stopped with Ctrl-C |

bugcut writes a case only with exit code 1.

Blood exits with 1 when a failure isn't caught, which would read as "problem found". So `main` catches every failure and exits with 2.

Ctrl-C stops bugcut within a second and deletes the temporary folder, also in the middle of a long statement or while your command runs. The command stops with it, and so does everything it started, unless a process moved to a session of its own. Closing the terminal does the same.

### Output

**The case** goes to `case.sql`: schema, rows, then the migration. `sqlite3 new.db < case.sql` runs it.

- Lost rows and links are silent in SQLite, so the case ends with a statement that shows them, and only while the bug exists. Without the migration it reports nothing wrong. For a parent table that is gone, it asks the schema whether the table is there. An `INSERT` would also fail for other reasons, such as a `NOT NULL` column. bugcut tries the statement in the finished case, with and without the migration.
- The header names the bugcut and SQLite versions, the damage, every column that still holds a real value, and every column whose made-up values keep the real shape.
- The case never contains your command or its output. With `--check`, you share your script next to it.

**The report** goes to stdout. Progress and errors go to stderr. The report describes the original database, so it is for you and not for sharing.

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
Cut:               12 tables to 2, 32,500 rows to 2, 7 statements to 4 (50 tries, 0.8 s)
Real values left:  none
Same shape:        none
Values in SQL:     none
Wrote case.sql. Run it with: sqlite3 new.db < case.sql
```

With `--check` alone there is no migration to describe, so the lines from `Where` to `Mode` are left out. Three more lines appear only when they apply:

```
Kept numbers:      user_version 3, application_id 0
Before:            the command ends with exit code 1 there, so it may not be able to read the old schema
Time limit:        2 tries hit it, so another run can give another case
```

A migration that renames a table gives this, with exit code 0:

```
No damage found
Gone:              table order_items (10,000 rows)
New:               table order_lines (10,000 rows)
Changed values:    none
Mode:              one transaction (the default), foreign keys on
SQLite:            3.55.0, legacy_alter_table off, unknown double-quoted names are errors
```

## How it cuts

1. **Copy.** Open the original read-only and copy it with SQLite's backup function into a private temporary folder. If another program is writing, wait up to 5 seconds. Two kinds of database can't be opened without changing something beside the original: a WAL database that lacks its `-shm` or `-wal` file, and one with a journal that a killed program left. bugcut copies those files as they are.
2. **Look.** Split the migration into statements with SQLite's own `sqlite3_complete`, before running anything. Then run the problem on the full copy, as described above.
3. **Sample.** Try the first 1, 10, then 100 rows of each table plus the parent rows they need. Rows that break a rule of their own table stay out of the samples, because SQLite refuses to insert them, and so do the rows that point at them. A full-text index is empty in a sample, so the triggers that keep it up to date fail there. Then bugcut tries once more without them. Continue from the first sample that shows the problem, or from the full copy if none does.
4. **Cut.** Remove half, then quarters, down to single pieces: views, triggers and indexes; foreign key columns; tables, each with the statements about it; statements; rows; columns. Keep a cut only if the problem still shows. Repeat until nothing more goes.
5. **Swap.** Replace every value with a simple made-up one, such as `'a'` or `1`. If that hides the problem, try one with the same shape, such as `'01111'` for `'01234'`, and list the column as "same shape". If that fails too, or comes out the same, keep the real value and name its column. Columns joined by a foreign key change together.
6. **Confirm.** Build a new database from the text of the case and look for the problem three more times. If it doesn't show every time, the result is inconclusive.

**Files copied as they are can still be in use.** A program with exclusive locking creates no `-shm` file. So bugcut reads the files a second time and compares them with the copy. The same bytes twice mean that the copy shows one single moment. Then it runs `PRAGMA quick_check` on the copy. If a file changed or vanished, or if the database file is damaged, bugcut exits with 2 and says why. `quick_check` also reports a NULL in a `NOT NULL` column, a value that fails a `CHECK`, and a full-text index that lags behind its table. Those don't stop bugcut: they come from the original and can be the bug.

SQLite makes each cut on a copy, with triggers and foreign keys off. When a row goes, the rows that point at it go in the same cut. The before/after rule needs this: cutting an order's items first would make "an order without items" out of nothing. Links that were already broken in the original stay as they are, and a cut may not break a link that was whole. bugcut compares the links one by one, by row and by column. Otherwise a new broken link can hide behind an old one.

**A statement that changed rows may be a repair, so it stays.** Take a migration that deletes duplicates and then adds a unique index. Without the `DELETE`, the index fails on duplicates that the migration had already removed, and the case shows the wrong problem. So every `INSERT`, `UPDATE`, `DELETE` and `CREATE TABLE … AS` that changed rows before the problem stays as long as its table does. If it changed other tables too, through triggers or foreign keys, it stays as long as one of them does. The same goes for a `DROP TABLE` that takes rows of other tables along. The new table of a rebuild keeps getting the old name. With `--check` as well, this covers later statements too: one of them may repair most rows and miss the one that shows the bug.

**What later statements depend on stays too.** Otherwise the case can blame something that the migration had switched off or dropped first.

- **A `PRAGMA` that took effect** and changes how later statements run stays as long as a statement follows it. Examples are `foreign_keys`, `defer_foreign_keys` and `legacy_alter_table`. bugcut reads these settings before and after each `PRAGMA`, so it knows which ones took effect. SQLite can't report `case_sensitive_like`, so that one always stays.
- **A trigger, index or view and the statement that drops it** are cut together, or both stay.

A virtual table, such as FTS5 or R-Tree, can stay in a case only without rows. If the bug needs its rows, the result is inconclusive.

The result is small, not provably the smallest. No single remaining piece can go without losing the problem, with two exceptions: what bugcut keeps on purpose, and columns that SQLite refuses to drop. Those are keys, `UNIQUE` columns and columns named in a `CHECK` of the whole table.

The same input gives the same case, as long as your command behaves the same and no try hits the time limit. A try that hits it counts as "no bug", and on a faster or quieter machine it may not hit it. The report says how many tries did. bugcut itself uses nothing random.

## Privacy and safety

- **bugcut only reads the original and creates no file beside it.** Where a WAL database has a `-shm` file already, SQLite keeps it up to date: it is an index that all programs share.
- **The temporary folder** is readable only by you. bugcut deletes it on every exit except a crash of its own, a forced kill or a power cut, and once more if a leftover process of your command puts a file back.
- **bugcut tries to swap every row value.** It doesn't guess which columns are sensitive, so it can't guess wrong. It names every column where a real value stays.
- **A made-up value can still tell something.** `'01111'` for `'01234'` keeps the length and the leading zero. The report and the case header list columns with such same-shape values separately.
- **Values can hide in SQL.** Table and column names stay. Defaults, checks, triggers and migration statements can hold real values too. bugcut removes comments. It lists every string, number and blob that is left, and every word after `DEFAULT`, each with its place, so you can check them before sharing. A double-quoted word that names nothing is on the list too, because many SQLite builds read it as text. It leaves out `''` and one-digit numbers, because nearly every schema has a `DEFAULT 0`.
- **bugcut never calls a case anonymous.**
- **`--check` isn't a sandbox.** Your command runs with your rights. If it opens the original instead of `BUGCUT_DB`, it changes the original.
- **No network.** bugcut asks Blood for files, environment, terminal, processes, threads and the clock. It doesn't ask for network access.

## Parts

```
workspace.blood      members and the pinned Blood version
sqlite/              SQLite's own source, compiled in; the only native code; runs on its own thread
cli/                 the command, the cutting loop, the value swap, the case and the report
tests/fixtures/      scripts that build each test database, and broken migrations
```

bugcut ships as one program under the MIT license, for macOS 15 or newer on arm64, Linux x86_64 and Linux arm64. Blood 0.0.27 builds for no older macOS.

**SQLite 3.55.0 is compiled in on all three.** It is SQLite's own source, which is in the public domain. The last draft linked the system's copy. That works on macOS and fails on common servers:

| Plain Linux image | Linked to the system's SQLite | Compiled in |
|---|---|---|
| Debian 13, Fedora 45 | Works | Works |
| Ubuntu 24.04 | Doesn't start until `libsqlite3-0` is installed | Works |
| Debian 12 | The same, and its SQLite 3.40 was too old for the prototype | Works |
| Ubuntu 22.04 | Doesn't start: Blood's build needs glibc 2.36 and finds 2.35 | Works |
| Alpine 3.23 | Doesn't start: there is no glibc | Works |

The Linux program is one static file that needs nothing from the system. Four things matter for the build:

- **Target:** `--target x86_64-linux-musl` and `--target aarch64-linux-musl`. The build machine needs `musl-dev`.
- **Processor:** `BLOOD_CPU=generic`. Without it the arm64 program stops with "Illegal instruction" on a Raspberry Pi 4 class processor.
- **SQLite's features:** the ones that Apple's and Debian's builds share, such as FTS3 to FTS5, R-Tree, math functions and `DELETE … ORDER BY … LIMIT`. A migration that uses a missing one would look broken. SQLite's ready-made source file can't do that `DELETE`, so ours is generated from SQLite's source tree.
- **Size:** 2.8 MB for Linux arm64, 2.9 MB for Linux x86_64 and 2.6 MB for macOS.

The cutting loop knows only positions: "try without pieces 5 to 9". A second database can plug in later. v0.1 builds no interface for that.

bugcut uses the real SQLite and not Blood's own `bsqlite`, so a case behaves the way the user's database does.

## What was tested

All of this ran on 30 and 31 December 2026 in a throwaway prototype, written in Blood 0.0.27 and kept outside the repository. It follows the rules in this RFC, except what is listed at the end of this part. A script of 109 checks compares every migration case in three builds of plain `sqlite3`.

| System, always with SQLite 3.55.0 compiled in | Checks passed |
|---|---|
| macOS 27, arm64 | 109 of 109 |
| Debian 13, arm64 | 109 of 109 |
| Debian 13, x86_64, emulated on the Mac | 109 of 109 |
| Debian 12, arm64 | 109 of 109 |
| Ubuntu 22.04, arm64 | 108 of 109. The last check needs a shell that repeats the SQL in its error message, and `sqlite3` 3.37 doesn't |

The checks write 81 cases, and all of them are the same on macOS and Linux, byte for byte. The Linux programs also start in plain images of Alpine 3.23, Fedora 45 and Ubuntu 24.04, and on an emulated Cortex-A72 and a 2008 Intel processor.

**Random migrations.** A second script makes migrations out of table rebuilds, dropped tables, triggers, updates and `PRAGMA`s. An independent judge runs the original and the finished case statement by statement and compares which statement brings the bug. With `--migration` and `--check`, 716 of 716 cases named the right statement. With `--migration` alone it was 268 of 268.

| Problem | Before | After | Tries |
|---|---|---|---|
| A migration silently deletes every order | 12 tables, 32,500 rows, 7 statements | 2 tables, 2 rows, 4 statements | 53 |
| A unique index can't be created | 12 tables, 32,500 rows, 3 statements | 1 table, 2 rows, 1 statement | 67 |
| A Python script finds a negative total | 4 tables, 8,900 rows | 3 tables, 3 rows | 70 |
| A migration drops leading zeros (`--migration` and `--check`) | 2 tables, 6,000 rows, 6 statements | 1 table, 1 row, 5 statements | 34 |

### Public bugs

Five open reports from other projects. The rows are made up. ncps ships its migrations as SQL files, and those ran as they are. For the other four the SQL is written from the project's source code, not captured from a running app.

| Bug | What goes wrong | Before | After | Tries |
|---|---|---|---|---|
| [ncps #1562](https://github.com/kalbasit/ncps/issues/1562) | A goose migration deletes every signature, reference and file link | 9 tables, 23,003 rows, 19 statements | 3 tables, 3 rows, 4 statements | 114 |
| [Jellyfin #17907](https://github.com/jellyfin/jellyfin/issues/17907) | `FOREIGN KEY constraint failed` while a table is copied | 3 tables, 7,801 rows, 28 statements | 1 table, 1 row, 6 statements | 269 |
| [Harbour #21](https://github.com/geekforbrains/harbour/issues/21) | `NOT NULL constraint failed: jobs_new.updated_at` | 25 tables, 9,469 rows, 55 statements | 2 tables, 2 rows, 3 statements | 118 |
| [Skybrud Redirects #256](https://github.com/skybrud/Skybrud.Umbraco.Redirects/issues/256) | `NOT NULL constraint failed: SkybrudRedirects.ForwardQueryString` | 3 tables, 2,801 rows, 8 statements | 1 table, 1 row, 3 statements | 75 |
| [burncloud #908](https://github.com/burncloud/burncloud/issues/908) | Dropping `users` breaks every later insert into a billing table | 33 tables, 5,160 rows, 18 statements | 4 tables, 0 rows, 1 statement | 114 |

- **Harbour also ran with the app's own migrator.** v1.9.2 of the app made the database, and v1.13.0, unedited, was the command. 26 tables and 7,733 rows became 2 tables and 2 rows in 87 tries and 19 s, with no real value left. On a new database made from the case in plain `sqlite3`, the same migrator fails with the same error at the same line. With `next_run_at` filled in, the case migrates, which is the cause that the report names. The other three apps weren't tried this way.
- **All five show the problem that was reported.** burncloud's reporter names the link to `channels`. The case shows the link to `users`, which breaks first, and bugcut lists the others.
- **Jellyfin's case points at another column than its reporter does.** The reporter blames `OwnerId`. At this step only `ParentId` has a foreign key that can fail, and the reporter counts 380 such rows. Our made-up data has three.
- **ncps tests both transaction modes.** Its baseline migration has the goose marker and loses nothing. The next one has no marker and loses those rows.
- **Harbour has a second problem that its reporter doesn't mention.** When every job has both a last run and a next run, the copy works, and `DROP TABLE jobs` then deletes all 3,000 runs. A later version fixed it.
- **Skybrud's reporter suspected a silent variant and hadn't tested it.** It exists. When every redirect has a name, the migration works and puts values into the wrong columns. `--migration` alone finds no damage there. The list of changed values would name 9 columns in all 800 rows, and `--check` shrinks it to 1 row.

### What the tests changed

| What happened | What bugcut does now |
|---|---|
| A cut or a made-up value made the bug, and the migration got the blame | Checks before and after the migration |
| A cut handed the blame to another statement, in 10 of 79 random migrations | The same statement has to bring the bug |
| A made-up value or a cut crashed the check before the migration, and the crash counted as "no bug". Behind a pipe not even the exit code showed it | The run before must end as it did on the full copy, stderr included |
| `PRAGMA foreign_keys=OFF` or a `DROP TRIGGER` was cut, and the case blamed what they had made safe | Keeps a `PRAGMA` that took effect, and cuts a trigger only together with its `DROP` |
| Without the migration's own `DELETE`, old duplicates came back and the case showed those | Keeps statements that changed rows |
| A dropped or renamed table counted as lost rows, and a dropped column went unnoticed | Lists them, doesn't count them |
| `Users` rebuilt as `users` looked like a dropped table, so 390 lost rows went unnoticed | Ignores letter case in names |
| A rebuild marked `NO TRANSACTION` "lost" 5,000 orders that survive in reality | Reads the markers |
| Jellyfin: a cut column turned into text, so the case failed for the wrong reason | Makes a missing name an error |
| burncloud: one mismatched foreign key made SQLite's link check fail for the whole database | Checks each table on its own |
| A migration with a typo came back as "no problem found" | Splits the file before running it |
| Matching text alone gave a false success, because another error quoted the text | Compares the exit code too |
| With two runs, a coin-flip failure passed once in six | Three runs, the empty file and a final check: no false case in 200, also on the last build |
| `ATTACH` in a migration could empty the original, and blocking it broke `VACUUM` | Blocks `ATTACH`, allows `VACUUM` |
| Apple's SQLite couldn't read a WAL database that its app had closed | Copies that file as it is |
| Such a file was copied while a program with exclusive locking wrote to it, without a warning | Reads both files twice and exits with 2 if one changed |
| An app's migrator got a case without the version number it goes by, so the bug didn't show | Keeps `user_version` and `application_id` |
| A broken link in the original hid a new one that a cut had made, so the case showed another failure | Compares each link by row and column |
| A process left over from one run changed the copy of the next, and put empty files back into the deleted folder | Gives every run a new file name, and deletes the folder again |
| The "new, empty file" was only a name, so a command that copied it reused the file from its last run | Creates the file |
| One row with a NULL in a `NOT NULL` column stopped the tool, though the bug was in another table | Leaves such rows out of the samples |
| A journal from a killed program, UTF-16 text or a lagging full-text index stopped the tool | Reads all three |
| A command that asked for input hung | Gives it none |
| Listing every broken link used 323 MB | Stops at the first new one |

- **SQLite features.** Eight more problems shrank to one or two rows: self-references, circular and two-column foreign keys, `WITHOUT ROWID`, generated columns, `STRICT`, odd names and a partial index.
- **Size.** The unique index case on 72 MB (3.25 million rows) took 11 to 17 s on a busy Mac and at most 30 MB of memory.
- **Privacy.** No planted name, email, note, number or blob reached a case without being named in the report. The original files kept their checksums.
- **Postgres.** An earlier version of the same loop shrank one failing migration on Postgres 18.4 through `libpq`.

**Not tried in Blood yet:**

- The report and the case header, and refusing to replace a file bugcut didn't write.
- Listing changed values. It works in plain SQL.
- Writing nothing when the exit code isn't 1. The prototype still writes its unconfirmed case.
- Deleting the temporary folder again when a leftover process puts a file back.
- Stopping and time limits inside the cutting loop. On their own both work: a statement that never ends stopped within 3 ms of its time limit, and a running command with everything it started ended within 50 ms of Ctrl-C, on macOS and on Linux.

## Limits

- Not tested: Intel Macs and Windows.
- With `--migration`, SQLite 3.55.0 runs the statements and not the version in your app. A bug that needs that version needs `--check`.
- bugcut doesn't have the functions, collations and modules that only your app or an extension brings. If the schema needs one, bugcut exits with 2 and names it. If the migration calls one, the report says that the migration fails with `no such function`.
- A case runs only where its SQL runs. `DELETE … LIMIT`, for example, works in Apple's `sqlite3` and not in Homebrew's. One that edits `sqlite_schema` by hand works in Homebrew's only after `.dbconfig defensive off`.
- The first run takes as long as the migration itself. That can be long: with no index on `orders.user_id`, the example's `DROP TABLE users` took 9 times as long on 3 times the rows.
- A bug that shows only sometimes ends as inconclusive. Repeating it inside your own command can make it steady.
- bugcut counts rows. Ten deleted rows and ten new ones aren't damage. The list of changed values shows them.
- With `--check`, a cut or a made-up value can still print the same text for another reason. A made-up status, for example, can fall through a `CASE` in the migration. The narrower your check, the smaller that risk.
- bugcut can't see a crash that changes neither the exit code nor stderr. If your command ends with an error before the migration on the full copy already, it can't tell a crash on a try from that error either. The report says when that is so.
- The copies your command gets aren't in WAL mode, and a case doesn't keep the counters of `AUTOINCREMENT` columns. A bug that needs either doesn't show, or ends as inconclusive.
- A background process that your command leaves behind keeps running.
- Give a database that is in use by its own name or a symbolic link. Through a hard link, neither SQLite nor bugcut finds the newest changes in the `-wal` file.
- A row that breaks a rule of its own table, such as a NULL in a `NOT NULL` column, can't stand in a case, because SQLite refuses to insert it. If the bug needs that row, the result is inconclusive. The same goes for text that isn't valid UTF-8 or that holds a NUL.
- Your command brings its own SQLite, and bugcut can't turn off double-quoted text there. If your command's SQL names a column in double quotes and that column was cut, it can read the name as text.
- Statements are removed whole, and every column a statement names has to stay. Jellyfin's case has 1 row and 6 statements but 169 lines.
- Many SQLite builds read a misspelled column in double quotes as text, without an error. That is a wrong value, so it needs `--check`. The report does say that the migration depends on it.
- Nobody has asked for this tool yet. v0.1 stays small so that we find out early.

## Not in v0.1

- **Later, if v0.1 gets real users:** Postgres first, then Studio, a window that shows the cutting. Each gets its own RFC. "Settled in the review" says what counts as real users.
- **Later:** `--json` and cutting rows in virtual tables such as FTS5. When `--json` comes, its list of values in SQL is called `values_in_sql`.
- **Later:** queries that fail, return different rows or stop using an index. "It got slower" isn't planned: small copies are always fast, so there is no steady yes or no.
- **Later, ideas from building v0.1:**
  - Write text that isn't valid UTF-8 into a case as `CAST(x'...' AS TEXT)`. Today such a bug ends without an answer.
  - Keep the counters of `AUTOINCREMENT` columns in a case.
  - Warn when the database has a second name (a hard link) and is in WAL mode.
  - Look at the points before and after the statement less often. With `--migration` and `--check` the command runs about twice as often as it would without that rule.
  - Leave a statement out of the case when it changed rows only after the damage was done.
  - Cut away a `CHECK`, a generated column or an index that calls a function which bugcut doesn't have. Today bugcut stops there, also when the bug doesn't need it.
  - Look for functions of the `sqlite3` shell also in SQL that a migration writes into `sqlite_schema` by hand. Today bugcut finds such a call only when it runs.
- **Never:** a table browser, SQL client, data editor, migration runner, linter, server, accounts, telemetry or AI chat.

These five can wait too. None of them protects the original database or private data.

| Can wait | What v0.1 does instead |
|---|---|
| `--ignore TABLE`, for a table that is meant to lose rows | You describe the bug with `--check`, and the report on lost rows says so |
| Keeping a half-finished case on Ctrl-C | Ctrl-C writes nothing. A half-finished case also holds more real values |
| The three `bsqlite` bugs, and running every case on `bsqlite` too | Nothing. They help Blood, not the people who use this tool |
| An automated memory limit | One measured run by hand before the release (item 11) |
| A `core` package with a database interface | The loop lives in `cli/` until a second database is real |

## Done when

Each line is an automated test, except 11 and what is marked "by hand". The tests run on macOS 15 and on the current macOS (both arm64), on Linux x86_64 and on Linux arm64.

1. The four problems of our own shrink to the sizes above or smaller.
2. The migration cases show their problem in plain `sqlite3`, on Apple's build and on a stock build. With the migration removed, the closing statement reports no problem.
3. A migration that fails while SQLite parses it (a typo, a missing table or column) is reported and shrinks to that statement.
4. The original's checksum is the same after success, failure, a timeout, Ctrl-C and a migration with `ATTACH`. No new file stands beside it, and the temporary folder is gone. This also holds for a WAL database: open in another program, closed, and closed with its `-wal` file left.
5. Planted names, emails, phone numbers, account IDs and blobs never reach a case unless the report names them. They are planted in rows, defaults (also bare words and words in brackets), checks, comments, trigger text and migration statements.
6. Two runs on the same input give the same file.
7. Every exit code, option, bad input and kind of damage has a test. Ctrl-C has one in the middle of a long statement and one while a command with a child process runs. Closing the terminal has one too. Each ends within a second, with no process and no folder left.
8. A try that fails at another statement, damages another table, or fails only because a cut name turned into text doesn't count. A `DELETE` that removes duplicates before a unique index and an `UPDATE` that fills a new column both stay in their case.
9. These all work: triggers, views, generated columns, `WITHOUT ROWID`, `STRICT`, partial indexes, self-references, circular and multi-column foreign keys, links that were broken before (a cut breaks no other, also with two keys to the same table and without a rowid), NULLs, blobs, empty tables and names with quotes. A virtual table, such as FTS5 or R-Tree, goes if the bug doesn't need it, stays empty if the bug needs only the table, and gives "inconclusive" if the bug needs its rows.
10. bugcut never replaces a file it didn't write, including the database itself.
11. By hand before the release: a 70 MB database stays under 100 MB of memory.
12. The five public bugs shrink to the sizes above or smaller, from SQL files. ncps, Harbour and Skybrud use their own schemas, which are MIT. Jellyfin is GPL and burncloud has no license file, so those two tests use tables of our own with the same shape.
13. `blood check`, `blood lint` and `blood test` pass.
14. **The same statement brings the bug.**
    - Eight files in which a cut could blame another statement: table rebuilds, a trigger dropped twice, `CREATE TRIGGER IF NOT EXISTS`, a `BEGIN` of the file's own, a transaction that can't be committed half way, and a byte order mark. Each case names the right one.
    - One file where the smallest sample shows the bug at another statement than the full database. The case names the one from the full database.
    - A random test makes migrations with a known culprit until 200 of them have a bug. No case names another statement.
    - Two checks that a cut or a made-up value could trigger by itself still give cases that are clean before the migration and broken after it, in plain `sqlite3`.
    - A bug that is there before the migration on the full copy: "already there", exit code 3, nothing written. TEXT there with another exit code: "inconclusive".
    - **A crash is not "no bug".** One made-up value and one cut crash the check before the migration, once as it is, once behind a pipe and once followed by another command. None of these tries counts, and in the finished case the check runs before the migration as it does on the full copy. When the check ends with an error there on the full copy, the report says so. When those three runs end differently, the result is inconclusive.
15. **Dropped tables and changed values are visible.** A migration that drops a table with 10,000 rows, one that renames it and one that drops a column each exit with 0, and the report lists what is gone with its row count. One that only changes values also exits with 0, and the report names the column and the number of rows. A table rebuilt under the same name in other letter case still counts as the same table.
16. **Markers count.** The rebuild that deletes every order by default deletes none with each of the four markers, and the report names the marker, the SQLite version and its two settings. Without a marker, the report says that `PRAGMA foreign_keys` in the file had no effect. A marked file with `VACUUM` works.
17. **An app's own migrator can be the command.** A small migrator that reads `user_version` fails on one row of a database. The case keeps `user_version` and `application_id`, the report lists both, and the migrator fails on the case with the same error. By hand before the release: Harbour's own v1.13.0 migrator shrinks its database to 2 tables and 2 rows, and fails on the case with the same error.
18. **What later statements depend on stays.** In each of these a cut could make the case blame the wrong statement, and the case still names the right one:
    - `PRAGMA foreign_keys=OFF` in a file marked as running without a transaction, before a table rebuild.
    - A trigger and an index of the schema that the migration drops, and a trigger that the migration makes and drops itself.

    One more file has `defer_foreign_keys`, `legacy_alter_table`, `recursive_triggers`, `ignore_check_constraints` and `case_sensitive_like`. All five stay, and a `PRAGMA` that changed nothing goes.
19. **Every sound database can be copied, and nothing appears beside it.**
    - A WAL database without `-shm`: while a program with exclusive locking is idle, the case is right. While it writes, bugcut exits with 2 and says that the database changed.
    - A WAL database with `-shm` and without `-wal`, and a database with a journal from a killed program, both give the right case.
    - A NULL in a `NOT NULL` column, a value that fails a `CHECK`, a lagging full-text index and UTF-16 text don't stop bugcut.
    - A damaged file and a busy database give exit code 2, each with its reason.
20. **Same-shape values have their own list.** For the leading zeros, the report and the case header name `people.zip` there and not under real values.
21. **The time limit is visible.** A check that hangs on the full copy ends as inconclusive after the limit. A check that hangs when one table is missing still gives a case with that table, and the report says how many tries hit the limit.
22. **A deliberate `DELETE`.** The report on lost rows says that `--check` can describe the bug instead.
23. **Runs don't disturb each other.** A command that leaves a process behind, which keeps writing to its copy, gives the right case, and the temporary folder is gone.
24. **Linux.** The whole test suite passes on Linux x86_64 and Linux arm64, on real machines and with the program that gets released. GitHub's [standard runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) have both, free for public repositories. By hand before the release: that program runs in plain images of Debian 12, Ubuntu 22.04, Fedora and Alpine with nothing installed, and on a processor without the newest instructions.

## Settled in the review

- **Name:** `bugcut`, without a subcommand. On 31 December 2026 no repository on GitHub and no package on npm, PyPI, crates.io or Homebrew had exactly this name. Trademarks and domains aren't checked.
- **After v0.1:** Postgres, then Studio, and only if v0.1 gets real users.
- **Real users:** at least five people we don't know have each shrunk a bug of their own within 90 days. An issue in this repository or a case posted in another project counts. The clock starts when the Linux release is out and the tool is announced where SQLite users are. Below five, there is no Postgres and no Studio.
- **Announcement and posts:** the drafts are kept outside this repository. Nothing gets posted without a separate yes. As of 31 December 2026 only Skybrud #256 should get a post. Harbour #21 is optional, because v1.16.0 fixed it. ncps #1562 has an open fix by its owner, Jellyfin forbids AI-written comments, and burncloud keeps #908 for human decisions.
- **What can wait:** the five lines in the table under "Not in v0.1".
- **Changed values:** listed, not counted as damage.
- **Migration defaults:** foreign keys on and one transaction, and the markers override the transaction. All five public projects run with foreign keys on.

## Open decisions

None.
