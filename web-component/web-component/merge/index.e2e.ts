import { test, expect, type Page } from "@playwright/test";

import { collectPageErrors, getDiffState } from "../../../test/lib.ts";

/**
 * Selective merge (accept / reject changes) against the real Monaco diff.
 *
 * NODE_API_PROTOCOL=http NODE_API_HOST=0.0.0.0 NODE_API_PORT=8089 /bin/bash playwright.sh -- web-component/web-component/merge/index.e2e.ts
 * NODE_API_PROTOCOL=http NODE_API_HOST=0.0.0.0 NODE_API_PORT=8089 /bin/bash playwright.sh -- --debug -- web-component/web-component/merge/index.e2e.ts
 *
 * Two groups:
 *   - "api": a fresh <composite-monaco-diff> is created inside the page for every scenario and driven
 *     only through its public API (the demo page is just a place where the component is loaded),
 *   - "demo page": the buttons of web-component/web-component/merge/index.html.
 *
 * The pure part (lines in, lines out) is covered without a browser in web-component/mergeDiffChanges.test.ts.
 */
const URL = "/web-component/web-component/merge/index.html";

/** What to do with the changes, in this order. A number is the index of a change. */
type Step =
  | ["accept", number]
  | ["reject", number]
  | ["edit", number, string | string[]]
  | "acceptAll"
  | "rejectAll"
  | "reset";

type ChangeInfo = {
  id: string;
  index: number;
  status: string;
  kind: string;
  originalLines: string[];
  modifiedLines: string[];
  editedLines: string[] | null;
};

type Outcome = {
  /** the changes right after the diff was computed */
  initial: ChangeInfo[];
  initialResult: string;
  /** the changes after all steps */
  changes: ChangeInfo[];
  result: string;
  /** getResult() after every step */
  results: string[];
  /** what the two sides contain at the end - must never be touched by accepting / rejecting */
  original: string;
  modified: string;
  events: { type: string; detail: any }[];
};

/**
 * Creates a new element with the two texts, waits for the diff, runs the steps and removes the element.
 * `options.manager` runs the same steps through `el.getManager()` instead of the element's own methods.
 */
async function merge(
  page: Page,
  original: string,
  modified: string,
  steps: Step[] = [],
  options: { manager?: boolean } = {},
): Promise<Outcome> {
  return page.evaluate(
    async ({ original, modified, steps, viaManager }) => {
      await customElements.whenDefined("composite-monaco-diff");

      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";

      const el = document.createElement("composite-monaco-diff") as any;
      el.setAttribute("language", "plaintext");
      el.original = original;
      el.modified = modified;

      const events: { type: string; detail: any }[] = [];
      for (const type of ["changesupdate", "changeresolve", "resultchange"]) {
        el.addEventListener(type, (event: CustomEvent) => {
          events.push({ type, detail: JSON.parse(JSON.stringify(event.detail)) });
        });
      }

      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      const initial = await el.whenChangesReady();
      const initialResult = el.getResult();

      const api = viaManager ? el.getManager() : el;

      const results: string[] = [];
      for (const step of steps) {
        if (step === "acceptAll") api.acceptAllChanges();
        else if (step === "rejectAll") api.rejectAllChanges();
        else if (step === "reset") api.resetChanges();
        else if (step[0] === "accept") api.acceptChange(initial[step[1]].id);
        else if (step[0] === "edit") api.editChange(initial[step[1]].id, step[2]);
        else api.rejectChange(initial[step[1]].id);

        results.push(api.getResult());
      }

      const outcome = {
        initial,
        initialResult,
        changes: api.getChanges(),
        result: el.result,
        results,
        original: el.original,
        modified: el.modified,
        events,
      };

      wrapper.remove();

      return JSON.parse(JSON.stringify(outcome));
    },
    { original, modified, steps, viaManager: options.manager === true },
  );
}

const statuses = (changes: ChangeInfo[]) => changes.map((change) => change.status);

test.describe("api", () => {
  test.beforeEach(async ({ page }) => {
    // The API tests need only the component, not the rest of the page (fonts, <ace-editor> and its CDN):
    // waiting for the full "load" of all of that in every test made random tests time out in parallel runs.
    await page.goto(URL, { waitUntil: "domcontentloaded" });
    // Monaco is loaded and the component works
    await getDiffState(page);
  });

  test("identical strings produce no changes", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nb\nc", ["acceptAll"]);

    expect(outcome.initial).toEqual([]);
    expect(outcome.result).toBe("a\nb\nc");
  });

  test("initially every change is pending and the result is the original", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nB\nc");

    expect(outcome.initial).toHaveLength(1);
    expect(outcome.initial[0]).toMatchObject({
      index: 0,
      status: "pending",
      kind: "replace",
      originalLines: ["b"],
      modifiedLines: ["B"],
      originalStartLineNumber: 2,
      originalEndLineNumber: 2,
      modifiedStartLineNumber: 2,
      modifiedEndLineNumber: 2,
    });
    expect(typeof outcome.initial[0]!.id).toBe("string");
    expect(outcome.initialResult).toBe("a\nb\nc");
  });

  test("a single replacement can be accepted", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nB\nc", [["accept", 0]]);

    expect(outcome.result).toBe("a\nB\nc");
    expect(statuses(outcome.changes)).toEqual(["accepted"]);
    // the two sides of the comparison are not edited by a resolution
    expect(outcome.original).toBe("a\nb\nc");
    expect(outcome.modified).toBe("a\nB\nc");
  });

  test("a single replacement can be rejected", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nB\nc", [["reject", 0]]);

    expect(outcome.result).toBe("a\nb\nc");
    expect(statuses(outcome.changes)).toEqual(["rejected"]);
  });

  test("an insertion can be accepted", async ({ page }) => {
    const outcome = await merge(page, "a\nc", "a\nb\nc", [["accept", 0]]);

    expect(outcome.initial[0]).toMatchObject({ kind: "insert", originalLines: [], modifiedLines: ["b"] });
    expect(outcome.result).toBe("a\nb\nc");
  });

  test("an insertion can be rejected", async ({ page }) => {
    const outcome = await merge(page, "a\nc", "a\nb\nc", [["reject", 0]]);

    expect(outcome.result).toBe("a\nc");
    expect(statuses(outcome.changes)).toEqual(["rejected"]);
  });

  test("a deletion can be accepted", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nc", [["accept", 0]]);

    expect(outcome.initial[0]).toMatchObject({ kind: "delete", originalLines: ["b"], modifiedLines: [] });
    expect(outcome.result).toBe("a\nc");
  });

  test("a deletion can be rejected", async ({ page }) => {
    const outcome = await merge(page, "a\nb\nc", "a\nc", [["reject", 0]]);

    expect(outcome.result).toBe("a\nb\nc");
  });

  test.describe("several independent changes", () => {
    const line = (n: number) => `line ${n}`;
    const originalLines = Array.from({ length: 30 }, (_, i) => line(i + 1));

    // 0: replace line 3, 1: insert after line 12, 2: delete line 20, 3: replace line 28
    const modifiedLines = originalLines.slice();
    modifiedLines[27] = "LINE 28";
    modifiedLines.splice(19, 1);
    modifiedLines.splice(12, 0, "inserted");
    modifiedLines[2] = "LINE 3";

    const original = originalLines.join("\n");
    const modified = modifiedLines.join("\n");

    const expected = (...accepted: number[]) => {
      const lines = originalLines.slice();
      if (accepted.includes(3)) lines[27] = "LINE 28";
      if (accepted.includes(2)) lines.splice(19, 1);
      if (accepted.includes(1)) lines.splice(12, 0, "inserted");
      if (accepted.includes(0)) lines[2] = "LINE 3";
      return lines.join("\n");
    };

    test("are detected separately, with ids that are unique and stay the same", async ({ page }) => {
      const outcome = await merge(page, original, modified, [["accept", 1]]);

      expect(outcome.initial.map((change) => change.kind)).toEqual(["replace", "insert", "delete", "replace"]);
      expect(new Set(outcome.initial.map((change) => change.id)).size).toBe(4);
      expect(outcome.changes.map((change) => change.id)).toEqual(outcome.initial.map((change) => change.id));
    });

    test("can be resolved individually", async ({ page }) => {
      for (const index of [0, 1, 2, 3]) {
        const outcome = await merge(page, original, modified, [["accept", index]]);

        expect(outcome.result, `only change ${index} accepted`).toBe(expected(index));
        expect(statuses(outcome.changes).filter((status) => status === "accepted")).toHaveLength(1);
      }
    });

    test("can be accepted and rejected in arbitrary order", async ({ page }) => {
      const outcome = await merge(page, original, modified, [
        ["accept", 3],
        ["reject", 1],
        ["accept", 0],
        ["accept", 2],
        // change of mind, both directions
        ["reject", 3],
        ["accept", 1],
      ]);

      expect(outcome.results).toEqual([
        expected(3),
        expected(3),
        expected(3, 0),
        expected(3, 0, 2),
        expected(0, 2),
        expected(0, 2, 1),
      ]);
      expect(statuses(outcome.changes)).toEqual(["accepted", "accepted", "accepted", "rejected"]);
      expect(outcome.original).toBe(original);
      expect(outcome.modified).toBe(modified);
    });

    test("the same result whatever the order of accepting was", async ({ page }) => {
      const a = await merge(page, original, modified, [
        ["accept", 0],
        ["accept", 2],
        ["accept", 3],
      ]);
      const b = await merge(page, original, modified, [
        ["accept", 3],
        ["accept", 2],
        ["accept", 0],
      ]);

      expect(a.result).toBe(expected(0, 2, 3));
      expect(b.result).toBe(a.result);
    });

    test("accepting all changes produces the modified string", async ({ page }) => {
      const outcome = await merge(page, original, modified, ["acceptAll"]);

      expect(outcome.result).toBe(modified);
      expect(statuses(outcome.changes)).toEqual(["accepted", "accepted", "accepted", "accepted"]);

      const oneByOne = await merge(page, original, modified, [
        ["accept", 2],
        ["accept", 0],
        ["accept", 3],
        ["accept", 1],
      ]);
      expect(oneByOne.result).toBe(modified);
    });

    test("rejecting all changes produces the original string", async ({ page }) => {
      const outcome = await merge(page, original, modified, ["acceptAll", "rejectAll"]);

      expect(outcome.result).toBe(original);
      expect(statuses(outcome.changes)).toEqual(["rejected", "rejected", "rejected", "rejected"]);
    });

    test("resetting restores the original string and pending statuses", async ({ page }) => {
      const outcome = await merge(page, original, modified, [["accept", 0], ["reject", 1], ["accept", 3], "reset"]);

      expect(outcome.result).toBe(original);
      expect(statuses(outcome.changes)).toEqual(["pending", "pending", "pending", "pending"]);
      expect(outcome.changes.map((change) => change.id)).toEqual(outcome.initial.map((change) => change.id));
    });

    test("the manager has the same API as the element", async ({ page }) => {
      const outcome = await merge(page, original, modified, [["accept", 1], ["reject", 0], "acceptAll", "reset"], {
        manager: true,
      });

      expect(outcome.results).toEqual([expected(1), expected(1), modified, original]);
    });

    test("events: changesupdate, changeresolve, resultchange", async ({ page }) => {
      const outcome = await merge(page, original, modified, [["accept", 1], ["reject", 0], "acceptAll", "reset"]);

      const id = (index: number) => outcome.initial[index]!.id;
      const short = outcome.events.map(({ type, detail }) => {
        if (type === "changesupdate") return `changesupdate ${statuses(detail.changes).join(",")}`;
        if (type === "resultchange") return `resultchange ${detail.result === original ? "original" : detail.result === modified ? "modified" : "mixed"}`;
        return `changeresolve ${detail.index} ${detail.previousStatus}->${detail.status}`;
      });

      expect(short).toEqual([
        // el.original = ... before the element was connected is not an event; the diff of the first texts is
        "changesupdate pending,pending,pending,pending",
        // accept 1
        "changeresolve 1 pending->accepted",
        "changesupdate pending,accepted,pending,pending",
        "resultchange mixed",
        // reject 0: the text stays the same, so no resultchange
        "changeresolve 0 pending->rejected",
        "changesupdate rejected,accepted,pending,pending",
        // acceptAll: one changeresolve per change that got a new status
        "changeresolve 0 rejected->accepted",
        "changeresolve 2 pending->accepted",
        "changeresolve 3 pending->accepted",
        "changesupdate accepted,accepted,accepted,accepted",
        "resultchange modified",
        // reset is not a resolution
        "changesupdate pending,pending,pending,pending",
        "resultchange original",
      ]);

      const firstResolve = outcome.events.find((event) => event.type === "changeresolve")!.detail;
      expect(firstResolve).toMatchObject({
        id: id(1),
        index: 1,
        previousStatus: "pending",
        status: "accepted",
        result: expected(1),
        change: { id: id(1), status: "accepted", kind: "insert" },
      });
    });
  });

  test.describe("editChange: a change resolved with own text", () => {
    const original = "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten";
    // 0: replace line 2, 1: insert after line 5, 2: delete line 9
    const modified = "one\nTWO\nthree\nfour\nfive\nnew\nsix\nseven\neight\nten";

    test("accept one side, then modify it further", async ({ page }) => {
      const outcome = await merge(page, original, modified, [
        ["accept", 0],
        ["edit", 0, "TWO, tuned by hand\nand one more line"],
      ]);

      expect(outcome.initial.map((change) => change.kind)).toEqual(["replace", "insert", "delete"]);
      expect(outcome.results).toEqual([
        "one\nTWO\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten",
        "one\nTWO, tuned by hand\nand one more line\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten",
      ]);
      expect(outcome.changes[0]).toMatchObject({
        status: "edited",
        editedLines: ["TWO, tuned by hand", "and one more line"],
        // what the two sides say is still there
        originalLines: ["two"],
        modifiedLines: ["TWO"],
      });
      expect(outcome.changes[0]!.id).toBe(outcome.initial[0]!.id);
      // the editor is not touched
      expect(outcome.original).toBe(original);
      expect(outcome.modified).toBe(modified);
    });

    test("works for an insertion and a deletion, together with accepted / rejected changes", async ({ page }) => {
      const outcome = await merge(page, original, modified, [
        ["edit", 2, "NINE"],
        ["edit", 1, ["mine", ""]],
        ["reject", 0],
        ["accept", 0],
      ]);

      expect(outcome.results).toEqual([
        "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nNINE\nten",
        "one\ntwo\nthree\nfour\nfive\nmine\n\nsix\nseven\neight\nNINE\nten",
        "one\ntwo\nthree\nfour\nfive\nmine\n\nsix\nseven\neight\nNINE\nten",
        "one\nTWO\nthree\nfour\nfive\nmine\n\nsix\nseven\neight\nNINE\nten",
      ]);
      expect(statuses(outcome.changes)).toEqual(["accepted", "edited", "edited"]);
    });

    test("an empty string leaves nothing in place of the change, [\"\"] leaves one empty line", async ({ page }) => {
      const outcome = await merge(page, original, modified, [
        ["edit", 0, ""],
        ["edit", 0, [""]],
      ]);

      expect(outcome.results).toEqual([
        "one\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten",
        "one\n\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten",
      ]);
    });

    test("accept, reject, the bulk methods and reset drop the edit", async ({ page }) => {
      const edit: Step = ["edit", 0, "mine"];
      const outcome = await merge(page, original, modified, [
        edit,
        ["accept", 0],
        edit,
        ["reject", 0],
        edit,
        "acceptAll",
        edit,
        "rejectAll",
        edit,
        "reset",
      ]);

      const edited = "one\nmine\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten";

      expect(outcome.results[0]).toBe(edited);
      expect(outcome.results[1]).toBe("one\nTWO\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten");
      expect(outcome.results[3]).toBe(original);
      expect(outcome.results[5]).toBe(modified);
      // the other two are still accepted here
      expect(outcome.results[6]).toBe("one\nmine\nthree\nfour\nfive\nnew\nsix\nseven\neight\nten");
      expect(outcome.results[7]).toBe(original);
      expect(outcome.results[9]).toBe(original);
      expect(outcome.changes.map((change) => change.editedLines)).toEqual([null, null, null]);
      expect(statuses(outcome.changes)).toEqual(["pending", "pending", "pending"]);
    });

    test("events: changeresolve with status edited, also for a second edit; the same text again is silent", async ({
      page,
    }) => {
      const outcome = await merge(page, original, modified, [
        ["edit", 0, "mine"],
        ["edit", 0, "mine"],
        ["edit", 0, "mine 2"],
      ]);

      const short = outcome.events.map(({ type, detail }) =>
        type === "changeresolve"
          ? `changeresolve ${detail.previousStatus}->${detail.status} ${detail.change.editedLines.join("|")}`
          : type,
      );

      expect(short).toEqual([
        "changesupdate",
        "changeresolve pending->edited mine",
        "changesupdate",
        "resultchange",
        "changeresolve edited->edited mine 2",
        "changesupdate",
        "resultchange",
      ]);
    });

    test("unknown id returns false, wrong content throws, the manager has the method too", async ({ page }) => {
      const outcome = await page.evaluate(async () => {
        const wrapper = document.createElement("div");
        wrapper.style.cssText = "width: 1000px; height: 300px;";
        const el = document.createElement("composite-monaco-diff") as any;
        el.original = "a\nb";
        el.modified = "a\nB";
        const detached = el.editChange("nope", "x");
        wrapper.appendChild(el);
        document.body.appendChild(wrapper);

        const changes = await el.whenChangesReady();
        const unknown = el.editChange("nope", "x");
        let thrown = "";
        try {
          el.editChange(changes[0].id, 5);
        } catch (error) {
          thrown = (error as Error).message;
        }
        const viaManager = el.getManager().editChange(changes[0].id, "mine");
        const result = el.result;

        // a new comparison forgets the edit
        el.modified = "a\nBB";
        const next = await el.whenChangesReady();

        wrapper.remove();
        return JSON.parse(JSON.stringify({ detached, unknown, thrown, viaManager, result, next }));
      });

      expect(outcome.detached).toBe(false);
      expect(outcome.unknown).toBe(false);
      expect(outcome.thrown).toContain("editChange: content must be a string or an array of strings");
      expect(outcome.viaManager).toBe(true);
      expect(outcome.result).toBe("a\nmine");
      expect(outcome.next[0]).toMatchObject({ status: "pending", editedLines: null });
    });
  });

  test.describe("newline and EOF edge cases", () => {
    const cases: { name: string; original: string; modified: string }[] = [
      { name: "trailing newline added", original: "a\nb", modified: "a\nb\n" },
      { name: "trailing newline removed", original: "a\nb\n", modified: "a\nb" },
      { name: "line appended, no trailing newline", original: "a\nb", modified: "a\nb\nc" },
      { name: "line appended, trailing newline on both", original: "a\nb\n", modified: "a\nb\nc\n" },
      { name: "last line removed, no trailing newline", original: "a\nb\nc", modified: "a\nb" },
      { name: "last line removed, trailing newline on both", original: "a\nb\nc\n", modified: "a\nb\n" },
      { name: "line inserted at the beginning", original: "b\nc", modified: "a\nb\nc" },
      { name: "first line removed", original: "a\nb\nc", modified: "b\nc" },
      { name: "from empty", original: "", modified: "a\nb\n" },
      { name: "to empty", original: "a\nb\n", modified: "" },
      { name: "blank lines added in the middle", original: "a\nb", modified: "a\n\n\nb" },
      { name: "everything different", original: "a\nb\nc\n", modified: "x\ny" },
      { name: "CRLF on both sides", original: "a\r\nb\r\nc\r\n", modified: "a\r\nB\r\nc\r\nd\r\n" },
      { name: "last line changed and trailing newline added", original: "a\nb", modified: "a\nB\n" },
    ];

    for (const { name, original, modified } of cases) {
      test(name, async ({ page }) => {
        const outcome = await merge(page, original, modified, ["acceptAll", "rejectAll", "reset"]);

        expect(outcome.initial.length).toBeGreaterThan(0);
        expect(outcome.initialResult).toBe(original);
        expect(outcome.results).toEqual([modified, original, original]);

        // one by one, last change first: every step has to give a text made of whole lines of both sides
        const steps: Step[] = outcome.initial.map((_, index): Step => ["accept", index]).reverse();
        const oneByOne = await merge(page, original, modified, steps);
        expect(oneByOne.result).toBe(modified);
      });
    }

    test("a change at the beginning and one at the end, resolved separately", async ({ page }) => {
      const body = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join("\n");
      const original = `${body}\n`;
      const modified = `first\n${body}\nlast\n`;

      const outcome = await merge(page, original, modified, [["accept", 1], ["reject", 1], ["accept", 0]]);

      expect(outcome.initial.map((change) => change.kind)).toEqual(["insert", "insert"]);
      expect(outcome.results).toEqual([`${body}\nlast\n`, `${body}\n`, `first\n${body}\n`]);
    });
  });

  test("changing either input resets the comparison session", async ({ page }) => {
    const outcome = await page.evaluate(async () => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";
      const el = document.createElement("composite-monaco-diff") as any;
      el.original = "a\nb\nc";
      el.modified = "a\nB\nc";
      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      const first = await el.whenChangesReady();
      el.acceptChange(first[0].id);
      const firstResult = el.result;

      // modified changes
      el.modified = "a\nb\nC";
      const rightAfter = { changes: el.getChanges().length, result: el.result };
      const second = await el.whenChangesReady();
      const staleAccept = el.acceptChange(first[0].id);
      const secondResult = el.result;
      el.acceptChange(second[0].id);
      const secondAccepted = el.result;

      // original changes
      el.original = "A\nb\nc";
      const third = await el.whenChangesReady();
      const thirdResult = el.result;

      // the same text again is not a change of the input: decisions stay
      el.acceptChange(third[0].id);
      el.original = "A\nb\nc";
      const afterSameText = el.getChanges();

      wrapper.remove();

      return JSON.parse(
        JSON.stringify({
          first,
          firstResult,
          rightAfter,
          second,
          staleAccept,
          secondResult,
          secondAccepted,
          third,
          thirdResult,
          afterSameText,
        }),
      );
    });

    expect(outcome.firstResult).toBe("a\nB\nc");

    // immediately after the input changed: nothing of the old session is left
    expect(outcome.rightAfter).toEqual({ changes: 0, result: "a\nb\nc" });

    expect(outcome.second).toHaveLength(1);
    expect(outcome.second[0]).toMatchObject({ status: "pending", originalLines: ["c"], modifiedLines: ["C"] });
    expect(outcome.second[0].id).not.toBe(outcome.first[0].id);
    // an id of the previous session resolves nothing
    expect(outcome.staleAccept).toBe(false);
    expect(outcome.secondResult).toBe("a\nb\nc");
    expect(outcome.secondAccepted).toBe("a\nb\nC");

    expect(outcome.third.map((change: ChangeInfo) => change.status)).toEqual(
      outcome.third.map(() => "pending"),
    );
    expect(outcome.third.length).toBeGreaterThan(0);
    expect(outcome.thirdResult).toBe("A\nb\nc");

    expect(outcome.afterSameText[0].status).toBe("accepted");
  });

  test("typing in an editable editor starts a new session too", async ({ page }) => {
    const outcome = await page.evaluate(async () => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";
      const el = document.createElement("composite-monaco-diff") as any;
      el.setAttribute("editable", "");
      el.original = "a\nb";
      el.modified = "a\nB";
      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      const first = await el.whenChangesReady();
      el.acceptChange(first[0].id);

      // what a keystroke does: an edit operation on the modified model
      const { modified, monaco } = await el.whenReady();
      modified.applyEdits([{ range: new monaco.Range(1, 1, 1, 2), text: "A" }]);

      const second = await el.whenChangesReady();
      const result = el.result;
      el.acceptAllChanges();
      const accepted = el.result;

      wrapper.remove();

      return JSON.parse(JSON.stringify({ second, result, accepted }));
    });

    expect(outcome.second.map((change: ChangeInfo) => change.status)).toEqual(outcome.second.map(() => "pending"));
    expect(outcome.result).toBe("a\nb");
    expect(outcome.accepted).toBe("A\nB");
  });

  test("works before the element is connected and before the editor is ready", async ({ page }) => {
    const outcome = await page.evaluate(async () => {
      const el = document.createElement("composite-monaco-diff") as any;
      el.original = "one";
      el.modified = "two";

      const detached = {
        changes: el.getChanges(),
        result: el.result,
        accept: el.acceptChange("nope"),
      };
      el.acceptAllChanges();
      el.resetChanges();

      const pending = el.whenChangesReady();

      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";
      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      // connected, Monaco not created yet for this element
      const connecting = { changes: el.getChanges(), result: el.getManager().getResult() };

      const changes = await pending;

      wrapper.remove();

      return JSON.parse(JSON.stringify({ detached, connecting, changes }));
    });

    expect(outcome.detached).toEqual({ changes: [], result: "one", accept: false });
    expect(outcome.connecting).toEqual({ changes: [], result: "one" });
    expect(outcome.changes).toHaveLength(1);
  });

  test("a recomputed diff does not drop decisions (option switched after a change was accepted)", async ({
    page,
  }) => {
    const outcome = await page.evaluate(async () => {
      const wrapper = document.createElement("div");
      wrapper.style.cssText = "width: 1000px; height: 300px;";
      const el = document.createElement("composite-monaco-diff") as any;
      el.original = "a\nb\nc\nd\ne\nf\ng\nh";
      el.modified = "a\nB\nc\nd\ne\nf\n  g\nh";
      wrapper.appendChild(el);
      document.body.appendChild(wrapper);

      const before = await el.whenChangesReady();
      el.acceptChange(before[0].id);

      const { editor } = await el.whenReady();
      const updated = new Promise<void>((resolve) => editor.onDidUpdateDiff(() => resolve()));
      // "  g" vs "g" becomes a change for Monaco now
      editor.updateOptions({ ignoreTrimWhitespace: false });
      await updated;

      const monacoCount = editor.getLineChanges().length;
      const after = el.getChanges();
      const result = el.result;

      wrapper.remove();

      return JSON.parse(JSON.stringify({ before, monacoCount, after, result }));
    });

    expect(outcome.before).toHaveLength(1);
    expect(outcome.monacoCount).toBe(2);
    // frozen after the first decision: same single change, still accepted
    expect(outcome.after).toHaveLength(1);
    expect(outcome.after[0]).toMatchObject({ id: outcome.before[0].id, status: "accepted" });
  });
});

test.describe("demo page", () => {
  test("accept / reject buttons, bulk buttons, reset and new texts", async ({ page }) => {
    const errors = collectPageErrors(page);

    await page.goto(URL);

    const state = await getDiffState(page);
    expect(state.editors).toBe(1);

    const result = () => page.evaluate(() => (document.querySelector("composite-monaco-diff") as any).result as string);

    const summary = page.getByTestId("summary");

    await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 3 pending");
    expect(await result()).toBe(state.original);
    expect(await result()).toContain('version: "1.0.0"');

    // 0: version replaced, 1: line inserted, 2: line deleted
    await page.getByTestId("accept-0").click();

    await expect(page.getByTestId("status-0")).toHaveText("accepted");
    await expect(summary).toHaveText("3 changes: 1 accepted, 0 rejected, 2 pending");
    expect(await result()).toContain('version: "1.1.0"');
    expect(await result()).not.toContain("listening on");
    expect(await result()).toContain('console.log("stopped");');

    await page.getByTestId("reject-1").click();
    await page.getByTestId("accept-2").click();

    await expect(summary).toHaveText("3 changes: 2 accepted, 1 rejected, 0 pending");
    expect(await result()).not.toContain("listening on");
    expect(await result()).not.toContain('console.log("stopped");');

    // the merged text is shown in the <ace-editor>
    await expect
      .poll(() => page.evaluate(() => (document.getElementById("result") as any).value as string))
      .toBe(await result());

    await page.getByTestId("accept-all").click();
    await expect(summary).toHaveText("3 changes: 3 accepted, 0 rejected, 0 pending");
    expect(await result()).toBe(state.modified);

    await page.getByTestId("reject-all").click();
    await expect(summary).toHaveText("3 changes: 0 accepted, 3 rejected, 0 pending");
    expect(await result()).toBe(state.original);

    await page.getByTestId("reset").click();
    await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 3 pending");

    // accept a side, then modify it by hand: the Edit box starts with what the change contributes now
    await page.getByTestId("accept-0").click();
    await page.getByTestId("edit-0").click();
    await expect(page.getByTestId("edit-text-0")).toHaveValue('  version: "1.1.0",');
    await page.getByTestId("edit-text-0").fill('  version: "2.0.0-rc.1",');
    await page.getByTestId("save-0").click();

    await expect(page.getByTestId("status-0")).toHaveText("edited");
    await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 2 pending, 1 edited");
    expect(await result()).toContain('  version: "2.0.0-rc.1",');
    expect(await result()).not.toContain('version: "1.');
    await expect(page.getByTestId("edit-text-0")).toHaveCount(0);

    await page.getByTestId("reset").click();
    await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 3 pending");

    // the editor still shows what it was given
    const untouched = await getDiffState(page);
    expect(untouched.original).toBe(state.original);
    expect(untouched.modified).toBe(state.modified);

    // new texts: a new comparison, everything pending
    await page.getByTestId("accept-0").click();
    await page.getByTestId("other-sample").click();

    await expect(summary).toHaveText(/^[1-9]\d* changes: 0 accepted, 0 rejected, [1-9]\d* pending$/);
    expect(await result()).toBe("function sum(a, b) {\n  return a + b;\n}\n\nsum(1, 2);");

    await page.getByTestId("accept-all").click();
    await expect
      .poll(result)
      .toBe("function sum(...numbers) {\n  return numbers.reduce((a, b) => a + b, 0);\n}\n\nsum(1, 2, 3);\n");

    expect(errors).toEqual([]);
  });
});
