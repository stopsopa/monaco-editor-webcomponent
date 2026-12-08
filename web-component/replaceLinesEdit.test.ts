import assert from "node:assert";
import { describe, it } from "node:test";

import { replaceLinesEdit, splitLines } from "./MonacoDiffManager.ts";

/**
 * Run after a build (MonacoDiffManager.ts imports the compiled ./trimLeft.js):
 *
 * node --test web-component/replaceLinesEdit.test.ts
 *
 * replaceLinesEdit() produces the edit behind the "take this" arrows of resolve mode. Here it is applied
 * to a plain string through a minimal stand-in for a Monaco model (1-based lines and columns).
 * The same against real Monaco: web-component/web-component/resolve/index.e2e.ts
 */
function replace(text: string, from: number, to: number, lines: string[]): string {
  const textLines = splitLines(text);

  const model = {
    getLineCount: () => textLines.length,
    getLineMaxColumn: (lineNumber: number) => textLines[lineNumber - 1]!.length + 1,
  };

  const edit = replaceLinesEdit(model, from, to, lines);
  if (!edit) return text;

  const offset = (lineNumber: number, column: number) =>
    textLines.slice(0, lineNumber - 1).reduce((sum, line) => sum + line.length + 1, 0) + column - 1;

  const { range } = edit;

  return (
    text.slice(0, offset(range.startLineNumber, range.startColumn)) +
    edit.text +
    text.slice(offset(range.endLineNumber, range.endColumn))
  );
}

describe("replaceLinesEdit", () => {
  it("replaces lines with other lines", () => {
    assert.strictEqual(replace("a\nb\nc", 1, 2, ["B"]), "a\nB\nc");
    assert.strictEqual(replace("a\nb\nc", 0, 2, ["X", "Y", "Z"]), "X\nY\nZ\nc");
    assert.strictEqual(replace("a\nb\nc", 2, 3, ["C"]), "a\nb\nC");
    assert.strictEqual(replace("a\nb\nc", 0, 3, ["x"]), "x");
  });

  it("inserts lines: at the beginning, in the middle, after the last line", () => {
    assert.strictEqual(replace("a\nb", 0, 0, ["x"]), "x\na\nb");
    assert.strictEqual(replace("a\nb", 1, 1, ["x", "y"]), "a\nx\ny\nb");
    assert.strictEqual(replace("a\nb", 2, 2, ["x"]), "a\nb\nx");
    // the text ends with a line break: the last line is the empty one
    assert.strictEqual(replace("a\n", 1, 1, ["b"]), "a\nb\n");
    assert.strictEqual(replace("a", 1, 1, [""]), "a\n");
  });

  it("removes lines: at the beginning, in the middle, at the end, all of them", () => {
    assert.strictEqual(replace("a\nb\nc", 0, 1, []), "b\nc");
    assert.strictEqual(replace("a\nb\nc", 1, 2, []), "a\nc");
    assert.strictEqual(replace("a\nb\nc", 2, 3, []), "a\nb");
    assert.strictEqual(replace("a\nb\n", 2, 3, []), "a\nb");
    assert.strictEqual(replace("a\nb", 0, 2, []), "");
  });

  it("nothing to insert into an empty range is no edit", () => {
    assert.strictEqual(replaceLinesEdit({ getLineCount: () => 2, getLineMaxColumn: () => 1 }, 1, 1, []), null);
  });
});
