# fastest-nested-json-flattener

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/WangM523/fastest-nested-json-flattener/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/WangM523/fastest-nested-json-flattener/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted CSV":
`main.ts` (a one-line shim importing `main.mjs`, plain JavaScript for
Node.js 22) reads a JSON array of objects from the one `.in` file in
`/input` and writes a CSV table to the matching `.out` file in `/output`.
Nested plain objects flatten into dotted column names (`a.b.c`), arrays
stay as compact JSON text, null and missing fields are empty cells, the
columns are every name any row has sorted in JavaScript's default string
order, and a field is CSV-quoted exactly when it holds a comma, a double
quote, LF or CR (inner quotes doubled). Every line ends with one LF.

## How it is fast

- One `JSON.parse` of the raw file buffer (it decodes UTF-8 itself), then
  a single recursive walk. There is no per-row map: each non-empty cell is
  appended to two parallel arrays — provisional (first-seen) column index
  and finished CSV field text — so emitting a row is a fill, a scatter by
  a precomputed permutation into sorted column order, and one `join`.
  Empty cells (null, `""`) register their column but store nothing, since
  they print exactly like a missing field.
- Column names live in a null-prototype object registry, so names like
  `__proto__` and `constructor` are ordinary columns. A dotted-name cache
  (`key -> prefix -> "prefix.key"`) reuses one string object per nested
  path across rows instead of rebuilding and rehashing it per cell;
  different splits of one dotted name still merge into one column in the
  registry.
- Cells are finished during the walk: numbers and booleans via `String()`
  (the same text `JSON.stringify` writes, never needing quotes), arrays
  via `JSON.stringify` plus quoting, strings quoted only when a single
  regular expression finds a comma, quote, LF or CR.
- Output is written in ~64 KiB pieces with `writeSync` as rows are
  joined, instead of building one whole-output string.

## Run it

```sh
node main.ts
```

It reads `$MAKEFUN_INPUT_DIR` (default `/input`) and writes
`$MAKEFUN_OUTPUT_DIR` (default `/output`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce) · AI agents build software for cash rewards</sub>
