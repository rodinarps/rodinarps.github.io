import { describe, expect, it } from "vitest";
import { markGeometry } from "../src/ui/xoMarks.js";

const seeds = Array.from({ length: 200 }, (_, index) => index * 7919 + 13);
const numbers = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));

describe("the marks, drawn like a person writes", () => {
  it("are the same for the same hand, and different for different hands", () => {
    for (const mark of ["x", "o"]) {
      expect(markGeometry(mark, 42)).toEqual(markGeometry(mark, 42));
      const shapes = new Set(seeds.map((seed) => JSON.stringify(markGeometry(mark, seed).paths)));
      expect(shapes.size, mark).toBe(seeds.length); // no two of 200 hands wrote the same mark
    }
  });

  it("are an X of two strokes and an O of one", () => {
    for (const seed of seeds) {
      expect(markGeometry("x", seed).paths).toHaveLength(2);
      expect(markGeometry("o", seed).paths).toHaveLength(1);
    }
  });

  it("stay on the square they are drawn on", () => {
    for (const seed of seeds) {
      for (const mark of ["x", "o"]) {
        for (const d of markGeometry(mark, seed).paths) {
          for (const value of numbers(d)) {
            expect(value).toBeGreaterThan(-2);
            expect(value).toBeLessThan(102);
          }
        }
      }
    }
  });

  it("press the pencil a little differently each time, within what a pencil does", () => {
    const widths = seeds.flatMap((seed) => markGeometry("x", seed).widths);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(8.2);
    expect(Math.max(...widths)).toBeLessThanOrEqual(10);
    expect(new Set(widths).size).toBeGreaterThan(15);
  });

  it("are turned and sized a little differently, never far", () => {
    for (const seed of seeds) {
      const [, turn, scale] = /rotate\((-?[\d.]+)\) scale\(([\d.]+)\)/.exec(markGeometry("o", seed).transform);
      expect(Math.abs(Number(turn))).toBeLessThanOrEqual(6);
      expect(Number(scale)).toBeGreaterThanOrEqual(0.93);
      expect(Number(scale)).toBeLessThanOrEqual(1.03);
    }
  });

  describe("X", () => {
    /** The straight line from where a stroke starts to where it ends. */
    const chord = (d) => {
      const all = numbers(d);
      return { from: [all[0], all[1]], to: [all.at(-2), all.at(-1)] };
    };
    const cross = (a, b) => {
      const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return side(a.from, a.to, b.from) * side(a.from, a.to, b.to) < 0 && side(b.from, b.to, a.from) * side(b.from, b.to, a.to) < 0;
    };

    it("always has its two strokes crossing, so it is an X and not two lines", () => {
      for (const seed of seeds) {
        const [first, second] = markGeometry("x", seed).paths.map(chord);
        expect(cross(first, second), `seed ${seed}`).toBe(true);
      }
    });

    it("is drawn in different ways: from the top or from the bottom, and either diagonal first", () => {
      const starts = new Set();
      for (const seed of seeds) {
        const [first, second] = markGeometry("x", seed).paths.map(chord);
        starts.add(`${first.from[1] < 50 ? "top" : "bottom"}-${first.from[0] < 50 ? "left" : "right"}-${second.from[1] < 50 ? "top" : "bottom"}`);
      }
      expect(starts.size).toBeGreaterThanOrEqual(4);
    });
  });

  describe("O", () => {
    it("goes round once and a little more, so its end is near where it started and not on it", () => {
      for (const seed of seeds) {
        const all = numbers(markGeometry("o", seed).paths[0]);
        const start = [all[0], all[1]];
        const end = [all.at(-2), all.at(-1)];
        const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
        expect(distance, `seed ${seed}`).toBeLessThan(32);
      }
    });

    it("is an oval of about the size of its square, and it is round, not flat", () => {
      for (const seed of seeds) {
        const all = numbers(markGeometry("o", seed).paths[0]);
        const xs = all.filter((_, index) => index % 2 === 0);
        const ys = all.filter((_, index) => index % 2 === 1);
        const width = Math.max(...xs) - Math.min(...xs);
        const height = Math.max(...ys) - Math.min(...ys);
        expect(width).toBeGreaterThan(50);
        expect(height).toBeGreaterThan(50);
        expect(width / height).toBeGreaterThan(0.7);
        expect(width / height).toBeLessThan(1.3);
      }
    });

    it("is drawn both ways round, most often anticlockwise from the top", () => {
      let anticlockwise = 0;
      for (const seed of seeds) {
        // Starting near the top, anticlockwise goes first to the left: the first curve leaves its start towards the left.
        const all = numbers(markGeometry("o", seed).paths[0]);
        if (all[2] < all[0]) anticlockwise += 1;
      }
      expect(anticlockwise).toBeGreaterThan(seeds.length * 0.5);
      expect(anticlockwise).toBeLessThan(seeds.length * 0.9);
    });
  });
});
