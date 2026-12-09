import { test, expect, type Page } from "@playwright/test";

import { collectPageErrors, getDiffState } from "../../../test/lib.ts";

/**
 * Resolve mode (`resolve` attribute): both sides editable, an arrow per difference on each side.
 *
 * NODE_API_PROTOCOL=http NODE_API_HOST=0.0.0.0 NODE_API_PORT=8089 /bin/bash playwright.sh -- web-component/web-component/resolve/index.e2e.ts
 *
 * The edit behind an arrow is covered without a browser in web-component/replaceLinesEdit.test.ts.
 */
const URL = "/web-component/web-component/resolve/index.html";

type Take = "takeOriginal" | "takeModified";

/**
 * Creates a `<composite-monaco-diff resolve>` with the two texts and resolves every difference, always the
 * first one of the current list, with the method `pick(step)` returns. Returns the two texts at the end.
 */
async function resolveAll(page: Page, original: string, modified: string, takes: Take[]) {
  return page.evaluate(
    async ({ original, modified, takes }) => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";
      const el = document.createElement("composite-monaco-diff") as any;
      el.setAttribute("resolve", "");
      el.setAttribute("language", "plaintext");
      el.original = original;
      el.modified = modified;

      let changeEvents = 0;
      el.addEventListener("change", () => (changeEvents += 1));

      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      let steps = 0;
      const counts: number[] = [];
      for (;;) {
        const changes = await el.whenChangesReady();
        counts.push(changes.length);
        if (changes.length === 0 || steps > 50) break;
        el[takes[steps % takes.length]!](changes[0].id);
        steps += 1;
      }

      const outcome = { original: el.original as string, modified: el.modified as string, steps, counts, changeEvents };
      wrapper.remove();
      return outcome;
    },
    { original, modified, takes },
  );
}

const cases: { name: string; original: string; modified: string }[] = [
  { name: "replacement", original: "a\nb\nc", modified: "a\nB\nc" },
  { name: "insertion in the middle", original: "a\nc", modified: "a\nb\nc" },
  { name: "deletion in the middle", original: "a\nb\nc", modified: "a\nc" },
  { name: "trailing newline added", original: "a\nb", modified: "a\nb\n" },
  { name: "trailing newline removed", original: "a\nb\n", modified: "a\nb" },
  { name: "line appended, no trailing newline", original: "a\nb", modified: "a\nb\nc" },
  { name: "line appended, trailing newline on both", original: "a\nb\n", modified: "a\nb\nc\n" },
  { name: "last line removed", original: "a\nb\nc", modified: "a\nb" },
  { name: "line inserted at the beginning", original: "b\nc", modified: "a\nb\nc" },
  { name: "first line removed", original: "a\nb\nc", modified: "b\nc" },
  { name: "from empty", original: "", modified: "a\nb\n" },
  { name: "to empty", original: "a\nb\n", modified: "" },
  { name: "everything different", original: "a\nb\nc\n", modified: "x\ny" },
  { name: "whitespace only difference", original: "a\nb\nc", modified: "a\n  b\nc" },
  {
    name: "several differences",
    original: "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten",
    modified: "first\none\nTWO\nthree\nfour\nfive\nnew\nsix\nseven\neight\nten\nlast",
  },
];

test.describe("api", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(URL, { waitUntil: "domcontentloaded" });
    await getDiffState(page);
  });

  for (const { name, original, modified } of cases) {
    test(`${name}: taking the original everywhere makes the modified side equal to the original`, async ({ page }) => {
      const outcome = await resolveAll(page, original, modified, ["takeOriginal"]);

      expect(outcome.counts[0]).toBeGreaterThan(0);
      expect(outcome.modified).toBe(original);
      expect(outcome.original).toBe(original);
      // one `change` event per arrow
      expect(outcome.changeEvents).toBe(outcome.steps);
    });

    test(`${name}: taking the modified everywhere makes the original side equal to the modified`, async ({ page }) => {
      const outcome = await resolveAll(page, original, modified, ["takeModified"]);

      expect(outcome.original).toBe(modified);
      expect(outcome.modified).toBe(modified);
    });
  }

  test("no error inside Monaco when an arrow removes the last line of a side", async ({ page }) => {
    // Monaco's own gutter between the panes used to throw "Illegal value for lineNumber" here
    const errors = collectPageErrors(page);

    const outcome = await resolveAll(page, "const a = 1;\nconst b = 2;", "const a = 10;\nconst b = 2;\nconst c = 3;", [
      "takeModified",
      "takeOriginal",
    ]);
    await page.waitForTimeout(500);

    expect(outcome.modified).toBe("const a = 10;\nconst b = 2;");
    expect(outcome.original).toBe(outcome.modified);
    expect(errors).toEqual([]);
  });

  test("mixed: every arrow removes one difference and both sides end up the same", async ({ page }) => {
    const { original, modified } = cases.at(-1)!;

    const outcome = await resolveAll(page, original, modified, ["takeModified", "takeOriginal"]);

    // 5 differences: first, TWO, new, nine, last - resolved one per step
    expect(outcome.counts).toEqual([5, 4, 3, 2, 1, 0]);
    expect(outcome.original).toBe(outcome.modified);
    // 0: "first" taken from modified, 1: "two" kept, 2: "new" taken, 3: "nine" kept, 4: "last" taken
    expect(outcome.original).toBe("first\none\ntwo\nthree\nfour\nfive\nnew\nsix\nseven\neight\nnine\nten\nlast");
  });

  test("both sides can be typed in, the attribute switches the mode on and off", async ({ page }) => {
    const outcome = await page.evaluate(async () => {
      const el = document.querySelector("composite-monaco-diff") as any;
      const { editor, monaco, original } = await el.whenReady();
      await el.whenChangesReady();

      const state = () => ({
        resolve: el.getManager().isResolveMode() as boolean,
        originalReadOnly: editor.getOriginalEditor().getOption(monaco.editor.EditorOption.readOnly) as boolean,
        modifiedReadOnly: editor.getModifiedEditor().getOption(monaco.editor.EditorOption.readOnly) as boolean,
        arrows: [
          el.shadowRoot.querySelectorAll(".composite-monaco-diff-take-original").length,
          el.shadowRoot.querySelectorAll(".composite-monaco-diff-take-modified").length,
        ],
      });
      const frame = () => new Promise((resolve) => setTimeout(resolve, 300));

      await frame();
      const on = state();

      // what typing in the original side does
      let events = 0;
      el.addEventListener("change", () => (events += 1));
      const typed = editor.getOriginalEditor().executeEdits("test", [
        { range: new monaco.Range(1, 1, 1, 1), text: "// typed on the left\n" },
      ]);
      const afterTyping = original.getLineContent(1);

      el.removeAttribute("resolve");
      await el.whenChangesReady();
      await frame();
      const off = state();

      el.setAttribute("resolve", "");
      await frame();
      const onAgain = state();

      return { on, typed, afterTyping, events, off, onAgain };
    });

    expect(outcome.on).toEqual({ resolve: true, originalReadOnly: false, modifiedReadOnly: false, arrows: [3, 3] });
    expect(outcome.typed).toBe(true);
    expect(outcome.afterTyping).toBe("// typed on the left");
    expect(outcome.events).toBe(1);
    // back to a read-only viewer without arrows
    expect(outcome.off).toEqual({ resolve: false, originalReadOnly: true, modifiedReadOnly: true, arrows: [0, 0] });
    expect(outcome.onAgain).toMatchObject({ resolve: true, originalReadOnly: false, modifiedReadOnly: false });
    expect(outcome.onAgain.arrows[0]).toBeGreaterThan(0);
    expect(outcome.onAgain.arrows[1]).toBe(outcome.onAgain.arrows[0]);
  });

  test("an arrow can be undone, an unknown id does nothing", async ({ page }) => {
    const outcome = await page.evaluate(async () => {
      const el = document.querySelector("composite-monaco-diff") as any;
      const { modified } = await el.whenReady();
      const changes = await el.whenChangesReady();
      const before = el.modified as string;

      const unknown = el.takeOriginal("nope") as boolean;
      const taken = el.takeOriginal(changes[0].id) as boolean;
      const after = el.modified as string;
      modified.undo();
      const undone = el.modified as string;

      return { unknown, taken, changed: after !== before, restored: undone === before, original: el.original === undone };
    });

    expect(outcome).toEqual({ unknown: false, taken: true, changed: true, restored: true, original: false });
  });
});

test.describe("demo page", () => {
  test("clicking the arrows on both sides resolves the differences", async ({ page }) => {
    const errors = collectPageErrors(page);

    await page.goto(URL);

    const initial = await getDiffState(page);
    expect(initial.readOnly).toBe(true); // the `editable` attribute is not set, `resolve` is what makes it editable

    const status = page.getByTestId("status");
    const takeOriginal = page.locator("composite-monaco-diff .composite-monaco-diff-take-original");
    const takeModified = page.locator("composite-monaco-diff .composite-monaco-diff-take-modified");

    await expect(status).toHaveText("3 differences left", { timeout: 15_000 });
    await expect(takeOriginal).toHaveCount(3);
    await expect(takeModified).toHaveCount(3);

    // 1st difference (version): the right side wins
    await takeModified.first().click();
    await expect(status).toHaveText("2 differences left");
    expect((await getDiffState(page)).original).toContain('version: "1.1.0"');

    // now the first one is the inserted "listening on" line: the left side wins, the line goes away
    await takeOriginal.first().click();
    await expect(status).toHaveText("1 difference left");
    expect((await getDiffState(page)).modified).not.toContain("listening on");

    // the removed console.log("stopped"): the right side wins
    await takeModified.first().click();
    await expect(status).toHaveText("Resolved - both sides are the same");
    await expect(takeOriginal).toHaveCount(0);
    await expect(takeModified).toHaveCount(0);

    const resolved = await getDiffState(page);
    expect(resolved.original).toBe(resolved.modified);
    expect(resolved.modified).toContain('version: "1.1.0"');
    expect(resolved.modified).not.toContain('console.log("stopped");');

    await expect
      .poll(() => page.evaluate(() => (document.getElementById("outcome") as any).value as string))
      .toBe(resolved.modified);

    await page.getByTestId("start-over").click();
    await expect(status).toHaveText("3 differences left");
    expect((await getDiffState(page)).original).toBe(initial.original);

    expect(errors).toEqual([]);
  });
});
