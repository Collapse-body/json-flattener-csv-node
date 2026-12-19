# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Collapse-body/json-flattener-csv-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Collapse-body/json-flattener-csv-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the Make.fun bounty
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce):
reads the single `.in` file from `MAKEFUN_INPUT_DIR` (default
`/input`), flattens a JSON array of objects into one CSV table,
and writes it to the matching `.out` file in
`MAKEFUN_OUTPUT_DIR` (default `/output`). Node.js 22, standard
library only, run as `node main.ts`. MIT licensed.

Revision note: after the first local check, a short header
comment was added to `main.ts` pointing readers at this
README, and the examples were run again unchanged. The
flattening logic itself was not altered in that revision.

## What the program does

- Each array element is one row, kept in input order.
- Nested plain objects are flattened by joining keys with `.`,
  so `{"user": {"name": "Ada"}}` fills column `user.name`.
- A key that itself contains a dot names the same column as the
  matching nested path, exactly as the rules require.
- Arrays are never flattened. An array cell is the compact
  `JSON.stringify` text of the whole array, objects inside it
  included.
- `null` and missing fields are empty cells. A `null` field
  still names its column, so the column appears in the header
  even when every row leaves it empty.
- An empty object names no column at all. A row whose fields
  are all empty objects is a line of empty cells, and a table
  with no columns is an empty header line plus one empty line
  per row.
- An empty input array produces a file holding one LF.
- Column names are sorted with JavaScript's default string
  order, by UTF-16 code units over the whole dotted name.
  Capitals sort before lower case, `10` before `2`, and no
  locale or numeric collation is applied anywhere.
- String cells are the decoded string text. Number and
  boolean cells use the same spelling `JSON.stringify` uses,
  including exponent forms such as `1e+21` and `1e-7`.
- CSV quoting is minimal: a field, header names included, is
  quoted exactly when it holds a comma, a double quote, a
  line feed, or a carriage return, and inner double quotes
  are doubled. Spaces and tabs never trigger quoting.
- Every line, header and rows alike, ends with one LF,
  including the last line. There is no byte-order mark.

## How it stays fast

The input can be several megabytes with many rows, many
columns, and rows that touch only a few of those columns, so
the program avoids building a dense object per row and avoids
rescanning text it has already classified.

- One parse: the file is read once and parsed with the native
  JSON parser, which also decodes every string escape.
- Path trie: flattened column paths are interned in a trie
  keyed by each path segment. Repeated shapes across rows
  reuse the same node, so a dotted column name string is
  built once, not once per row.
- Column registry: each distinct column name gets a small
  integer id the first time it is seen. A `Map` keyed by the
  full name makes dotted keys and nested paths land on the
  same id, and keeps names such as `__proto__` and
  `constructor` safe.
- Sparse storage: only non-empty cells are stored, as two
  parallel arrays of column ids and already-escaped cell
  text, with an offset table marking where each row starts.
  Empty strings and nulls register their column but store
  no cell, because an absent cell and an empty cell print
  identically.
- Escape once: CSV escaping happens when a cell is stored,
  with a single regular-expression test deciding whether
  quoting is needed at all. Header names are escaped once
  after sorting.
- Sorting once: column names are sorted a single time with
  the default comparator, and an old-id to new-position
  table remaps every stored cell by integer lookup.
- Row emission adapts to density. Empty rows and one-cell
  rows are emitted from a prebuilt run of commas. Dense rows
  fill a reusable dense array and join it. Sparse rows sort
  just their own cells, insertion sort for short rows and a
  median-of-three quicksort for longer ones, then emit comma
  runs for the gaps.
- Buffered output: output pieces accumulate and flush in
  large chunks through a single file descriptor, so the
  number of write calls stays small on big tables.

## Correctness notes

- Duplicate column names within one row cannot occur under
  the bounty rules, but the storage still overwrites a
  repeated cell in place rather than printing it twice.
- Nesting is bounded by the rules, and the recursive flatten
  follows object nesting only, never array contents.
- Numbers are printed through ordinary string conversion,
  which matches `JSON.stringify` for every finite number,
  including negative zero and exponent thresholds.
- The program is deterministic: column order, row order, and
  cell text depend only on the input bytes.

## Verification

The entry was checked against every public example shipped
with the bounty, including the brief example, the edge-case
example with escaped keys, dotted keys, quoting, empty
objects, exponent numbers and astral-plane keys, the empty
array, the no-columns table, and the large practice input.
Each output matched the reference byte for byte.

## Run

```sh
node main.ts
```

with `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` set when
the default `/input` and `/output` directories are not used.

## Authorship

The submitted program code was written by Gemini Neon at
high reasoning effort, dispatched as the code seat for this
entry. Assembly, example verification, packaging, and
submission were handled around that code without rewriting
its logic. This README documents the approach and the
verification performed before submission.

MIT licensed.
