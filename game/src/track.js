// The ridge circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense centreline. The centreline is the source of truth for everything —
// rendering the asphalt, keeping cars on the road, lap counting and the AI's racing line.
import { TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

/** Samples per spline segment: enough that the polyline reads as a smooth curve. */
const SAMPLES_PER_SEGMENT = 24;

/** Catmull-Rom interpolation between four control points. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance along the centreline, and the heading at each sample.
  const total = samples.length;
  const cumulative = new Array(total + 1);
  cumulative[0] = 0;
  for (let i = 0; i < total; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    cumulative[i + 1] = cumulative[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cumulative[total];
  const headings = samples.map((point, i) => {
    const next = samples[(i + 1) % total];
    return Math.atan2(next[1] - point[1], next[0] - point[0]);
  });

  /**
   * The closest centreline sample to (x, y), searching outward from a hint index so a
   * frame costs a few dozen distance checks instead of a full scan. Returns the sample
   * index, the distance along the track, and the signed sideways offset from the centre.
   */
  function nearest(x, y, hint) {
    let best = hint;
    let bestDist = Infinity;
    // The hint is never far off: a car moves a few samples a frame. Search a window
    // around it, then widen once if the best sits on the window's edge.
    for (let window = 60; window <= 480; window *= 8) {
      bestDist = Infinity;
      for (let offset = -window; offset <= window; offset += 1) {
        // Double-modulo: a plain % keeps the sign of a negative offset in JS.
        const i = (((hint + offset) % total) + total) % total;
        const point = samples[i];
        const dx = point[0] - x;
        const dy = point[1] - y;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
      const edge = Math.abs(((best - hint + total + total / 2) % total) - total / 2);
      if (edge < window - 2) break;
    }
    const point = samples[best];
    const heading = headings[best];
    // Signed sideways offset: positive is left of the direction of travel.
    const lateral = -(x - point[0]) * Math.sin(heading) + (y - point[1]) * Math.cos(heading);
    return { index: best, distance: cumulative[best], lateral, along: bestDist };
  }

  /** The centreline point `ahead` units past sample `index`, and its heading. */
  function pointAt(index, ahead) {
    let target = cumulative[index] + ahead;
    if (target >= length) target -= length;
    if (target < 0) target += length;
    let lo = 0;
    let hi = total;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const point = samples[i % total];
    return { x: point[0], y: point[1], heading: headings[i % total], index: i % total };
  }

  return {
    samples,
    total,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    start: { x: samples[0][0], y: samples[0][1], heading: headings[0] },
    nearest,
    pointAt,
  };
}
