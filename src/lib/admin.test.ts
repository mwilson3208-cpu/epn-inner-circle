import { describe, expect, it } from "vitest";
import { suggestPairings } from "./admin";

describe("suggestPairings", () => {
  it("avoids an earlier pairing when a no-repeat arrangement exists", () => {
    const groups = suggestPairings(["a", "b", "c", "d"], [["a", "b"], ["c", "d"]]);
    expect(groups).toEqual([["a", "c"], ["b", "d"]]);
  });

  it("forms exactly one group of three for seven members", () => {
    const groups = suggestPairings(["a", "b", "c", "d", "e", "f", "g"], []);
    expect(groups).toHaveLength(3);
    expect(groups.map((group) => group.length)).toEqual([2, 2, 3]);
    expect(groups.flat().sort()).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });

  it("never assigns the same member twice", () => {
    const groups = suggestPairings(["a", "a", "b", "c", "d", "e"], []);
    expect(new Set(groups.flat()).size).toBe(groups.flat().length);
    expect(groups.flat().sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
});
