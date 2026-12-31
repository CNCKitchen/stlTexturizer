import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angleFromCanvasDelta,
  collectAngleFaces,
  collectXYAngleFaces,
  xyDialCanvasAngle,
  xyAngleFromCanvasDelta,
  xyWedgeMiddleAngle,
  xyAngleInArrowBand,
  rotateXYWedge,
  snapXYWedge,
  xyNormalAngle,
  xyNormalMatchesWedge,
  normalizeXYAngle,
  stepXYAngle,
  normalizeXYWedge,
  xyWedgeArc,
  dialCanvasAngle,
  rotateHandleWedge,
  snapWedge,
  wedgeMiddleAngle,
  normalizeAngle,
  normalizeSignedAngle,
  clockwiseArc,
  wedgeContainsAngle,
  polarAngleMatchesWedge,
  normalMatchesWedge,
  HANDLE_SNAP_THRESHOLD,
  ARROW_SNAP_THRESHOLD,
  snapHandleToNotch,
  snapArrowToNotch,
  mirrorAngle,
  clampHandleAngle,
  orderedHandleWedge,
  arrowGrabBand,
  angleInArrowBand,
  HANDLE_MIN_ANGLE,
  HANDLE_MAX_ANGLE,
  DIAL_START_ANGLE,
  DIAL_VISIBLE_ARC,
  DIAL_CUTOUT_ANGLE,
} from '../js/angleSelection.js';

test('angle normalization and clockwise arcs handle wraparound', () => {
  assert.equal(normalizeAngle(-60), 300);
  assert.equal(clockwiseArc(300, 66), 126);
  assert.equal(clockwiseArc(255, 105), 210);
  assert.ok(wedgeContainsAngle(300, 66, 0));
  assert.ok(!wedgeContainsAngle(300, 66, 180));
});

test('300°–66° with its arrow at North selects the top (+Z) faces', () => {
  assert.ok(normalMatchesWedge(300, 66, 0, 0, 1));
  assert.ok(!normalMatchesWedge(300, 66, 1, 0, 0));
  assert.ok(!normalMatchesWedge(300, 66, 0, 0, -1));
});

test('East and West both select the same vertical surfaces', () => {
  const eastWedge = normalMatchesWedge(45, 135, 1, 0, 0);
  const westWedge = normalMatchesWedge(225, 315, 1, 0, 0);
  assert.ok(eastWedge);
  assert.ok(westWedge);
  assert.equal(eastWedge, westWedge);
});

test('the default 90° wedge covers vertical faces, not top or bottom faces', () => {
  assert.ok(normalMatchesWedge(45, 135, 1, 0, 0));
  assert.ok(!normalMatchesWedge(45, 135, 0, 0, 1));
  assert.ok(!normalMatchesWedge(45, 135, 0, 0, -1));
});

test('South selects downward-facing faces', () => {
  assert.ok(normalMatchesWedge(135, 225, 0, 0, -1));
  assert.ok(!normalMatchesWedge(135, 225, 0, 0, 1));
});

test('polar angles use both signed representations', () => {
  assert.ok(polarAngleMatchesWedge(45, 135, 90));
  assert.ok(polarAngleMatchesWedge(225, 315, 90));
  assert.ok(!polarAngleMatchesWedge(300, 66, 90));
});

test('handle snapping requires a close approach', () => {
  assert.equal(HANDLE_SNAP_THRESHOLD, 5);
  assert.equal(snapHandleToNotch(10), 10);
  assert.equal(snapHandleToNotch(5), 0);
  assert.equal(snapHandleToNotch(272), -90);
});

test('arrow snapping is stronger and preserves the wedge span', () => {
  assert.equal(ARROW_SNAP_THRESHOLD, 20);
  const snapped = snapArrowToNotch(35, 125); // middle 80° → East 90°
  assert.equal(snapped.inner, 45);
  assert.equal(snapped.outer, 135);
  assert.equal(clockwiseArc(snapped.inner, snapped.outer), 90);
  const noSnap = snapArrowToNotch(35, 125, 5);
  assert.equal(noSnap.inner, 35);
  assert.equal(noSnap.outer, 125);
});

test('arrow snapping handles wraparound', () => {
  const snapped = snapArrowToNotch(250, 100); // middle 355° → North 0°
  assert.equal(normalizeAngle(snapped.inner), 255);
  assert.equal(normalizeAngle(snapped.outer), 105);
  assert.equal(clockwiseArc(snapped.inner, snapped.outer), 210);
});

test('manual angle normalization does not snap to cardinal notches', () => {
  assert.equal(normalizeSignedAngle(5), 5);
  assert.equal(normalizeSignedAngle(272), -88);
  assert.equal(normalizeSignedAngle(255), -105);
  assert.equal(normalizeSignedAngle(Math.round(5.5)), 6);
});

test('western manual angles mirror and pointer handles stay in range', () => {
  assert.equal(HANDLE_MIN_ANGLE, 0);
  assert.equal(HANDLE_MAX_ANGLE, 180);
  assert.equal(DIAL_VISIBLE_ARC, 220);
  assert.equal(DIAL_CUTOUT_ANGLE, 140);
  assert.equal(mirrorAngle(180), 180);
  assert.equal(mirrorAngle(270), 90);
  assert.equal(mirrorAngle(300), 60);
  assert.equal(mirrorAngle(360), 0);
  assert.equal(clampHandleAngle(90), 90);
  assert.equal(clampHandleAngle(200), 180);
  assert.equal(clampHandleAngle(300), 0);
  assert.deepEqual(orderedHandleWedge(180, 135), { inner: 135, outer: 180 });
  assert.deepEqual(orderedHandleWedge(270, 300), { inner: 60, outer: 90 });
});

test('arrow grab band is the middle two-thirds of the wedge span', () => {
  assert.equal(DIAL_START_ANGLE, 340);
  const band = arrowGrabBand(45, 135);
  assert.equal(band.start, 60);
  assert.equal(band.width, 60);
  assert.ok(angleInArrowBand(90, 45, 135));
  assert.ok(!angleInArrowBand(45, 45, 135));
  assert.ok(!angleInArrowBand(135, 45, 135));
  assert.ok(angleInArrowBand(60, 45, 135));
  assert.ok(angleInArrowBand(120, 45, 135));
  assert.ok(!angleInArrowBand(59, 45, 135));
  assert.ok(!angleInArrowBand(121, 45, 135));
});

test('canvas pointer angles use compass coordinates', () => {
  assert.equal(angleFromCanvasDelta(0, -1), 0);
  assert.equal(angleFromCanvasDelta(1, 0), 90);
  assert.equal(angleFromCanvasDelta(0, 1), 180);
  assert.equal(angleFromCanvasDelta(-1, 0), 270);
});

test('canvas conversion normalizes negative and wrapped angles', () => {
  assert.equal(dialCanvasAngle(-45), dialCanvasAngle(315));
  assert.equal(dialCanvasAngle(405), dialCanvasAngle(45));
  assert.equal(dialCanvasAngle(mirrorAngle(-45)), dialCanvasAngle(45));
});

test('wedge middle follows the ordered visible wedge', () => {
  assert.equal(wedgeMiddleAngle(45, 135), 90);
  assert.equal(wedgeMiddleAngle(135, 45), 90);
});

test('whole-wedge rotation stops at the handle boundaries', () => {
  assert.deepEqual(rotateHandleWedge(10, 20, -20), { inner: 0, outer: 10 });
  assert.deepEqual(rotateHandleWedge(170, 170, 20), { inner: 180, outer: 180 });
});

test('handle snapping keeps the other handle and clamps the result', () => {
  assert.deepEqual(snapWedge(2, 178, 'inner'), { inner: 0, outer: 178 });
  assert.deepEqual(snapWedge(45, 135, 'arrow'), { inner: 45, outer: 135 });
});

test('face collection uses face normals and skips degenerate triangles', () => {
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0, // normal +Z
    0, 0, 0, 1, 0, 0, 0, 0, 1, // normal -Y, polar angle 90°
    0, 0, 0, 0, 0, 0, 0, 0, 0, // degenerate
  ]);
  assert.deepEqual(collectAngleFaces(positions, 0, 90), [0, 1]);
  assert.deepEqual(collectAngleFaces(positions, 90, 0), [0, 1]);
  assert.deepEqual(collectAngleFaces(positions, 90, 180), [1]);
});


test('the default side-face wedge collects vertical faces and excludes caps', () => {
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0,   // top: normal +Z
    0, 0, 0, 1, 0, 0, 1, -1, 0,  // bottom: normal -Z
    0, 0, 0, 0, 1, 0, 0, 0, 1,   // side: normal +X, polar angle 90°
    0, 0, 0, 0, 0, 0, 0, 0, 0,   // degenerate
  ]);
  assert.deepEqual(collectAngleFaces(positions, 45, 135), [2]);
});


test('manual angle normalization preserves fractional degrees', () => {
  assert.equal(normalizeAngle(12.5), 12.5);
  assert.equal(mirrorAngle(45.5), 45.5);
  assert.equal(normalizeXYAngle(12.5), 12.5);
});

test('XY stepping wraps at the full-circle boundaries', () => {
  assert.equal(stepXYAngle(0, -1), 359);
  assert.equal(stepXYAngle(360, -1), 359);
  assert.equal(stepXYAngle(360, 1), 1);
  assert.equal(stepXYAngle(359, 1), 360);
  assert.equal(stepXYAngle(0.5, -1), 359.5);
});

test('XY pointer angles use mathematical coordinates with global X at zero', () => {
  assert.equal(xyAngleFromCanvasDelta(1, 0), 0);
  assert.equal(xyAngleFromCanvasDelta(0, -1), 90);
  assert.equal(xyAngleFromCanvasDelta(-1, 0), 180);
  assert.equal(xyAngleFromCanvasDelta(0, 1), 270);
});

test('XY canvas conversion and wedge middle support wraparound', () => {
  assert.equal(xyDialCanvasAngle(0), 0);
  assert.equal(xyDialCanvasAngle(90), -Math.PI / 2);
  assert.equal(normalizeXYAngle(360), 360);
  assert.equal(xyWedgeArc(0, 360), 360);
  assert.equal(xyWedgeArc(0, 0), 360);
  assert.deepEqual(normalizeXYWedge(0, 0), { inner: 0, outer: 360 });
  assert.equal(xyWedgeMiddleAngle(0, 360), 180);
  assert.equal(xyWedgeMiddleAngle(300, 60), 0);
  assert.ok(xyAngleInArrowBand(0, 300, 60));
  assert.ok(!xyAngleInArrowBand(180, 300, 60));
});

test('XY rotation and snapping are not clamped to the Z semicircle', () => {
  assert.deepEqual(rotateXYWedge(300, 60, 30), { inner: 330, outer: 90 });
  assert.deepEqual(snapXYWedge(272, 100, 'inner'), { inner: 270, outer: 100 });
  assert.deepEqual(snapXYWedge(45, 135, 'arrow'), { inner: 45, outer: 135 });
});

test('XY normal matching passes vertical and near-vertical normals', () => {
  assert.equal(xyNormalAngle(1, 0), 0);
  assert.equal(xyNormalAngle(0, 1), 90);
  assert.equal(xyNormalAngle(-1, 0), 180);
  assert.equal(xyNormalAngle(0, -1), 270);
  assert.equal(xyNormalAngle(0, 0), null);
  assert.ok(xyNormalMatchesWedge(0, 90, 1, 0));
  assert.ok(xyNormalMatchesWedge(0, 90, 0, 1));
  assert.ok(!xyNormalMatchesWedge(0, 90, -1, 0));
  assert.ok(xyNormalMatchesWedge(0, 90, 0, 0));
  assert.ok(xyNormalMatchesWedge(300, 60, 1, 0));
  assert.ok(xyNormalMatchesWedge(0, 360, 1, 0));
  assert.ok(xyNormalMatchesWedge(0, 360, 0, 0));
  assert.ok(xyNormalMatchesWedge(180, 270, 1e-7, 0, 1));
  assert.ok(!xyNormalMatchesWedge(180, 270, 1, 0, 1));
  assert.ok(!xyNormalMatchesWedge(180, 270, 0, 0, 0));
});

test('XY face collection selects projected normals and skips degenerate faces', () => {
  const positions = new Float32Array([
    0, 0, 0, 0, 1, 0, 0, 0, 1, // normal +X
    0, 0, 0, 0, 0, 1, 1, 0, 0, // normal +Y
    0, 0, 0, 0, 0, 1, 0, 1, 0, // normal -X
    0, 0, 0, 1, 0, 0, 0, 0, 1, // normal -Y
    0, 0, 0, 1, 0, 0, 0, 1, 0, // normal +Z
    0, 0, 0, 0, 0, 0, 0, 0, 0, // degenerate
  ]);
  assert.deepEqual(collectXYAngleFaces(positions, 0, 90), [0, 1, 4]);
  assert.deepEqual(collectXYAngleFaces(positions, 90, 180), [1, 2, 4]);
  assert.deepEqual(collectXYAngleFaces(positions, 180, 270), [2, 3, 4]);
  assert.deepEqual(collectXYAngleFaces(positions, 270, 360), [0, 3, 4]);
  assert.deepEqual(collectXYAngleFaces(positions, 0, 360), [0, 1, 2, 3, 4]);
});



test('handle release rounds only the dragged handle and preserves the other', () => {
  assert.deepEqual(snapWedge(12.5, 45.25, 'inner'), { inner: 13, outer: 45.25 });
  assert.deepEqual(snapWedge(12.5, 45.25, 'outer'), { inner: 12.5, outer: 45 });
  assert.deepEqual(snapXYWedge(12.5, 45.25, 'inner'), { inner: 13, outer: 45.25 });
  assert.deepEqual(snapXYWedge(12.5, 45.25, 'outer'), { inner: 12.5, outer: 45 });
});

