import { describe, expect, it } from "vitest";
import indexHtml from "../index.html?raw";
import { iconMarkup, isIconName } from "../src/ui/icons.js";
import { ICON_SVG } from "../src/ui/iconSvg.js";

const ALL_ICONS = [
  "rock",
  "paper",
  "scissors",
  "party",
  "skull",
  "handshake",
  "trophy",
  "clock",
  "rows-3",
  "arrow-up-right",
  "arrow-right",
  "pause",
  "play",
  "rotate-cw",
  "house",
  "sparkle",
  "history",
  "download",
  "upload",
  "trash-2",
  "arrow-left",
  "undo-2",
  "eraser",
  "pencil",
  "zap",
  "lightbulb",
  "infinity",
  "flag",
  "smartphone",
  "volume-2",
  "volume-x",
];

describe("icons", () => {
  it.each(ALL_ICONS)("%s has inline SVG art", (name) => {
    const markup = iconMarkup(name);
    expect(markup.startsWith("<svg")).toBe(true);
    expect(markup).toContain('class="icon"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).not.toMatch(/<!--/); // license comments are stripped from the page
    expect(markup).not.toMatch(/https?:\/\//); // no xmlns URL inlined
    expect(markup).not.toMatch(/\sstyle=/); // inline styles would be blocked by the CSP
  });

  it("has art for exactly the icons the game uses: nothing missing, nothing left over", () => {
    expect(Object.keys(ICON_SVG).sort()).toEqual([...ALL_ICONS].sort());
  });

  it("only keeps width/height on inner shapes, not on the root tag", () => {
    expect(iconMarkup("rows-3").match(/<svg[^>]*>/)?.[0]).not.toMatch(/\s(width|height)=/);
    expect(iconMarkup("rows-3")).toMatch(/<rect[^>]*width=/); // the shape itself is untouched
  });

  it("accepts only known icon names", () => {
    expect(isIconName("rock")).toBe(true);
    expect(isIconName("unicorn")).toBe(false);
  });

  it("every data-icon in index.html refers to a real icon", () => {
    const used = [...indexHtml.matchAll(/data-icon="([^"]+)"/g)].map((match) => match[1]);
    expect(used.length).toBeGreaterThan(10);
    for (const name of used) expect(isIconName(name)).toBe(true);
  });
});
