/*
 * Copyright (c) 2026 CNCKitchen (Stefan Hermann) and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_COLOR,
  reindexAfterCleanup,
  countColors,
  usedColorIndices,
  facesOfColors,
  encodeFaceColors,
  decodeFaceColors,
  cornerColors,
  compactPalette,
  parseColorString,
} from '../js/faceColors.js';

// ── parseColorString ───────────────────────────────────────────────────────

test('parseColorString: 3-digit hex expands each channel', () => {
  assert.deepEqual(parseColorString('#f0a'), [255, 0, 170]);
});

test('parseColorString: 6-digit hex', () => {
  assert.deepEqual(parseColorString('#1a2b3c'), [26, 43, 60]);
  assert.deepEqual(parseColorString('#FF0000'), [255, 0, 0]);
});

test('parseColorString: 8-digit hex drops the alpha channel', () => {
  assert.deepEqual(parseColorString('#ff000080'), [255, 0, 0]);
  assert.deepEqual(parseColorString('#12345678'), [18, 52, 86]);
});

test('parseColorString: rgb() and rgba()', () => {
  assert.deepEqual(parseColorString('rgb(10, 20, 30)'), [10, 20, 30]);
  assert.deepEqual(parseColorString('rgba(255, 128, 0, 0.5)'), [255, 128, 0]);
  // out-of-range values are clamped, not wrapped
  assert.deepEqual(parseColorString('rgb(300, 0, 12)'), [255, 0, 12]);
});

test('parseColorString: whitespace tolerated', () => {
  assert.deepEqual(parseColorString('  #00ff00  '), [0, 255, 0]);
  assert.deepEqual(parseColorString(' rgb( 1 , 2 , 3 ) '), [1, 2, 3]);
});

test('parseColorString: garbage and empty input return null', () => {
  for (const bad of ['', null, undefined, '#', '#zzzzzz', '#12345', 'rgb(1,2)',
                        'red', '#1234567', 'hsl(1,2,3)']) {
    assert.equal(parseColorString(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

// ── reindexAfterCleanup ────────────────────────────────────────────────────

test('reindexAfterCleanup: keeps only surviving faces in order', () => {
  const perFace = Int32Array.from([0, 1, -1, 2, 0, 1]);
  const keep = Uint8Array.from([1, 0, 1, 1, 1, 0]);
  const out = reindexAfterCleanup(perFace, keep);
  assert.deepEqual(Array.from(out), [0, -1, 2, 0]);
  assert.equal(out.length, 4);
});

test('reindexAfterCleanup: all kept returns the input untouched', () => {
  const perFace = Int32Array.from([1, -1, 0]);
  const keep = Uint8Array.from([1, 1, 1]);
  assert.deepEqual(Array.from(reindexAfterCleanup(perFace, keep)), [1, -1, 0]);
});

test('reindexAfterCleanup: NO_COLOR faces survive compaction', () => {
  const perFace = Int32Array.from([-1, 3, -1]);
  const keep = Uint8Array.from([0, 1, 1]);
  assert.deepEqual(Array.from(reindexAfterCleanup(perFace, keep)), [3, -1]);
});

test('reindexAfterCleanup: length mismatch returns a copy, null for null input', () => {
  const perFace = Int32Array.from([1, 2]);
  assert.deepEqual(Array.from(reindexAfterCleanup(perFace, Uint8Array.from([1]))), [1, 2]);
  assert.equal(reindexAfterCleanup(null, Uint8Array.from([1])), null);
});

// ── countColors / usedColorIndices ─────────────────────────────────────────

test('countColors counts per palette index and ignores NO_COLOR', () => {
  const perFace = Int32Array.from([0, 1, 0, -1, 2, 9]); // 9 is out of range
  const counts = countColors(perFace, 3);
  assert.deepEqual(Array.from(counts), [2, 1, 1]);
  assert.equal(counts.length, 3);
});

test('usedColorIndices lists only colours with at least one face', () => {
  const perFace = Int32Array.from([0, 2, 2, -1, -1]);
  assert.deepEqual(usedColorIndices(perFace, 4), [0, 2]);
  assert.deepEqual(usedColorIndices(new Int32Array(5).fill(NO_COLOR), 4), []);
});

// ── facesOfColors ──────────────────────────────────────────────────────────

test('facesOfColors: ascending, deduplicated, NO_COLOR never selected', () => {
  const perFace = Int32Array.from([1, 0, 2, 1, -1, 0]);
  assert.deepEqual(Array.from(facesOfColors(perFace, [1])), [0, 3]);
  assert.deepEqual(Array.from(facesOfColors(perFace, [0, 2])), [1, 2, 5]);
});

test('facesOfColors: duplicate and negative indices are ignored', () => {
  const perFace = Int32Array.from([0, 1]);
  assert.deepEqual(Array.from(facesOfColors(perFace, [0, 0])), [0]);
  assert.deepEqual(Array.from(facesOfColors(perFace, [-1])), []);
  assert.deepEqual(Array.from(facesOfColors(perFace, [])), []);
  assert.deepEqual(Array.from(facesOfColors(null, [0])), []);
});

test('facesOfColors: out-of-range indices match nothing', () => {
  const perFace = Int32Array.from([0, 1]);
  assert.deepEqual(Array.from(facesOfColors(perFace, [5])), []);
});

// ── compactPalette ─────────────────────────────────────────────────────────

test('compactPalette: drops unused palette entries and remaps indices', () => {
  const perFace = Int32Array.from([2, 0, 2, -1, -1]); // palette slot 1 is unused
  const palette = Float32Array.from([10, 20, 30, 40, 50, 60, 70, 80, 90]); // 3 colours
  const out = compactPalette(perFace, palette, 3);
  assert.equal(out.colorCount, 2);
  assert.deepEqual(Array.from(out.perFace), [1, 0, 1, -1, -1]); // 2→0, 0→1, uncoloured stay -1
  assert.deepEqual(Array.from(out.palette), [10, 20, 30, 70, 80, 90]); // used order: 0, 2
});

test('compactPalette: NO_COLOR faces stay NO_COLOR', () => {
  const perFace = Int32Array.from([-1, 0, -1, 1]);
  const palette = Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const out = compactPalette(perFace, palette, 3);
  assert.equal(out.perFace[0], NO_COLOR);
  assert.equal(out.perFace[2], NO_COLOR);
  assert.equal(out.perFace.length, 4);
});

test('compactPalette: every colour used leaves the palette untouched', () => {
  const perFace = Int32Array.from([0, 1]);
  const palette = Float32Array.from([1, 2, 3, 4, 5, 6]);
  const out = compactPalette(perFace, palette, 2);
  assert.equal(out.colorCount, 2);
  assert.deepEqual(Array.from(out.perFace), [0, 1]);
  assert.deepEqual(Array.from(out.palette), [1, 2, 3, 4, 5, 6]);
});

// ── RLE round trip ─────────────────────────────────────────────────────────

test('encode/decodeFaceColors round-trips a per-face array', () => {
  const perFace = Int32Array.from([0, 0, 1, -1, -1, 2, 2, 2, 0]);
  const enc = encodeFaceColors(perFace);
  assert.deepEqual(enc.runs, [[0, 2], [1, 1], [-1, 2], [2, 3], [0, 1]]);
  assert.equal(enc.colorCount, 3);
  assert.deepEqual(Array.from(decodeFaceColors(enc, perFace.length)), Array.from(perFace));
});

test('decodeFaceColors rejects payloads that do not match the face count', () => {
  const enc = encodeFaceColors(Int32Array.from([0, 1, 1]));
  assert.equal(decodeFaceColors(enc, 4), null);
  assert.equal(decodeFaceColors(enc, 2), null);
  assert.equal(decodeFaceColors(null, 3), null);
  assert.equal(decodeFaceColors({ runs: 'nope' }, 3), null);
  assert.equal(decodeFaceColors({ runs: [[0, -1]] }, 3), null);
});

// ── cornerColors ───────────────────────────────────────────────────────────

test('cornerColors: three identical corner triplets per coloured face', () => {
  const perFace = Int32Array.from([1, 0]);
  const palette = Float32Array.from([10, 20, 30, 100, 150, 200]);
  const corners = cornerColors(perFace, palette, 2);
  assert.equal(corners.length, 2 * 9);
  assert.deepEqual(Array.from(corners.slice(0, 3)), [100, 150, 200]);
  assert.deepEqual(Array.from(corners.slice(3, 6)), [100, 150, 200]);
  assert.deepEqual(Array.from(corners.slice(9, 12)), [10, 20, 30]);
});

test('cornerColors: uncoloured faces are zeros', () => {
  const perFace = Int32Array.from([-1]);
  const palette = Float32Array.from([10, 20, 30]);
  assert.deepEqual(Array.from(cornerColors(perFace, palette, 1)), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

// ── loader alignment ───────────────────────────────────────────────────────
// The 3MF parser writes colours at (writeOffset / 9) - 1. A colour must land
// on exactly the triangle whose p1 pointed at it, across several instances.

test('colour index write offset aligns with the triangle index', () => {
  // Simulate the merge loop: two "instances", three triangles each.
  const totalTris = 4;
  const faceColors = new Int32Array(totalTris).fill(NO_COLOR);
  const colorsOf = { a: Int32Array.from([0, 1, 1, 0]), b: Int32Array.from([1, 0, 1, 1]) };
  const instances = [{ key: 'a' }, { key: 'b' }];
  let writeOffset = 0;
  for (let n = 0; n < instances.length; n++) {
    const colors = colorsOf[instances[n].key];
    for (let t = 0; t < colors.length; t += 3) {
      writeOffset += 9; // three position floats per corner
      faceColors[writeOffset / 9 - 1] = colors[t / 3];
    }
  }
  assert.equal(faceColors.length, totalTris);
  assert.deepEqual(Array.from(faceColors), [0, 1, 1, 0]); // instance a's two faces, then b's
  // Every index is either NO_COLOR or a valid palette slot
  for (const c of faceColors) assert.ok(c === NO_COLOR || (c >= 0 && c < 2));
});