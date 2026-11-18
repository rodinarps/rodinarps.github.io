import { CHOICES } from "../core/constants.js";
import { recordVerdict } from "../core/record.js";
import { t } from "../i18n/index.js";
import { make, requireElement } from "./dom.js";
import { describeMatchSetup, formatMatchDate, formatPercent } from "./format.js";
import { createIcon } from "./icons.js";

const MAX_LISTED_MATCHES = 30;
const VERDICT_LABEL = { win: "history.win", lose: "history.loss", tie: "history.tie" };

/** The match history screen, and the button on the home screen that opens it. */
export class HistoryView {
  openButton = requireElement("#open-history");
  count = requireElement("#history-count");

  statMatches = requireElement("#stat-matches");
  statWins = requireElement("#stat-wins");
  statLosses = requireElement("#stat-losses");
  statWinRate = requireElement("#stat-winrate");
  summary = requireElement("#history-summary");
  moveList = requireElement("#move-list");

  matchList = requireElement("#match-list");
  empty = requireElement("#history-empty");
  listNote = requireElement("#history-list-note");
  note = requireElement("#history-note");

  exportButton = requireElement("#export-history");
  importButton = requireElement("#import-history");
  clearButton = requireElement("#clear-history");
  importInput = requireElement("#import-input");

  bind(handlers) {
    this.openButton.addEventListener("click", handlers.onOpen);
    requireElement("#history-back").addEventListener("click", handlers.onBack);
    this.exportButton.addEventListener("click", handlers.onExport);
    this.clearButton.addEventListener("click", handlers.onClear);

    this.importButton.addEventListener("click", () => this.importInput.click());
    this.importInput.addEventListener("change", () => {
      const file = this.importInput.files?.[0];
      this.importInput.value = ""; // so choosing the same file again still counts as a change
      if (file) handlers.onImportFile(file);
    });
  }

  /** The number on the home screen's "Match history" button. */
  renderCount(count) {
    this.count.textContent = String(count);
  }

  render(records, stats, storageAvailable) {
    this.statMatches.textContent = String(stats.matches);
    this.statWins.textContent = String(stats.matchWins);
    this.statLosses.textContent = String(stats.matchLosses);
    this.statWinRate.textContent = formatPercent(stats.matchWins, stats.matches);
    this.summary.textContent = summaryText(stats);

    this.renderMoves(stats);
    this.renderMatches(records);

    const hasMatches = records.length > 0;
    this.exportButton.disabled = !hasMatches;
    this.clearButton.disabled = !hasMatches;
    this.importButton.disabled = !storageAvailable;
    this.note.textContent = t(storageAvailable ? "history.noteAvailable" : "history.noteUnavailable");
  }

  renderMoves(stats) {
    this.moveList.replaceChildren(
      ...CHOICES.map((choice) => {
        const { played, won } = stats.moves[choice];

        const row = make("li", "move-row");
        row.dataset.choice = choice;

        const icon = make("span", "move-icon");
        icon.setAttribute("aria-hidden", "true");
        icon.append(createIcon(choice));

        const fill = make("span", "move-bar-fill");
        fill.style.width = `${stats.rounds === 0 ? 0 : (played / stats.rounds) * 100}%`;
        const bar = make("span", "move-bar");
        bar.setAttribute("aria-hidden", "true");
        bar.append(fill);

        const meta = t("history.moveMeta", { played, rate: formatPercent(won, played) });
        row.append(icon, make("span", "move-name", t(`choice.${choice}`)), bar, make("span", "move-meta", meta));
        return row;
      }),
    );
  }

  renderMatches(records) {
    const newestFirst = records.slice(-MAX_LISTED_MATCHES).reverse();

    this.matchList.replaceChildren(...newestFirst.map(matchRow));
    this.matchList.hidden = records.length === 0;
    this.empty.textContent = t("history.empty");
    this.empty.hidden = records.length > 0;

    const hasMore = records.length > newestFirst.length;
    this.listNote.hidden = !hasMore;
    if (hasMore) this.listNote.textContent = t("history.latest", { shown: newestFirst.length, total: records.length });
  }
}

function summaryText(stats) {
  const parts = [
    t("history.ties", { count: stats.matchTies }),
    t("history.rounds", { count: stats.rounds }),
    t("history.roundWinRate", { rate: formatPercent(stats.roundWins, stats.rounds) }),
  ];
  if (stats.favoriteMove) parts.push(t("history.favorite", { move: t(`choice.${stats.favoriteMove}`) }));
  return parts.join(" · ");
}

function matchRow(record) {
  const verdict = recordVerdict(record);

  const info = make("div", "match-info");
  info.append(
    make(
      "span",
      "match-setup",
      `${describeMatchSetup(record.mode, record.setting)} · ${t(`difficulty.${record.difficulty}`)}`,
    ),
    make("span", "match-date", formatMatchDate(record.startedAt)),
  );

  const badge = make("span", "match-badge", t(VERDICT_LABEL[verdict]));
  badge.dataset.tone = verdict;

  const row = make("li", "match-row");
  row.append(info, make("strong", "match-score", `${record.playerScore} — ${record.aiScore}`), badge);
  return row;
}
