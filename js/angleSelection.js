/*
 * Copyright (c) 2026 CNCKitchen (Stefan Hermann) and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// The angle dial uses compass angles: 0° = North (+Z), 90° = East,
// 180° = South (-Z), 270° = West. Angles may be supplied in any range;
// the dial itself always uses normalized 0–360° values.
export function normalizeAngle(angle) {
  return ((angle % 360) + 360) % 360;
}

// The handle dial only exposes the eastern half: 0° (North) through 180° (South).
export const HANDLE_MIN_ANGLE = 0;
export const HANDLE_MAX_ANGLE = 180;

// The visible dial is a 220° arc starting at 340° and ending at 200°, so the
// 140° cutout sits symmetrically on the western side (200°–340°, centred on
// West). The arc still fully contains the 0°–180° handle range.
export const DIAL_START_ANGLE = 340;
export const DIAL_VISIBLE_ARC = 220;
export const DIAL_CUTOUT_ANGLE = 140;

// Manual entry on the removed western side is mirrored onto the eastern side:
// 270° (West) becomes 90° (East), and 300° becomes 60°.
export function mirrorAngle(angle) {
  const normalized = normalizeAngle(angle);
  return normalized > HANDLE_MAX_ANGLE ? 360 - normalized : normalized;
}

// Pointer dragging cannot put a handle in the removed western half. Clamp to
// the nearest allowed endpoint instead of mirroring the pointer position.
export function clampHandleAngle(angle) {
  const normalized = normalizeAngle(angle);
  if (normalized <= HANDLE_MAX_ANGLE) return normalized;
  const southDistance = angularDistance(normalized, HANDLE_MAX_ANGLE);
  const northDistance = angularDistance(normalized, HANDLE_MIN_ANGLE);
  return southDistance <= northDistance ? HANDLE_MAX_ANGLE : HANDLE_MIN_ANGLE;
}

// On the semicircle the wedge is the interval between its two handles. Order
// them so a reversed pair cannot wrap through the removed western half.
export function orderedHandleWedge(inner, outer) {
  const a = mirrorAngle(inner);
  const b = mirrorAngle(outer);
  return a <= b ? { inner: a, outer: b } : { inner: b, outer: a };
}

// Clockwise distance from inner to outer, in degrees.
export function clockwiseArc(inner, outer) {
  return normalizeAngle(outer - inner);
}

// Is angle on the clockwise arc from inner to outer?
export function wedgeContainsAngle(inner, outer, angle) {
  const arc = clockwiseArc(inner, outer);
  const offset = normalizeAngle(angle - inner);
  return offset <= arc + 1e-9;
}

// The arrow's grab zone is the middle two-thirds of the wedge's angular span
// between the handles. Outside this band the nearer handle is dragged instead,
// so a narrow wedge never lets the arrow zone swallow the handles.
export function arrowGrabBand(inner, outer) {
  const arc = clockwiseArc(inner, outer);
  return {
    start: normalizeAngle(inner + arc / 6),
    width: (arc * 2) / 3,
  };
}

// True when the pointer angle falls in the middle two-thirds of the wedge.
export function angleInArrowBand(angle, inner, outer) {
  const { start, width } = arrowGrabBand(inner, outer);
  return wedgeContainsAngle(start, normalizeAngle(start + width), angle);
}

/**
 * A face normal has a polar angle θ (0–180°) from global +Z. The dial is
 * a signed-direction control, so θ can be represented by either +θ or −θ.
 * Testing both representations is what makes East and West select the same
 * vertical surfaces (θ = 90°), while North selects upward-facing surfaces.
 */
export function polarAngleMatchesWedge(inner, outer, polarAngle) {
  const angle = Math.max(0, Math.min(180, polarAngle));
  return wedgeContainsAngle(inner, outer, angle) ||
         wedgeContainsAngle(inner, outer, -angle);
}

// Convenience wrapper for a unit or non-unit face normal (x, y, z).
export function normalMatchesWedge(inner, outer, nx, ny, nz) {
  const length = Math.hypot(nx, ny, nz);
  if (length < 1e-12) return false;
  const cosine = Math.max(-1, Math.min(1, nz / length));
  const polarAngle = Math.acos(cosine) * (180 / Math.PI);
  return polarAngleMatchesWedge(inner, outer, polarAngle);
}

export const HANDLE_SNAP_THRESHOLD = 5;
export const ARROW_SNAP_THRESHOLD = 20;
export const NOTCH_ANGLES = [0, 90, 180, 270];

// Shortest distance between two dial angles, including wraparound.
export function angularDistance(a, b) {
  const diff = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return Math.min(diff, 360 - diff);
}

export function nearestNotch(angle) {
  let nearest = NOTCH_ANGLES[0];
  let distance = Infinity;
  for (const notch of NOTCH_ANGLES) {
    const d = angularDistance(angle, notch);
    if (d < distance) {
      nearest = notch;
      distance = d;
    }
  }
  return { angle: nearest, distance };
}

// Keep the main.js wedge state in its usual -180…180 representation.
export function normalizeSignedAngle(angle) {
  return ((angle + 180) % 360 + 360) % 360 - 180;
}

// Handles snap only when the pointer is very close to a cardinal notch.
export function snapHandleToNotch(angle, threshold = HANDLE_SNAP_THRESHOLD) {
  const notch = nearestNotch(angle);
  return notch.distance <= threshold
    ? normalizeSignedAngle(notch.angle)
    : normalizeSignedAngle(angle);
}

// The arrow snaps more readily. Rotating both handles preserves the wedge span
// and puts the middle arrow exactly on the nearest cardinal notch.
export function snapArrowToNotch(inner, outer, threshold = ARROW_SNAP_THRESHOLD) {
  const innerAngle = normalizeAngle(inner);
  const outerAngle = normalizeAngle(outer);
  const middle = normalizeAngle(innerAngle + clockwiseArc(innerAngle, outerAngle) / 2);
  const notch = nearestNotch(middle);
  if (notch.distance > threshold) {
    return {
      inner: normalizeSignedAngle(inner),
      outer: normalizeSignedAngle(outer),
    };
  }
  const delta = ((notch.angle - middle + 540) % 360) - 180;
  return {
    inner: normalizeSignedAngle(inner + delta),
    outer: normalizeSignedAngle(outer + delta),
  };
}


// Canvas coordinates use 0° = East; dial coordinates use 0° = North.
// Normalizing here keeps negative and wrapped handle angles on the same ray.
export function dialCanvasAngle(angle) {
  return (normalizeAngle(angle) - 90) * (Math.PI / 180);
}

// Convert a pointer delta from the canvas centre to a compass angle.
export function angleFromCanvasDelta(dx, dy) {
  return normalizeAngle(Math.atan2(dy, dx) * (180 / Math.PI) + 90);
}

// Middle of the ordered, visible wedge (the direction drawn by the arrow).
export function wedgeMiddleAngle(inner, outer) {
  const { inner: a, outer: b } = orderedHandleWedge(inner, outer);
  return normalizeAngle(a + clockwiseArc(a, b) / 2);
}

// Rotate both handles together, stopping at the first handle boundary so
// neither handle enters the removed western half. delta is a shortest signed
// rotation; the returned angles use the dial's normalized 0–360° range.
export function rotateHandleWedge(inner, outer, delta) {
  const a = normalizeAngle(inner);
  const b = normalizeAngle(outer);
  delta = normalizeSignedAngle(delta);
  const minDelta = Math.max(HANDLE_MIN_ANGLE - a, HANDLE_MIN_ANGLE - b);
  const maxDelta = Math.min(HANDLE_MAX_ANGLE - a, HANDLE_MAX_ANGLE - b);
  const clamped = Math.max(minDelta, Math.min(maxDelta, delta));
  return {
    inner: normalizeAngle(a + clamped),
    outer: normalizeAngle(b + clamped),
  };
}


// Apply the same notch snapping rules used by the pointer UI, without
// mutating application state. The caller owns the resulting wedge values.
export function snapWedge(inner, outer, dragType) {
  let a = normalizeAngle(inner);
  let b = normalizeAngle(outer);
  if (dragType === 'arrow' || dragType === 'rotate') {
    const snapped = snapArrowToNotch(a, b);
    const snappedInner = normalizeAngle(snapped.inner);
    const snappedOuter = normalizeAngle(snapped.outer);
    if (snappedInner <= HANDLE_MAX_ANGLE && snappedOuter <= HANDLE_MAX_ANGLE) {
      a = snappedInner;
      b = snappedOuter;
    }
  } else if (dragType === 'inner') {
    const snapped = normalizeAngle(snapHandleToNotch(a));
    if (snapped <= HANDLE_MAX_ANGLE) a = snapped;
  } else if (dragType === 'outer') {
    const snapped = normalizeAngle(snapHandleToNotch(b));
    if (snapped <= HANDLE_MAX_ANGLE) b = snapped;
  }
  const roundInner = dragType === 'inner' || dragType === 'arrow' || dragType === 'rotate';
  const roundOuter = dragType === 'outer' || dragType === 'arrow' || dragType === 'rotate';
  return {
    inner: roundInner ? Math.round(clampHandleAngle(a)) : clampHandleAngle(a),
    outer: roundOuter ? Math.round(clampHandleAngle(b)) : clampHandleAngle(b),
  };
}


// XY dial coordinates are mathematical angles: 0° = global +X, 90° = +Y,
// 180° = −X, 270° = −Y. Canvas y grows downward, so drawing negates the angle.
export function xyDialCanvasAngle(angle) {
  const normalized = normalizeAngle(angle);
  return normalized === 0 ? 0 : -normalized * (Math.PI / 180);
}

// Convert a pointer delta from the canvas centre to an XY mathematical angle.
export function xyAngleFromCanvasDelta(dx, dy) {
  return normalizeAngle(-Math.atan2(dy, dx) * (180 / Math.PI));
}

// Keep 360° as the full-circle endpoint instead of normalizing it to 0°.
export function normalizeXYAngle(angle) {
  return angle === 360 ? 360 : normalizeAngle(angle);
}

// Step an XY angle cyclically. Keep 360° as the full-circle endpoint when it
// is reached exactly; crossing either boundary wraps through the other side.
export function stepXYAngle(angle, delta) {
  const next = normalizeXYAngle(angle) + delta;
  return next < 0 || next > 360 ? normalizeAngle(next) : next;
}

// A zero-width 0°–0° wedge is the full circle, represented as 0°–360°.
export function normalizeXYWedge(inner, outer) {
  const a = normalizeXYAngle(inner);
  const b = normalizeXYAngle(outer);
  if (a === 0 && b === 0) return { inner: 0, outer: 360 };
  return { inner: a, outer: b };
}

// Raw differences of at least one turn represent the entire XY circle.
export function xyWedgeArc(inner, outer) {
  const a = normalizeAngle(inner);
  const b = normalizeAngle(outer);
  if (a === 0 && b === 0) return 360;
  const rawArc = outer - inner;
  if (rawArc >= 360 || rawArc <= -360) return 360;
  return normalizeAngle(rawArc);
}

// Middle of the counterclockwise arc from inner to outer. The arc may wrap
// through 0°, because the XY dial has no removed sector.
export function xyWedgeMiddleAngle(inner, outer) {
  return normalizeAngle(inner + xyWedgeArc(inner, outer) / 2);
}

export function xyArrowGrabBand(inner, outer) {
  const arc = xyWedgeArc(inner, outer);
  return {
    start: normalizeAngle(inner + arc / 6),
    width: (arc * 2) / 3,
  };
}

export function xyAngleInArrowBand(angle, inner, outer) {
  const { start, width } = xyArrowGrabBand(inner, outer);
  return wedgeContainsAngle(start, normalizeAngle(start + width), angle);
}

// Rotate both XY handles together without any semicircle boundary clamping.
// A full-circle selection is invariant under rotation, so keep its 0°–360° form.
export function rotateXYWedge(inner, outer, delta) {
  if (xyWedgeArc(inner, outer) >= 360) return { inner: 0, outer: 360 };
  delta = normalizeSignedAngle(delta);
  const rotated = {
    inner: normalizeAngle(inner + delta),
    outer: normalizeAngle(outer + delta),
  };
  return normalizeXYWedge(rotated.inner, rotated.outer);
}

// Apply the same notch snapping rules as the Z dial, without its handle limits.
export function snapXYWedge(inner, outer, dragType) {
  if (xyWedgeArc(inner, outer) >= 360 &&
      (dragType === 'arrow' || dragType === 'rotate')) {
    return { inner: 0, outer: 360 };
  }

  let a = inner;
  let b = outer;
  if (dragType === 'arrow' || dragType === 'rotate') {
    a = normalizeAngle(a);
    b = normalizeAngle(b);
    const snapped = snapArrowToNotch(a, b);
    a = normalizeAngle(snapped.inner);
    b = normalizeAngle(snapped.outer);
  } else if (dragType === 'inner') {
    a = normalizeAngle(snapHandleToNotch(normalizeAngle(a)));
  } else if (dragType === 'outer') {
    b = normalizeAngle(snapHandleToNotch(normalizeAngle(b)));
  }
  const roundInner = dragType === 'inner' || dragType === 'arrow' || dragType === 'rotate';
  const roundOuter = dragType === 'outer' || dragType === 'arrow' || dragType === 'rotate';
  return normalizeXYWedge(
    roundInner ? Math.round(a) : a,
    roundOuter ? Math.round(b) : b,
  );
}

// Angle of the XY normal projection measured counterclockwise from global +X.
// A direction-less XY projection is handled by the matcher below.
export function xyNormalAngle(nx, ny) {
  if (Math.hypot(nx, ny) < 1e-12) return null;
  return normalizeAngle(Math.atan2(ny, nx) * (180 / Math.PI));
}

// Near-vertical normals have no meaningful XY direction and pass this filter;
// the Z filter remains responsible for their polar angle. `nz` is optional so
// the direction-only helper can also be used on its own.
export function xyNormalMatchesWedge(inner, outer, nx, ny, nz = null) {
  const xyLength = Math.hypot(nx, ny);
  if (nz !== null) {
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-12) return false; // degenerate triangle
    if (xyLength / length < 1e-6) return true;
  } else if (xyLength < 1e-12) {
    return true;
  }
  const angle = xyNormalAngle(nx, ny);
  if (angle === null) return true;
  const arc = xyWedgeArc(inner, outer);
  if (arc >= 360) return true;
  const offset = normalizeAngle(angle - inner);
  return offset <= arc + 1e-9;
}

// Collect face indices by a normal predicate. Positions are non-indexed xyz
// triples; no THREE or DOM dependency is needed.
function collectFacesByNormal(positions, matches) {
  const faces = [];
  const triCount = positions.length / 9;
  for (let t = 0; t < triCount; t++) {
    const i = t * 9;
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const e1x = positions[i + 3] - ax;
    const e1y = positions[i + 4] - ay;
    const e1z = positions[i + 5] - az;
    const e2x = positions[i + 6] - ax;
    const e2y = positions[i + 7] - ay;
    const e2z = positions[i + 8] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    if (matches(nx, ny, nz)) faces.push(t);
  }
  return faces;
}

// Z dial: collect base-face indices whose normals match the ordered wedge.
export function collectAngleFaces(positions, inner, outer) {
  const { inner: a, outer: b } = orderedHandleWedge(inner, outer);
  return collectFacesByNormal(
    positions,
    (nx, ny, nz) => normalMatchesWedge(a, b, nx, ny, nz),
  );
}

// XY dial: collect faces whose XY normal projection matches the full-circle wedge.
export function collectXYAngleFaces(positions, inner, outer) {
  return collectFacesByNormal(
    positions,
    (nx, ny, nz) => xyNormalMatchesWedge(inner, outer, nx, ny, nz),
  );
}

