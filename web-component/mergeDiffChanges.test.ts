import assert from "node:assert";
import { describe, it } from "node:test";

import {
  lineChangesToDiffChanges,
  mergeDiffChanges,
  splitLines,
  type MonacoDiffChange,
  type MonacoLineChange,
} from "./MonacoDiffManager.ts";

/**
 * Run after a build (MonacoDiffManager.ts imports the compiled ./trimLeft.js):
 *
 * node --test web-component/mergeDiffChanges.test.ts
 *
 * Pure part of the selective merge: no Monaco, no DOM. The line changes below are written by hand in the
 * format of IDiffEditor.getLineChanges() (1-based, inclusive, end 0 = empty range AFTER start).
 * The same scenarios run against the real Monaco diff in web-component/web-component/merge/index.e2e.ts.
 */
const lc = (
  originalStartLineNumber: number,
  originalEndLineNumber: number,
  modifiedStartLineNumber: number,
  modifiedEndLineNumber: number,
): MonacoLineChange => ({
  originalStartLineNumber,
  originalEndLineNumber,
  modifiedStartLineNumber,
  modifiedEndLineNumber,
});

function setup(original: string, modified: string, lineChanges: MonacoLineChange[]) {
  const originalLines = splitLines(original);
  const changes = lineChangesToDiffChanges(lineChanges, originalLines, splitLines(modified), "t");

  const merge = (...accepted: number[]) =>
    mergeDiffChanges(
      originalLines,
      changes.map((change): MonacoDiffChange => ({
        ...change,
        status: accepted.includes(change.index) ? "accepted" : "pending",
      })),
    ).join("\n");

  return { changes, merge };
}

describe("splitLines", () => {
  it("splits like a Monaco model: a trailing line break gives an empty last line", () => {
    assert.deepStrictEqual(splitLines("a\nb\n"), ["a", "b", ""]);
    assert.deepStrictEqual(splitLines("a\r\nb\rc"), ["a", "b", "c"]);
    assert.deepStrictEqual(splitLines(""), [""]);
  });
});

describe("lineChangesToDiffChanges", () => {
  it("no line changes, no changes", () => {
    assert.deepStrictEqual(setup("a\nb", "a\nb", []).changes, []);
  });

  it("describes a replacement, an insertion and a deletion", () => {
    const { changes } = setup("a\nb\nc\nd", "a\nB\nc\nx\nd", [lc(2, 2, 2, 2), lc(3, 0, 4, 4)]);

    assert.deepStrictEqual(
      changes.map(({ id, index, status, kind, originalLines, modifiedLines }) => ({
        id,
        index,
        status,
        kind,
        originalLines,
        modifiedLines,
      })),
      [
        { id: "t-0", index: 0, status: "pending", kind: "replace", originalLines: ["b"], modifiedLines: ["B"] },
        { id: "t-1", index: 1, status: "pending", kind: "insert", originalLines: [], modifiedLines: ["x"] },
      ],
    );

    const deletion = setup("a\nb\nc", "a\nc", [lc(2, 2, 1, 0)]).changes[0]!;
    assert.strictEqual(deletion.kind, "delete");
    assert.deepStrictEqual(deletion.originalLines, ["b"]);
    assert.deepStrictEqual(deletion.modifiedLines, []);
  });

  it("keeps Monaco's line numbers on the change", () => {
    const change = setup("a", "x\na", [lc(0, 0, 1, 1)]).changes[0]!;
    assert.deepStrictEqual(
      [
        change.originalStartLineNumber,
        change.originalEndLineNumber,
        change.modifiedStartLineNumber,
        change.modifiedEndLineNumber,
      ],
      [0, 0, 1, 1],
    );
  });
});

describe("mergeDiffChanges", () => {
  it("replacement: accepted takes the modified lines, otherwise the original stays", () => {
    const { merge } = setup("a\nb\nc", "a\nB1\nB2\nc", [lc(2, 2, 2, 3)]);
    assert.strictEqual(merge(), "a\nb\nc");
    assert.strictEqual(merge(0), "a\nB1\nB2\nc");
  });

  it("insertion in the middle", () => {
    const { merge } = setup("a\nc", "a\nb\nc", [lc(1, 0, 2, 2)]);
    assert.strictEqual(merge(), "a\nc");
    assert.strictEqual(merge(0), "a\nb\nc");
  });

  it("insertion at the very beginning (after line 0)", () => {
    const { merge } = setup("b\nc", "a\nb\nc", [lc(0, 0, 1, 1)]);
    assert.strictEqual(merge(), "b\nc");
    assert.strictEqual(merge(0), "a\nb\nc");
  });

  it("insertion at the very end, without a trailing line break", () => {
    const { merge } = setup("a\nb", "a\nb\nc", [lc(2, 0, 3, 3)]);
    assert.strictEqual(merge(), "a\nb");
    assert.strictEqual(merge(0), "a\nb\nc");
  });

  it("insertion at the end of a text that ends with a line break", () => {
    // lines: ["a", ""] -> ["a", "b", ""]
    const { merge } = setup("a\n", "a\nb\n", [lc(1, 0, 2, 2)]);
    assert.strictEqual(merge(), "a\n");
    assert.strictEqual(merge(0), "a\nb\n");
  });

  it("deletion in the middle, at the beginning and at the end", () => {
    assert.strictEqual(setup("a\nb\nc", "a\nc", [lc(2, 2, 1, 0)]).merge(0), "a\nc");
    assert.strictEqual(setup("a\nb\nc", "b\nc", [lc(1, 1, 0, 0)]).merge(0), "b\nc");
    assert.strictEqual(setup("a\nb\nc", "a\nb", [lc(3, 3, 2, 0)]).merge(0), "a\nb");
    assert.strictEqual(setup("a\nb\nc", "a\nb", [lc(3, 3, 2, 0)]).merge(), "a\nb\nc");
  });

  it("trailing line break added / removed is a change of the (empty) last line", () => {
    // ["a"] -> ["a", ""]
    assert.strictEqual(setup("a", "a\n", [lc(1, 0, 2, 2)]).merge(0), "a\n");
    // ["a", ""] -> ["a"]
    assert.strictEqual(setup("a\n", "a", [lc(2, 2, 1, 0)]).merge(0), "a");
  });

  it("everything replaced, also from / to an empty text", () => {
    assert.strictEqual(setup("a\nb", "x", [lc(1, 2, 1, 1)]).merge(0), "x");
    assert.strictEqual(setup("", "x\ny", [lc(1, 1, 1, 2)]).merge(0), "x\ny");
    assert.strictEqual(setup("x\ny", "", [lc(1, 2, 1, 1)]).merge(0), "");
  });

  describe("several changes", () => {
    //            1    2    3    4    5    6
    const original = "one\ntwo\nthree\nfour\nfive\nsix";
    // replace 2, insert after 3, delete 5
    const modified = "one\nTWO\nthree\nnew\nfour\nsix";
    const lineChanges = [lc(2, 2, 2, 2), lc(3, 0, 4, 4), lc(5, 5, 5, 0)];

    it("each one alone", () => {
      const { merge } = setup(original, modified, lineChanges);
      assert.strictEqual(merge(0), "one\nTWO\nthree\nfour\nfive\nsix");
      assert.strictEqual(merge(1), "one\ntwo\nthree\nnew\nfour\nfive\nsix");
      assert.strictEqual(merge(2), "one\ntwo\nthree\nfour\nsix");
    });

    it("any subset, the order of the decisions does not matter", () => {
      const { merge } = setup(original, modified, lineChanges);
      assert.strictEqual(merge(2, 0), "one\nTWO\nthree\nfour\nsix");
      assert.strictEqual(merge(0, 2), merge(2, 0));
      assert.strictEqual(merge(1, 2), "one\ntwo\nthree\nnew\nfour\nsix");
    });

    it("all of them give the modified text, none gives the original", () => {
      const { merge } = setup(original, modified, lineChanges);
      assert.strictEqual(merge(0, 1, 2), modified);
      assert.strictEqual(merge(2, 1, 0), modified);
      assert.strictEqual(merge(), original);
    });

    it("adjacent changes: an insertion right before a replaced line", () => {
      // insert "x" after line 1, replace line 2
      const { merge } = setup("a\nb\nc", "a\nx\nB\nc", [lc(1, 0, 2, 2), lc(2, 2, 3, 3)]);
      assert.strictEqual(merge(0), "a\nx\nb\nc");
      assert.strictEqual(merge(1), "a\nB\nc");
      assert.strictEqual(merge(0, 1), "a\nx\nB\nc");
    });
  });

  it("an edited change puts its own lines in place of the change, next to accepted and pending ones", () => {
    const originalLines = splitLines("one\ntwo\nthree\nfour\nfive\nsix");
    const changes = lineChangesToDiffChanges(
      [lc(2, 2, 2, 2), lc(3, 0, 4, 4), lc(5, 5, 5, 0)],
      originalLines,
      splitLines("one\nTWO\nthree\nnew\nfour\nsix"),
      "t",
    );
    const withStatus = (index: number, patch: Partial<MonacoDiffChange>) =>
      changes.map((change): MonacoDiffChange => (change.index === index ? { ...change, ...patch } : change));
    const merge = (list: MonacoDiffChange[]) => mergeDiffChanges(originalLines, list).join("\n");

    // replacement edited
    assert.strictEqual(
      merge(withStatus(0, { status: "edited", editedLines: ["Two", "and a half"] })),
      "one\nTwo\nand a half\nthree\nfour\nfive\nsix",
    );
    // insertion edited
    assert.strictEqual(
      merge(withStatus(1, { status: "edited", editedLines: ["mine"] })),
      "one\ntwo\nthree\nmine\nfour\nfive\nsix",
    );
    // deletion edited: the line is neither kept nor removed, it is rewritten
    assert.strictEqual(
      merge(withStatus(2, { status: "edited", editedLines: ["FIVE"] })),
      "one\ntwo\nthree\nfour\nFIVE\nsix",
    );
    // no lines at all
    assert.strictEqual(merge(withStatus(0, { status: "edited", editedLines: [] })), "one\nthree\nfour\nfive\nsix");
  });

  it("line numbers outside of the text do not break the output", () => {
    const { merge } = setup("a\nb", "a\nb\nc", [lc(7, 0, 3, 3)]);
    assert.strictEqual(merge(0), "a\nb\nc");
    assert.strictEqual(merge(), "a\nb");
  });
});
