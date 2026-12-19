// Flatten a JSON array of objects into dotted-column CSV.
// Reads the one .in file in MAKEFUN_INPUT_DIR (default /input) and writes
// the matching .out file in MAKEFUN_OUTPUT_DIR (default /output).
import { readdirSync, readFileSync, openSync, writeSync, closeSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let name;
let first;
for (const entry of readdirSync(inDir)) {
  if (first === undefined) first = entry;
  if (entry.endsWith('.in')) { name = entry; break; }
}
if (name === undefined) name = first;

// JSON.parse of the raw Buffer decodes it as UTF-8 itself.
const rows = JSON.parse(readFileSync(inDir + '/' + name));

// Column registry: dotted name -> provisional (first-seen) index. A
// null-prototype object keeps names like __proto__ and constructor safe.
const colIndex = Object.create(null);
const colNames = [];

// Dotted-name cache: key -> prefix -> "prefix.key". The same nested path
// recurs in row after row; reusing one string object per path avoids
// rebuilding and rehashing the dotted name for every cell. Different
// splits of one dotted name ({"a.b":{c}} vs {"a":{"b.c"}}) cache separate
// strings with equal text, and the registry still merges them into one
// column.
const nameCache = Object.create(null);

// Every non-empty cell of every row, in row order: parallel arrays of
// provisional column index and finished CSV field text. rowStart[r] is
// where row r's cells begin. Empty cells (null, "") register their column
// but store nothing, since they print exactly like a missing field.
const cellCol = [];
const cellText = [];
const rowStart = new Array(rows.length + 1);

const NEEDS_QUOTE = /[",\n\r]/;

function register(colName) {
  let idx = colIndex[colName];
  if (idx === undefined) {
    idx = colNames.length;
    colIndex[colName] = idx;
    colNames.push(colName);
  }
  return idx;
}

function store(colName, text) {
  cellCol.push(register(colName));
  cellText.push(text);
}

// CSV-quote a string field: quote exactly when it holds a comma, a double
// quote, LF or CR, doubling inner quotes.
function quoteString(s) {
  if (!NEEDS_QUOTE.test(s)) return s;
  if (s.includes('"')) return '"' + s.replaceAll('"', '""') + '"';
  return '"' + s + '"';
}

// CSV-quote a JSON.stringify(array) field. That text never holds a literal
// LF or CR (they are escaped), so only quotes and commas can force quoting.
function quoteArray(s) {
  if (s.includes('"')) return '"' + s.replaceAll('"', '""') + '"';
  if (s.includes(',')) return '"' + s + '"';
  return s;
}

function walk(obj, prefix) {
  for (const key in obj) {
    const value = obj[key];
    let colName;
    if (prefix === '') {
      colName = key;
    } else {
      let byPrefix = nameCache[key];
      if (byPrefix === undefined) {
        byPrefix = Object.create(null);
        nameCache[key] = byPrefix;
      }
      colName = byPrefix[prefix];
      if (colName === undefined) {
        colName = prefix + '.' + key;
        byPrefix[prefix] = colName;
      }
    }
    if (value !== null && typeof value === 'object') {
      if (Array.isArray(value)) store(colName, quoteArray(JSON.stringify(value)));
      else walk(value, colName);
    } else if (typeof value === 'string') {
      if (value === '') register(colName);
      else store(colName, quoteString(value));
    } else if (value === null) {
      register(colName);
    } else {
      // Number or boolean: String() writes exactly what JSON.stringify
      // writes, and the text never needs CSV quoting.
      store(colName, String(value));
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  rowStart[r] = cellCol.length;
  walk(rows[r], '');
}
rowStart[rows.length] = cellCol.length;

// Sort column names in JavaScript's default string order (UTF-16 code
// units) and build perm[provisional index] = sorted position.
const sorted = colNames.slice().sort();
const ncols = sorted.length;
const perm = new Array(ncols);
const header = new Array(ncols);
for (let i = 0; i < ncols; i++) {
  perm[colIndex[sorted[i]]] = i;
  header[i] = quoteString(sorted[i]);
}

// Emit the header, then each row as a filled line array joined with
// commas, writing in ~64 KiB pieces.
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
const fd = openSync(outDir + '/' + outName, 'w');
let buf = header.join(',') + '\n';
const line = new Array(ncols);
for (let r = 0; r < rows.length; r++) {
  line.fill('');
  for (let j = rowStart[r], end = rowStart[r + 1]; j < end; j++) {
    line[perm[cellCol[j]]] = cellText[j];
  }
  buf += line.join(',') + '\n';
  if (buf.length > 65536) {
    writeSync(fd, buf);
    buf = '';
  }
}
if (buf !== '') writeSync(fd, buf);
closeSync(fd);
