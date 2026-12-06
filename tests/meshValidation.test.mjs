/*
 * Copyright (c) 2026 CNCKitchen (Stefan Hermann) and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// Advanced mesh checks (js/meshValidation.js): the triangle-triangle intersection test.
// Run: node --test tests/meshValidation.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runExpensiveDiagnostics } from '../js/meshValidation.js';

const token = { get: () => 0 };

/** Intersecting pairs the advanced check reports for a list of triangles (each 3 corners). */
async function intersections(tris, { scale = 1, shift = [0, 0, 0] } = {}) {
  const array = new Float32Array(tris.flat().flatMap(([x, y, z]) =>
    [x * scale + shift[0], y * scale + shift[1], z * scale + shift[2]]));
  const r = await runExpensiveDiagnostics({ attributes: { position: { array } } }, token);
  return r.intersectingPairs;
}

// Issue #160: B stands upright next to A's long edge. Their boxes overlap and each
// straddles the other's plane, but B's foot is 0.07 outside A. On triangles this
// small the old fixed tolerance was larger than every projection, so no axis could
// separate them.
const A = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
const B_BESIDE = [[0.7, 0.4, -0.5], [0.7, 0.4, 0.5], [0.7, 0.8, 0]];
// The same upright triangle moved over A: it now cuts through it.
const B_THROUGH = [[0.3, 0.2, -0.5], [0.3, 0.2, 0.5], [0.3, 0.6, 0]];

const SIZES = [1e-3, 1, 100];
const SHIFTS = [[0, 0, 0], [150, -80, 40]];

test('separate triangles are not reported at any size or place (#160)', async () => {
  for (const scale of SIZES) {
    for (const shift of SHIFTS) {
      // Far from the origin, float32 cannot hold a 0.001 mm triangle
      if (scale < 1 && shift[0] !== 0) continue;
      assert.equal(await intersections([A, B_BESIDE], { scale, shift }), 0, `size ${scale}, at ${shift}`);
    }
  }
});

test('crossing triangles are reported at any size or place', async () => {
  for (const scale of SIZES) {
    for (const shift of SHIFTS) {
      if (scale < 1 && shift[0] !== 0) continue;
      assert.equal(await intersections([A, B_THROUGH], { scale, shift }), 1, `size ${scale}, at ${shift}`);
    }
  }
});

test('a needle next to a small triangle is not reported', async () => {
  // 60 long, 0.001 wide: its normal and edge cross products are tiny.
  const needle = [[0, 0, 0], [60, 0, 0], [60, 0.001, 0]];
  const beside = [[30, 0.01, -0.01], [30, 0.01, 0.01], [30, 0.03, 0]];
  const through = [[30, -0.01, -0.01], [30, -0.01, 0.01], [30, 0.01, 0]];
  assert.equal(await intersections([needle, beside]), 0);
  assert.equal(await intersections([needle, through]), 1);
});

test('touching and coplanar triangles are not reported', async () => {
  const coplanarOverlap = [[0.2, 0.2, 0], [1.2, 0.2, 0], [0.2, 1.2, 0]];
  const restingOnA = [[0.2, 0.2, 0], [0.4, 0.2, 0], [0.3, 0.3, 1]];
  assert.equal(await intersections([A, coplanarOverlap]), 0);
  assert.equal(await intersections([A, restingOnA]), 0);
});
