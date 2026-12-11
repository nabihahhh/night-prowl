// Pure geometry helpers. No DOM access, safe to import from Node.
// A "rect" is any object with numeric x, y (top-left corner), w and h.

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * True when two rects overlap by a positive area.
 * Rects that only touch along an edge do NOT overlap.
 */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** True when `rect` lies fully inside `bounds` (touching the edge counts as inside). */
export function rectInside(rect, bounds) {
  return (
    rect.x >= bounds.x &&
    rect.y >= bounds.y &&
    rect.x + rect.w <= bounds.x + bounds.w &&
    rect.y + rect.h <= bounds.y + bounds.h
  );
}

/**
 * Return the {x, y} position that keeps `rect` fully inside `bounds`.
 * Does not modify `rect`.
 */
export function clampRectInside(rect, bounds) {
  return {
    x: clamp(rect.x, bounds.x, bounds.x + bounds.w - rect.w),
    y: clamp(rect.y, bounds.y, bounds.y + bounds.h - rect.h),
  };
}

/** Grow a rect by `margin` on every side (useful for "keep clear" checks). */
export function expandRect(rect, margin) {
  return { x: rect.x - margin, y: rect.y - margin, w: rect.w + margin * 2, h: rect.h + margin * 2 };
}

/** Distance between the centres of two rects. */
export function centerDistance(a, b) {
  return Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
}
