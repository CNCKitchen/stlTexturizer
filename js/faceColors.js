/*
 * Copyright (c) 2026 CNCKitchen (Stefan Hermann) and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * faceColors.js — selecting faces by the colour their 3MF assigns them.
 *
 * A 3MF stores colour as `<basematerials>` (a palette per object) plus a
 * `p1`/`p2` material-id on every `<triangle>`. stlLoader.js expands that into
 * one flat `faceColorIdx` attribute on the loaded geometry: the palette index
 * per base triangle, or -1 when the triangle carries no colour. Everything
 * here is pure typed-array code on that index array — no THREE, no DOM — so
 * the Node tests and the export worker can use it too.
 *
 * Face indices are the base-mesh triangles. Because load-time cleanup drops
 * NaN and degenerate triangles, the index array has to be compacted in the
 * same order (reindexAfterCleanup) or every selection is shifted.
 */

/** Palette index of "no colour" / "not coloured in the source file". */
export const NO_COLOR = -1;

/**
 * Reindex a per-face colour array after triangles were removed from the mesh,
 * keeping only the surviving faces.
 *
 * @param {Int32Array|Array<number>} perFace  palette index per face (-1 = none)
 * @param {Uint8Array|Array<number>} keep     1 per original face when it survived
 * @returns {Int32Array} reindexed array, or null when nothing was dropped
 */
export function reindexAfterCleanup(perFace, keep) {
  if (!perFace || perFace.length !== keep.length) return perFace ? Int32Array.from(perFace) : null;
  let dropped = false;
  for (let i = 0; i < keep.length; i++) if (!keep[i]) { dropped = true; break; }
  if (!dropped) return perFace instanceof Int32Array ? perFace : Int32Array.from(perFace);
  const out = new Int32Array(keep.length);
  let w = 0;
  for (let i = 0; i < keep.length; i++) if (keep[i]) out[w++] = perFace[i];
  return out.slice(0, w);
}

/** How many faces carry each palette colour (index 0 → palette 0). */
export function countColors(perFace, colorCount) {
  const counts = new Int32Array(colorCount);
  if (!perFace) return counts;
  for (let i = 0; i < perFace.length; i++) {
    const c = perFace[i];
    if (c >= 0 && c < colorCount) counts[c]++;
  }
  return counts;
}

/** Palette colours that are actually used by at least one face. */
export function usedColorIndices(perFace, colorCount) {
  const counts = countColors(perFace, colorCount);
  const out = [];
  for (let c = 0; c < colorCount; c++) if (counts[c] > 0) out.push(c);
  return out;
}

/**
 * Every face index carrying one of `colorIndices`.
 * @returns {Int32Array} face indices (sorted ascending, duplicates removed)
 */
export function facesOfColors(perFace, colorIndices) {
  const out = [];
  if (!perFace || !colorIndices || !colorIndices.length) return new Int32Array(0);
  const want = new Uint8Array(perFace.length ? maxIndex(colorIndices) + 1 : 0);
  for (const c of colorIndices) if (c >= 0) want[c] = 1;
  for (let f = 0; f < perFace.length; f++) {
    const c = perFace[f];
    if (c >= 0 && c < want.length && want[c]) out.push(f);
  }
  return Int32Array.from(out);
}

function maxIndex(list) {
  let m = 0;
  for (const v of list) if (v > m) m = v;
  return m;
}

/**
 * Run-length encode a per-face colour index array. Slicers emit each object's
 * triangles contiguously, so a colour selection compresses to a handful of
 * runs — which is what makes it cheap enough to put in a project file.
 *
 * @returns {{colorCount:number, runs:Array<[number, number]>}} runs of [paletteIndex, length]
 */
export function encodeFaceColors(perFace) {
  const runs = [];
  if (!perFace || !perFace.length) return { colorCount: 0, runs };
  let cur = perFace[0];
  let n = 1;
  for (let i = 1; i < perFace.length; i++) {
    if (perFace[i] === cur) n++;
    else { runs.push([cur, n]); cur = perFace[i]; n = 1; }
  }
  runs.push([cur, n]);
  let colorCount = 0;
  for (const [c] of runs) if (c + 1 > colorCount) colorCount = c + 1;
  return { colorCount, runs };
}

/**
 * Inverse of encodeFaceColors. Returns null when the payload is malformed or
 * does not reconstruct `faceCount` entries, so a stale project file can never
 * paint a wrong subset of a differently-shaped model.
 */
export function decodeFaceColors(data, faceCount) {
  if (!data || !Array.isArray(data.runs)) return null;
  const total = data.runs.reduce((s, r) => s + (Array.isArray(r) ? r[1] : 0), 0);
  if (total !== faceCount) return null;
  const out = new Int32Array(faceCount);
  let w = 0;
  for (const r of data.runs) {
    if (!Array.isArray(r) || r.length !== 2) return null;
    const [c, n] = r;
    if (!Number.isInteger(n) || n < 0 || w + n > faceCount) return null;
    if (!Number.isInteger(c) || c < NO_COLOR) return null;
    for (let k = 0; k < n; k++) out[w++] = c;
  }
  return w === faceCount ? out : null;
}

/**
 * Per-corner colour triplet for a geometry from a per-face index array, the
 * layout the preview shader wants (3 floats per vertex, non-indexed).
 * Uncoloured faces get 0 so the shader can tell them apart (it multiplies by
 * the mask anyway).
 */
export function cornerColors(perFace, palette, colorCount) {
  const corners = perFace ? perFace.length * 3 : 0;
  const out = new Float32Array(corners * 3);
  if (!perFace || !palette) return out;
  for (let f = 0; f < perFace.length; f++) {
    const c = perFace[f];
    const o = f * 9;
    if (c < 0 || c >= colorCount) continue;
    const p = c * 3;
    const r = palette[p], g = palette[p + 1], b = palette[p + 2];
    out[o] = r;     out[o + 1] = g; out[o + 2] = b;
    out[o + 3] = r; out[o + 4] = g; out[o + 5] = b;
    out[o + 6] = r; out[o + 7] = g; out[o + 8] = b;
  }
  return out;
}

/**
 * Compact a palette to the colours in use, remapping every face's index.
 * Keeps the dropdown short when a slicer shipped hundreds of materials.
 * @returns {{perFace: Int32Array, palette: Float32Array, colorCount: number}}
 */
export function compactPalette(perFace, palette, colorCount) {
  const used = usedColorIndices(perFace, colorCount);
  if (used.length === colorCount) return { perFace, palette, colorCount };
  const remap = new Int32Array(colorCount).fill(NO_COLOR);
  const nextPalette = new Float32Array(used.length * 3);
  used.forEach((c, i) => {
    remap[c] = i;
    nextPalette[i * 3]     = palette[c * 3];
    nextPalette[i * 3 + 1] = palette[c * 3 + 1];
    nextPalette[i * 3 + 2] = palette[c * 3 + 2];
  });
  const out = new Int32Array(perFace.length);
  for (let f = 0; f < perFace.length; f++) {
    const c = perFace[f];
    out[f] = c >= 0 && c < colorCount ? remap[c] : NO_COLOR;
  }
  return { perFace: out, palette: nextPalette, colorCount: used.length };
}

/** Parse a 3MF colour attribute ("#rrggbb", "rgba(...)" or a bare hex). */
export function parseColorString(str) {
  if (!str) return null;
  const s = String(str).trim();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    else if (h.length === 8) h = h.slice(0, 6); // 3MF #RRGGBBAA: alpha is ignored
    const v = parseInt(h, 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const rgba = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgba) {
    const cl = (x) => Math.max(0, Math.min(255, Math.round(Number(x))));
    return [cl(rgba[1]), cl(rgba[2]), cl(rgba[3])];
  }
  return null;
}