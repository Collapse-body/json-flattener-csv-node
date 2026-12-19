// Nested JSON to dotted-column CSV, Node 22 standard library only.
// Reads the single .in file, writes the matching .out file.
// Column order is JavaScript default string order; see README.md.
import {
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

const NEEDS_QUOTE_RE = /[",\n\r]/;

function escapeCsv(s) {
  if (!NEEDS_QUOTE_RE.test(s)) return s;
  if (s.indexOf('"') === -1) return '"' + s + '"';
  return '"' + s.replaceAll('"', '""') + '"';
}

const qStack = new Int32Array(128);

function sortSlice(cols, vals, lo, hi) {
  let top = 0;
  qStack[top++] = lo;
  qStack[top++] = hi;
  while (top > 0) {
    let r = qStack[--top];
    let l = qStack[--top];
    while (r - l > 24) {
      const m = (l + r) >>> 1;
      if (cols[m] < cols[l]) {
        const tc = cols[l]; cols[l] = cols[m]; cols[m] = tc;
        const tv = vals[l]; vals[l] = vals[m]; vals[m] = tv;
      }
      if (cols[r] < cols[l]) {
        const tc = cols[l]; cols[l] = cols[r]; cols[r] = tc;
        const tv = vals[l]; vals[l] = vals[r]; vals[r] = tv;
      }
      if (cols[r] < cols[m]) {
        const tc = cols[m]; cols[m] = cols[r]; cols[r] = tc;
        const tv = vals[m]; vals[m] = vals[r]; vals[r] = tv;
      }
      const pivot = cols[m];
      let i = l - 1;
      let j = r + 1;
      for (;;) {
        do { i++; } while (cols[i] < pivot);
        do { j--; } while (cols[j] > pivot);
        if (i >= j) break;
        const tc = cols[i]; cols[i] = cols[j]; cols[j] = tc;
        const tv = vals[i]; vals[i] = vals[j]; vals[j] = tv;
      }
      if (j - l < r - (j + 1)) {
        qStack[top++] = j + 1;
        qStack[top++] = r;
        r = j;
      } else {
        qStack[top++] = l;
        qStack[top++] = j;
        l = j + 1;
      }
    }
    for (let i = l + 1; i <= r; i++) {
      const c = cols[i];
      const v = vals[i];
      let j = i - 1;
      while (j >= l && cols[j] > c) {
        cols[j + 1] = cols[j];
        vals[j + 1] = vals[j];
        j--;
      }
      cols[j + 1] = c;
      vals[j + 1] = v;
    }
  }
}

function main() {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const inFileName = readdirSync(inputDir).find((f) => f.endsWith(".in"));
  if (!inFileName) {
    throw new Error(`No .in file found in ${inputDir}`);
  }
  const inPath = join(inputDir, inFileName);
  const outPath = join(outputDir, inFileName.slice(0, -3) + ".out");
  mkdirSync(outputDir, { recursive: true });

  const rows = JSON.parse(readFileSync(inPath, "utf8"));
  const numRows = rows.length;
  if (numRows === 0) {
    writeFileSync(outPath, "\n");
    return;
  }

  const colMap = new Map();
  const colNames = [];
  const lastSeenRow = [];
  const lastSeenIdx = [];
  const allCols = [];
  const allVals = [];
  const rowOffsets = new Int32Array(numRows + 1);
  const root = { name: null, colId: -1, children: new Map() };

  function registerCol(node) {
    const name = node.name;
    let id = colMap.get(name);
    if (id === undefined) {
      id = colNames.length;
      colNames.push(name);
      colMap.set(name, id);
      lastSeenRow.push(-1);
      lastSeenIdx.push(0);
    }
    node.colId = id;
    return id;
  }

  function flatten(obj, node, rowIdx) {
    let children = node.children;
    for (const k in obj) {
      if (children === null) {
        children = new Map();
        node.children = children;
      }
      let child = children.get(k);
      if (child === undefined) {
        const name = node.name === null ? k : node.name + "." + k;
        child = { name, colId: -1, children: null };
        children.set(k, child);
      }
      const v = obj[k];
      if (v === null) {
        let colId = child.colId;
        if (colId === -1) colId = registerCol(child);
        if (lastSeenRow[colId] === rowIdx) {
          allVals[lastSeenIdx[colId]] = "";
        }
      } else if (typeof v === "object") {
        if (Array.isArray(v)) {
          let colId = child.colId;
          if (colId === -1) colId = registerCol(child);
          const s = escapeCsv(JSON.stringify(v));
          if (lastSeenRow[colId] === rowIdx) {
            allVals[lastSeenIdx[colId]] = s;
          } else {
            lastSeenRow[colId] = rowIdx;
            lastSeenIdx[colId] = allCols.length;
            allCols.push(colId);
            allVals.push(s);
          }
        } else {
          flatten(v, child, rowIdx);
        }
      } else {
        let colId = child.colId;
        if (colId === -1) colId = registerCol(child);
        let s;
        if (typeof v === "string") {
          if (v.length === 0) {
            if (lastSeenRow[colId] === rowIdx) {
              allVals[lastSeenIdx[colId]] = "";
            }
            continue;
          }
          s = escapeCsv(v);
        } else if (typeof v === "boolean") {
          s = v ? "true" : "false";
        } else {
          s = "" + v;
        }
        if (lastSeenRow[colId] === rowIdx) {
          allVals[lastSeenIdx[colId]] = s;
        } else {
          lastSeenRow[colId] = rowIdx;
          lastSeenIdx[colId] = allCols.length;
          allCols.push(colId);
          allVals.push(s);
        }
      }
    }
  }

  for (let r = 0; r < numRows; r++) {
    const row = rows[r];
    if (row !== null && typeof row === "object") {
      flatten(row, root, r);
    }
    rowOffsets[r + 1] = allCols.length;
  }

  const numCols = colNames.length;
  if (numCols === 0) {
    writeFileSync(outPath, "\n".repeat(numRows + 1));
    return;
  }

  const sortedNames = colNames.slice().sort();
  const oldToNew = new Int32Array(numCols);
  const escapedHeaders = new Array(numCols);
  for (let i = 0; i < numCols; i++) {
    const name = sortedNames[i];
    oldToNew[colMap.get(name)] = i;
    escapedHeaders[i] = escapeCsv(name);
  }

  const COMMAS = numCols > 1 ? ",".repeat(numCols - 1) : "";
  const lastCol = numCols - 1;
  let denseVals = null;

  const fd = openSync(outPath, "w");
  const outParts = [];
  let outLen = 0;
  const FLUSH_LEN = 262144;
  const FLUSH_PARTS = 16384;

  function pushPart(s) {
    outParts.push(s);
    outLen += s.length;
  }

  function maybeFlush() {
    if (outLen >= FLUSH_LEN || outParts.length >= FLUSH_PARTS) {
      writeSync(fd, outParts.join(""));
      outParts.length = 0;
      outLen = 0;
    }
  }

  try {
    pushPart(escapedHeaders.join(","));
    pushPart("\n");
    maybeFlush();

    for (let r = 0; r < numRows; r++) {
      const start = rowOffsets[r];
      const end = rowOffsets[r + 1];
      const k = end - start;

      if (k === 0) {
        if (lastCol > 0) pushPart(COMMAS);
        pushPart("\n");
      } else if (k === 1) {
        const pos = oldToNew[allCols[start]];
        if (pos > 0) pushPart(pos === 1 ? "," : COMMAS.slice(0, pos));
        pushPart(allVals[start]);
        const rem = lastCol - pos;
        if (rem > 0) pushPart(rem === 1 ? "," : COMMAS.slice(0, rem));
        pushPart("\n");
      } else if (k * 6 >= numCols) {
        if (denseVals === null) denseVals = new Array(numCols).fill("");
        for (let i = start; i < end; i++) {
          const pos = oldToNew[allCols[i]];
          allCols[i] = pos;
          denseVals[pos] = allVals[i];
        }
        pushPart(denseVals.join(","));
        pushPart("\n");
        for (let i = start; i < end; i++) {
          denseVals[allCols[i]] = "";
        }
      } else {
        for (let i = start; i < end; i++) {
          allCols[i] = oldToNew[allCols[i]];
        }
        if (k <= 24) {
          for (let i = start + 1; i < end; i++) {
            const c = allCols[i];
            const v = allVals[i];
            let j = i - 1;
            while (j >= start && allCols[j] > c) {
              allCols[j + 1] = allCols[j];
              allVals[j + 1] = allVals[j];
              j--;
            }
            allCols[j + 1] = c;
            allVals[j + 1] = v;
          }
        } else {
          sortSlice(allCols, allVals, start, end - 1);
        }
        let prev = 0;
        for (let i = start; i < end; i++) {
          const pos = allCols[i];
          const gap = pos - prev;
          if (gap > 0) pushPart(gap === 1 ? "," : COMMAS.slice(0, gap));
          pushPart(allVals[i]);
          prev = pos;
        }
        const rem = lastCol - prev;
        if (rem > 0) pushPart(rem === 1 ? "," : COMMAS.slice(0, rem));
        pushPart("\n");
      }

      maybeFlush();
    }

    if (outParts.length > 0) {
      writeSync(fd, outParts.join(""));
    }
  } finally {
    closeSync(fd);
  }
}

main();
