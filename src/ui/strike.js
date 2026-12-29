/** How far past the first and last cell of a winning line the pencil goes, in board units (the board is 300 wide). */
const STRIKE_OVERSHOOT = 22;

/** The middle of a cell on the 300 by 300 board. */
export const centerOf = (cell) => ({ x: 50 + 100 * (cell % 3), y: 50 + 100 * Math.floor(cell / 3) });

/** The pencil line through a winning line: a little curved, so it looks drawn by hand. */
export function strikePath(line) {
  const from = centerOf(line[0]);
  const to = centerOf(line[2]);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = (to.x - from.x) / length;
  const uy = (to.y - from.y) / length;
  const start = { x: from.x - ux * STRIKE_OVERSHOOT, y: from.y - uy * STRIKE_OVERSHOOT };
  const end = { x: to.x + ux * STRIKE_OVERSHOOT, y: to.y + uy * STRIKE_OVERSHOOT };
  const bend = { x: (start.x + end.x) / 2 - uy * 4, y: (start.y + end.y) / 2 + ux * 4 };
  return `M${start.x} ${start.y} Q${bend.x} ${bend.y} ${end.x} ${end.y}`;
}
