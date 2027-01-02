# SQL from public bug reports

The rows are made up. These files are used by `tests/public_tests.blood`.

| Files | From | License |
|---|---|---|
| `ncps.sql`, `ncps_migration.sql` | [kalbasit/ncps](https://github.com/kalbasit/ncps), the schema and `migrations/sqlite/20260525175108_add_build_trace_entries.sql` unchanged | MIT, Copyright (c) 2024 Wael Nasreddine |
| `harbour.sql`, `harbour_migration.sql` | [geekforbrains/harbour](https://github.com/geekforbrains/harbour), the statements in `src/lib/db/schema.ts` of v1.9.2 and v1.13.0 | MIT, Copyright (c) 2025 Gavin Vickery |
| `skybrud.sql`, `skybrud_migration.sql` | [skybrud/Skybrud.Umbraco.Redirects](https://github.com/skybrud/Skybrud.Umbraco.Redirects), written from the C# classes and `Migrations/NullableColumnsMigration.cs` | MIT, Copyright (c) 2026 Limbo |

The tests for Jellyfin #17907 and burncloud #908 use tables of our own with the same shape.

## The MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
