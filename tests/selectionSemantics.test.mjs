import test from 'node:test';
import assert from 'node:assert/strict';
import { PaintTree } from '../js/paintTree.js';

// Build a minimal paint tree on a simple 2-triangle quad (two base faces).
function makeTree() {
  // Two triangles forming a quad in the XY plane, non-indexed.
  const positions = new Float32Array([
    0, 0, 0,  1, 0, 0,  1, 1, 0,   // face 0
    0, 0, 0,  1, 1, 0,  0, 1, 0,   // face 1
  ]);
  // Weld vertices: face 0 uses v0,v1,v2; face 1 uses v0,v2,v3.
  const vertId = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const vertCount = 4;
  const adjacency = [[{ neighbor: 1 }], [{ neighbor: 0 }]];
  const faceNormals = new Float32Array([0, 0, 1, 0, 0, 1]);
  const tree = new PaintTree({ positions, vertId, vertCount, adjacency, faceNormals });
  tree.addLayer('L0');
  return tree;
}

test('baseFaceUntextured: empty selection → all faces untextured', () => {
  const tree = makeTree();
  const slot = tree.layerSlot('L0');
  const hard = tree.baseFaceUntextured(slot);
  assert.ok(hard, 'should return flags (not null)');
  assert.equal(hard[0], 1, 'face 0 untextured');
  assert.equal(hard[1], 1, 'face 1 untextured');
});

test('baseFaceUntextured: painted face → textured (not untextured)', () => {
  const tree = makeTree();
  const slot = tree.layerSlot('L0');
  tree.paintFaces(slot, [0], false);   // select face 0
  const hard = tree.baseFaceUntextured(slot);
  assert.ok(hard, 'face 1 still untextured → returns flags');
  assert.equal(hard[0], 0, 'face 0 is selected → textured, not untextured');
  assert.equal(hard[1], 1, 'face 1 unselected → untextured');
});

test('baseFaceUntextured: erase removes face from selection', () => {
  const tree = makeTree();
  const slot = tree.layerSlot('L0');
  tree.paintFaces(slot, [0, 1], false);   // select both
  tree.paintFaces(slot, [0], true);       // remove face 0 (Remove mode)
  const hard = tree.baseFaceUntextured(slot);
  assert.ok(hard);
  assert.equal(hard[0], 1, 'face 0 removed → untextured again');
  assert.equal(hard[1], 0, 'face 1 still selected → textured');
});

test('baseFaceUntextured: all selected → null (nothing to skip)', () => {
  const tree = makeTree();
  const slot = tree.layerSlot('L0');
  tree.paintFaces(slot, [0, 1], false);
  const hard = tree.baseFaceUntextured(slot);
  assert.equal(hard, null, 'every face textured → null');
});

test('persistent selection: paint state survives mode concept', () => {
  const tree = makeTree();
  const slot = tree.layerSlot('L0');
  // Add mode: select face 0
  tree.paintFaces(slot, [0], false);
  let { paint, hard } = tree.basePaint(slot);
  assert.equal(paint[0], 1, 'face 0 corner 0 painted');
  // "Remove mode" would erase face 0
  tree.paintFaces(slot, [0], true);
  ({ paint, hard } = tree.basePaint(slot));
  assert.equal(paint[0], 0, 'face 0 corner 0 erased');
});
