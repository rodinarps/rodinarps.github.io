import { XO_DIFFICULTIES } from "../core/xo.js";
import { t } from "../i18n/index.js";
import { make } from "./dom.js";
import { formatMatchDate, formatPercent } from "./format.js";

/*
 * The pieces of a history page that the two X-O games have in common (X-O and Ultimate X-O): the rows of results
 * by level, the board shaded by where you put your X, and the list of latest rounds. Each screen gives them the
 * elements to fill and the numbers to show.
 */

export const MAX_LISTED_ROUNDS = 30;

const OUTCOME_LABEL = { win: "history.win", lose: "history.loss", draw: "history.tie", x: "xoh.result.x", o: "xoh.result.o" };
const OUTCOME_TONE = { win: "win", lose: "lose", draw: "draw", x: "win", o: "lose" };

/** One row for each level: its name, a bar of the share of rounds won, and the numbers. */
export function renderLevels(list, levels) {
  list.replaceChildren(
    ...XO_DIFFICULTIES.map((level) => {
      const { games, wins } = levels[level];
      const fill = make("span", "xo-level-fill");
      fill.style.width = `${games === 0 ? 0 : (wins / games) * 100}%`;
      const bar = make("span", "xo-level-bar");
      bar.setAttribute("aria-hidden", "true");
      bar.append(fill);

      const row = make("li", "xo-level-row");
      row.append(
        make("span", "xo-level-name", t(`difficulty.${level}`)),
        bar,
        make("span", "xo-level-meta", t("xoh.levelMeta", { games, rate: formatPercent(wins, games) })),
      );
      return row;
    }),
  );
}

/** Nine cells (as a 3 by 3 board), shaded by how often the person put an X there: the more often, the redder. */
export function renderHeat(container, counts) {
  const most = Math.max(...counts);
  container.replaceChildren(
    ...counts.map((count, index) => {
      const cell = make("div", "xo-heat-cell", String(count));
      cell.dataset.level = String(count === 0 ? 0 : Math.max(1, Math.ceil((count / most) * 4)));
      cell.setAttribute("aria-label", t("xoh.cellTimes", { row: Math.floor(index / 3) + 1, col: (index % 3) + 1, count }));
      return cell;
    }),
  );
}

/**
 * The latest rounds, newest first, in `elements.list`, or the text for an empty history. `describe(record)` gives
 * the round's `{ cells, setup, outcome }`: the 9 cells of the picture to draw (each "x", "o", "draw" or empty),
 * the line that says who it was against, and how it ended.
 */
export function renderRounds(elements, records, describe) {
  const newestFirst = records.slice(-MAX_LISTED_ROUNDS).reverse();

  elements.list.replaceChildren(...newestFirst.map((record) => roundRow(record, describe(record))));
  elements.list.hidden = records.length === 0;
  elements.empty.textContent = t("xoh.empty");
  elements.empty.hidden = records.length > 0;

  const hasMore = records.length > newestFirst.length;
  elements.note.hidden = !hasMore;
  if (hasMore) elements.note.textContent = t("xoh.latest", { shown: newestFirst.length, total: records.length });
}

/** One saved round: the picture it ended on, who it was against and when, and how it ended. */
function roundRow(record, { cells, setup, outcome }) {
  const mini = make("div", "xo-mini");
  mini.setAttribute("aria-hidden", "true");
  for (const state of cells) {
    const cell = make("span", "", state === "draw" ? "=" : state ? state.toUpperCase() : "");
    if (state === "x" || state === "o") cell.dataset.mark = state;
    mini.append(cell);
  }

  const info = make("div", "xo-game-info");
  info.append(make("span", "xo-game-setup", setup), make("span", "xo-game-date", formatMatchDate(record.playedAt)));

  const badge = make("span", "xo-badge", t(OUTCOME_LABEL[outcome]));
  badge.dataset.tone = OUTCOME_TONE[outcome];

  const row = make("li", "xo-game-row");
  row.append(mini, info, badge);
  return row;
}

/** The line that says who a saved round was against. */
export function roundSetup(record) {
  return record.opponent === "ai" ? t("xoh.row.computer", { level: t(`difficulty.${record.difficulty}`) }) : t("xoh.row.human");
}
