/*
 * The two marks of X-O, drawn the way a person writes them: no two are alike. Each mark is made from a number, its
 * "hand" (the same number always gives the same mark, which the tests rely on). The strokes start and end a little
 * off the corners, curve a little, and may run past where they should stop; some people start an X from the bottom or
 * draw its strokes the other way round; an O is an oval that is not quite closed, or goes past its start, tilted a
 * little, and most often goes round anticlockwise from the top.
 *
 * Each stroke is a path of length 1 (`pathLength`), so the stylesheet can animate it being drawn by moving its dash
 * offset from 1 to 0, one stroke after the other, in the same time the pencil sound of the mark lasts.
 */

/** A small random number generator that always gives the same numbers for the same seed. */
function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value) => Math.round(value * 10) / 10;
/** A number between -amount and +amount. */
const spread = (random, amount) => (random() * 2 - 1) * amount;

/** A smooth curve through the points (a Catmull-Rom spline, written as cubic curves). */
function smoothPath(points) {
  let d = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const before = points[i - 1] ?? points[i];
    const from = points[i];
    const to = points[i + 1];
    const after = points[i + 2] ?? to;
    const first = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const second = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    d += ` C${round(first[0])} ${round(first[1])} ${round(second[0])} ${round(second[1])} ${round(to[0])} ${round(to[1])}`;
  }
  return d;
}

/** The two strokes of an X, in the order they are drawn. */
function crossStrokes(random) {
  const diagonals = [
    [[24, 22], [77, 79]], // from the top left to the bottom right
    [[77, 21], [23, 78]], // from the top right to the bottom left
  ];
  const strokes = diagonals.map(([from, to]) => {
    let start = [from[0] + spread(random, 5), from[1] + spread(random, 5)];
    let end = [to[0] + spread(random, 6), to[1] + spread(random, 6)];
    if (random() < 0.3) [start, end] = [end, start]; // some people start from the bottom

    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const along = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
    const overshoot = random() * 6; // the pencil runs a little past the corner
    end = [end[0] + along[0] * overshoot, end[1] + along[1] * overshoot];

    const bend = spread(random, 7); // a gentle arc, never a ruler's line
    const side = [-along[1], along[0]];
    const point = (fraction, jitter) => [
      start[0] + (end[0] - start[0]) * fraction + side[0] * bend + spread(random, jitter),
      start[1] + (end[1] - start[1]) * fraction + side[1] * bend + spread(random, jitter),
    ];
    const [c1, c2] = [point(1 / 3, 1.5), point(2 / 3, 1.5)];
    return `M${round(start[0])} ${round(start[1])} C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(end[0])} ${round(end[1])}`;
  });
  if (random() < 0.25) strokes.reverse(); // and some draw the other diagonal first
  return strokes;
}

/** The one stroke of an O: an oval that goes round once and a little more, and does not meet itself exactly. */
function loopStroke(random) {
  const center = [50 + spread(random, 4), 50 + spread(random, 4)];
  const radii = [28 + random() * 8, 30 + random() * 7];
  const direction = random() < 0.7 ? -1 : 1; // anticlockwise, from the top, is the usual way
  const first = -90 + spread(random, 35); // degrees: it starts near the top
  const sweep = 360 + 15 + random() * 35; // it goes past where it started
  const tilt = spread(random, 0.2);
  const drift = spread(random, 5); // the loop is a little wider or narrower where it ends
  const steps = Math.ceil(sweep / 24);

  const points = Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    const angle = ((first + direction * sweep * progress) * Math.PI) / 180;
    const wobble = spread(random, 1.4);
    const x = (radii[0] + drift * progress + wobble) * Math.cos(angle);
    const y = (radii[1] + drift * progress + wobble) * Math.sin(angle);
    return [center[0] + x * Math.cos(tilt) - y * Math.sin(tilt), center[1] + x * Math.sin(tilt) + y * Math.cos(tilt)];
  });
  return smoothPath(points);
}

/**
 * The shape of one mark for a hand: `paths` (the strokes, in the order they are drawn), `widths` (how hard the
 * pencil pressed on each), and `transform` (how the whole mark is turned and sized on its square).
 */
export function markGeometry(mark, seed) {
  const random = generator(seed);
  const paths = mark === "x" ? crossStrokes(random) : [loopStroke(random)];
  const widths = paths.map(() => round(8.2 + random() * 1.8));
  const turn = round(spread(random, 6));
  const scale = Math.round((0.93 + random() * 0.1) * 100) / 100;
  return { paths, widths, transform: `translate(50 50) rotate(${turn}) scale(${scale}) translate(-50 -50)` };
}

/** An SVG of the mark. Without a seed every mark is different, like a hand that never writes the same twice. */
export function createMark(mark, seed = Math.floor(Math.random() * 2 ** 32)) {
  const { paths, widths, transform } = markGeometry(mark, seed);
  const strokes = paths.map((d) => `<path pathLength="1" d="${d}" />`).join("");
  const template = document.createElement("template");
  template.innerHTML = `<svg class="xo-mark xo-mark-${mark}" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g transform="${transform}">${strokes}</g></svg>`;
  const svg = template.content.firstElementChild;
  // How hard the pencil pressed. Set on the element, not in the markup: the page's security policy forbids inline styles.
  svg.querySelectorAll("path").forEach((path, index) => {
    path.style.strokeWidth = String(widths[index]);
  });
  return svg;
}

/** Puts a mark in a cell, or empties it. Only a mark that changes is replaced, so the ones already drawn are not drawn again. */
export function setCellMark(cell, mark) {
  if ((cell.dataset.mark ?? null) === mark) return;
  cell.replaceChildren(...(mark ? [createMark(mark)] : []));
  if (mark) cell.dataset.mark = mark;
  else delete cell.dataset.mark;
}
