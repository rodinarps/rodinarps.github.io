/**
 * The two marks of X-O, drawn as pen strokes. Each stroke is a path of length 1 (`pathLength`), so the stylesheet
 * can animate it being drawn by moving its dash offset from 1 to 0. The curves are slightly off straight and
 * the circle does not quite close, so the marks look written by hand.
 */
const MARKS = {
  x: `<svg class="xo-mark xo-mark-x" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path pathLength="1" d="M24 22 C38 38 58 60 77 79" /><path pathLength="1" d="M77 21 C62 38 40 60 23 78" /></svg>`,
  o: `<svg class="xo-mark xo-mark-o" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path pathLength="1" d="M52 16 C78 14 88 42 82 64 C76 86 42 92 24 72 C10 54 22 20 50 17 C58 16 64 19 68 22" /></svg>`,
};

export function createMark(mark) {
  const template = document.createElement("template");
  template.innerHTML = MARKS[mark];
  return template.content.firstElementChild;
}
