import { test, expect, type Page } from "@playwright/test";

import { collectPageErrors, expectEditorBackground, getDiffState } from "../test/lib.ts";

/**
 * The dashboard (index.html) and the demo pages it leads to. Every demo exists in two flavours which have to
 * behave the same, so every test below runs twice: against the native JS page and against the React page.
 *
 * NODE_API_PROTOCOL=http NODE_API_HOST=0.0.0.0 NODE_API_PORT=8089 /bin/bash playwright.sh -- demo/demos.e2e.ts
 *
 * The list of the demos: demo/demos.ts. The component itself is tested in web-component/ (*.e2e.ts, *.test.ts).
 */
const SLUGS = [
  "basic",
  "texts",
  "options",
  "size",
  "editable",
  "resolve",
  "merge",
  "monaco-api",
  "url-state",
  "manager",
  "script-tag",
];

const FLAVOURS = {
  vanilla: { url: (slug: string) => `/demo/vanilla/${slug}.html`, other: "react" },
  react: { url: (slug: string) => `/vite-project/dist/react/${slug}.html`, other: "vanilla" },
} as const;

type Flavour = keyof typeof FLAVOURS;

const EDITOR_TIMEOUT = 15_000;

/** waits for the first Monaco diff editor of the page: in a shadow root or (MonacoDiffManager) in the light DOM */
async function editorReady(page: Page) {
  await expect(page.locator(".monaco-diff-editor").first()).toBeVisible({ timeout: EDITOR_TIMEOUT });
}

/** waits until every editor of the page has compared its texts: nothing of Monaco is in progress any more */
const allCompared = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll("composite-monaco-diff")].map((element) =>
        (element as HTMLElement & { whenChangesReady: () => Promise<unknown> }).whenChangesReady(),
      ),
    ).then(() => undefined),
  );

const aceValue = (page: Page) =>
  page.evaluate(() => (document.querySelector('[data-testid="code"]') as HTMLElement & { value: string }).value);

/** language of the right side of the first editor of a page, also of one mounted without the custom element */
const modifiedLanguage = (page: Page) =>
  page.locator(".monaco-diff-editor .editor.modified").first().getAttribute("data-mode-id");

test.describe("dashboard", () => {
  test("lists every demo in both flavours and none of the links is broken", async ({ page, request }) => {
    const errors = collectPageErrors(page);

    await page.goto("/index.html");

    await expect(page.locator("#demos tbody tr")).toHaveCount(SLUGS.length);

    for (const slug of SLUGS) {
      for (const flavour of ["vanilla", "react"] as const) {
        const link = page.getByTestId(`${flavour}-${slug}`);

        await expect(link).toHaveAttribute("href", `.${FLAVOURS[flavour].url(slug)}`);

        const href = await link.evaluate((element) => (element as HTMLAnchorElement).href);

        expect((await request.get(href)).status(), href).toBe(200);
      }
    }

    await page.getByTestId("react-options").click();

    await expect(page).toHaveURL(FLAVOURS.react.url("options"));

    await page.getByTestId("up").click();

    await expect(page).toHaveURL("/index.html");

    expect(errors).toEqual([]);
  });

  test("the open tab is kept in the url", async ({ page }) => {
    await page.goto("/index.html");

    await page.getByTestId("tab-skills").click();

    await expect(page).toHaveURL("/index.html?t=1");

    await expect(page.getByTestId("skill-install-monaco-wc-react")).toHaveValue(
      "npx skills add stopsopa/monaco-editor-webcomponent -s monaco-wc-react -a claude-code universal -y",
    );

    await page.reload();

    await expect(page.getByTestId("skill-monaco-wc-vanilla")).toBeVisible();

    // a tab is a step in the history
    await page.goBack();

    await expect(page).toHaveURL("/index.html");
    await expect(page.locator("#demos")).toBeVisible();
  });

  test("skills: 'Install globally' adds -g to every install command and is kept in the url", async ({ page }) => {
    const command = (name: string) =>
      `npx skills add stopsopa/monaco-editor-webcomponent -s ${name} -a claude-code universal -y`;

    await page.goto("/index.html?t=1");

    await page.getByTestId("skill-global").check();

    await expect(page).toHaveURL("/index.html?g=1&t=1");

    for (const name of ["monaco-wc-vanilla", "monaco-wc-react"]) {
      await expect(page.getByTestId(`skill-install-${name}`)).toHaveValue(`${command(name)} -g`);
      await expect(page.getByTestId(`skill-install-${name}-copy`)).toHaveAttribute("data-copy", `${command(name)} -g`);
    }

    // the command installing both skills
    await expect(page.getByTestId("skill-install-all")).toHaveValue(
      "npx skills add stopsopa/monaco-editor-webcomponent -a claude-code universal --all -y -g",
    );

    // the name of a skill is not a command
    await expect(page.getByTestId("skill-name-monaco-wc-react")).toHaveValue("monaco-wc-react");

    await page.reload();

    await expect(page.getByTestId("skill-global")).toBeChecked();
    await expect(page.getByTestId("skill-install-monaco-wc-react")).toHaveValue(`${command("monaco-wc-react")} -g`);

    await page.getByTestId("skill-global").uncheck();

    await expect(page).toHaveURL("/index.html?t=1");
    await expect(page.getByTestId("skill-install-monaco-wc-react")).toHaveValue(command("monaco-wc-react"));
  });
});

for (const flavour of ["vanilla", "react"] as Flavour[]) {
  const url = FLAVOURS[flavour].url;
  const other = FLAVOURS[FLAVOURS[flavour].other];

  test.describe(flavour, () => {
    for (const slug of SLUGS) {
      test(`${slug}: renders an editor, shows its code, links to the other flavour`, async ({ page }) => {
        const errors = collectPageErrors(page);

        await page.goto(url(slug));

        await editorReady(page);

        // the open tab is in the url, and it is a step in the history
        await page.getByTestId("tab-code").click();

        await expect(page).toHaveURL(`${url(slug)}?t=1`);

        await expect.poll(() => aceValue(page)).not.toBe("");

        const code = await aceValue(page);

        if (flavour === "react") {
          expect(code).toContain('from "composite-monaco-diff/');
        } else {
          // a complete page, with no path of this repository left in it
          expect(code).toContain("<!doctype html>");
          expect(code).not.toContain("../");
          expect(code).toContain("https://stopsopa.github.io/monaco-editor-webcomponent/web-component/");
        }

        // the other flavour opens in the same state
        await page.getByTestId("other-flavour").click();

        await expect(page).toHaveURL(`${other.url(slug)}?t=1`);
        await expect(page.getByTestId("code")).toBeVisible();

        // ... and leads back
        await page.getByTestId("other-flavour").click();

        await expect(page).toHaveURL(`${url(slug)}?t=1`);
        await expect(page.getByTestId("code")).toBeVisible();

        // every page on the way back is awaited: leaving a page which still loads aborts its requests,
        // and an aborted fetch of the native JS page is reported as the page error "Failed to fetch"
        await page.goBack();

        await expect(page).toHaveURL(`${other.url(slug)}?t=1`);
        await expect(page.getByTestId("code")).toBeVisible();

        await page.goBack();

        await expect(page).toHaveURL(`${url(slug)}?t=1`);
        await expect(page.getByTestId("code")).toBeVisible();

        await page.goBack();

        await expect(page).toHaveURL(url(slug));
        await editorReady(page);

        expect(errors).toEqual([]);
      });
    }

    test("navigation: previous / next demo and the dashboard", async ({ page }) => {
      await page.goto(url("basic"));

      await expect(page.getByTestId("prev")).toHaveCount(0);

      await page.getByTestId("next").click();

      await expect(page).toHaveURL(url("texts"));

      await page.getByTestId("prev").click();

      await expect(page).toHaveURL(url("basic"));

      await page.getByTestId("up").click();

      await expect(page).toHaveURL("/index.html");

      await page.goto(url(SLUGS[SLUGS.length - 1]));

      await expect(page.getByTestId("next")).toHaveCount(0);
    });

    test("basic: both texts are in the editor, read-only", async ({ page }) => {
      await page.goto(url("basic"));

      const state = await getDiffState(page);

      expect(state.original).toBe(
        'const config = {\n  name: "demo",\n  version: "1.0.0",\n};\n\nexport default config;',
      );
      expect(state.modified).toContain("port: 8080,");
      expect(state.readOnly).toBe(true);
      expect(state.editors).toBe(1);
    });

    test("script-tag: the texts have the closing tag of a script", async ({ page }) => {
      const errors = collectPageErrors(page);

      await page.goto(url("script-tag"));

      const original = "<p>one</p>\n<script>console.log(1);</script>";
      const modified = "<p>two</p>\n<script>console.log(2);</script>";

      // native JS: the 1st editor has its texts in the markup (data-lt + &lt;), the 2nd from the properties
      for (let index = 0; index < (flavour === "vanilla" ? 2 : 1); index += 1) {
        const state = await getDiffState(page, index);

        expect(state.original).toBe(original);
        expect(state.modified).toBe(modified);
      }

      await expect(page.locator("#output")).toContainText(modified);

      expect(errors).toEqual([]);
    });

    test("texts: another sample replaces the texts and the language, and is kept in the url", async ({ page }) => {
      await page.goto(url("texts"));

      expect((await getDiffState(page)).modifiedLanguage).toBe("javascript");

      await page.getByTestId("knob-sample").selectOption("json");

      await expect(page).toHaveURL(`${url("texts")}?s=json`);

      await expect.poll(async () => (await getDiffState(page)).modifiedLanguage).toBe("json");

      expect((await getDiffState(page)).original).toBe('{\n  "name": "demo",\n  "private": true\n}');

      // a link opens in that state
      await page.goto(`${url("texts")}?s=sum`);

      await expect(page.getByTestId("knob-sample")).toHaveValue("sum");

      const state = await getDiffState(page);

      expect(state.originalLanguage).toBe("typescript");
      expect(state.modified).toContain("numbers.reduce");
    });

    test("options: language and theme reach the editor and the url, the other flavour opens in the same state", async ({
      page,
    }) => {
      await page.goto(url("options"));

      await expectEditorBackground(page, "rgb(255, 255, 254)");

      await page.getByTestId("knob-language").selectOption("typescript");
      await page.getByTestId("knob-theme").selectOption("vs-dark");

      await expect(page).toHaveURL(`${url("options")}?l=typescript&th=vs-dark`);

      await expectEditorBackground(page, "rgb(30, 30, 30)");

      expect((await getDiffState(page)).modifiedLanguage).toBe("typescript");

      await page.getByTestId("other-flavour").click();

      await expect(page).toHaveURL(`${other.url("options")}?l=typescript&th=vs-dark`);

      await expect(page.getByTestId("knob-language")).toHaveValue("typescript");
      await expect(page.getByTestId("knob-theme")).toHaveValue("vs-dark");

      await expectEditorBackground(page, "rgb(30, 30, 30)");

      expect((await getDiffState(page)).originalLanguage).toBe("typescript");

      // the default is not written to the url
      await page.getByTestId("knob-theme").selectOption("vs");

      await expect(page).toHaveURL(`${other.url("options")}?l=typescript`);
    });

    test("options: broken values in the url fall back to the defaults", async ({ page }) => {
      await page.goto(`${url("options")}?l=nope&th=bogus&t=7`);

      await expect(page.getByTestId("knob-language")).toHaveValue("javascript");
      await expect(page.getByTestId("knob-theme")).toHaveValue("vs");

      await expectEditorBackground(page, "rgb(255, 255, 254)");

      expect((await getDiffState(page)).modifiedLanguage).toBe("javascript");
    });

    test("size: the editor follows its parent", async ({ page }) => {
      await page.goto(`${url("size")}?h=200`);

      await getDiffState(page);

      const height = async () => Math.round((await page.locator("composite-monaco-diff").boundingBox())!.height);

      await expect.poll(height).toBe(200);

      await page.getByTestId("knob-height").fill("420");
      await page.getByTestId("knob-width").fill("50");

      await expect.poll(height).toBe(420);

      await expect(page).toHaveURL(`${url("size")}?w=50&h=420`);

      const box = (await page.locator("composite-monaco-diff").boundingBox())!;
      const parent = (await page.locator("#example").boundingBox())!;

      expect(Math.round((box.width / parent.width) * 100)).toBe(50);
    });

    test("editable: typing is reported, switching the attribute off makes a viewer again", async ({ page }) => {
      await page.goto(url("editable"));

      expect((await getDiffState(page)).readOnly).toBe(false);

      await expect(page.locator("#output")).toContainText("port: 8080,");

      await page.locator("composite-monaco-diff .editor.modified .view-lines").click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type("// typed");

      await expect(page.locator("#output")).toContainText("// typed");
      await expect(page.locator("#count")).not.toHaveText("0");

      expect((await getDiffState(page)).modified).toContain("// typed");

      await page.getByTestId("knob-editable").uncheck();

      await expect(page).toHaveURL(`${url("editable")}?e=0`);

      await expect.poll(async () => (await getDiffState(page)).readOnly).toBe(true);
    });

    test("resolve: the buttons press the arrows until both sides are the same", async ({ page }) => {
      await page.goto(url("resolve"));

      const status = page.locator("#status");

      await expect(status).toHaveText("3 differences left", { timeout: EDITOR_TIMEOUT });
      await expect(page.locator("#outcome")).toHaveText("");

      const initial = await getDiffState(page);

      await page.locator("#keep-left").click();

      await expect(status).toHaveText("Resolved - both sides are the same");

      const resolved = await getDiffState(page);

      expect(resolved.original).toBe(initial.original);
      expect(resolved.modified).toBe(initial.original);

      await expect(page.locator("#outcome")).toContainText('console.log("stopped");');

      await page.locator("#start-over").click();

      await expect(status).toHaveText("3 differences left");

      expect((await getDiffState(page)).modified).toBe(initial.modified);

      await page.locator("#keep-right").click();

      await expect(status).toHaveText("Resolved - both sides are the same");

      expect((await getDiffState(page)).original).toBe(initial.modified);
    });

    test("merge: accept / reject / own text build the result, the two sides stay as they were", async ({ page }) => {
      await page.goto(url("merge"));

      const summary = page.locator("#summary");
      const result = page.locator("#result");
      const item = (index: number) => page.locator("#changes li").nth(index);

      await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 0 edited, 3 pending", {
        timeout: EDITOR_TIMEOUT,
      });

      const initial = await getDiffState(page);

      await expect(result).toHaveText(initial.original);

      await item(0).getByRole("button", { name: "Accept", exact: true }).click();
      await item(2).getByRole("button", { name: "Reject", exact: true }).click();

      await expect(summary).toHaveText("3 changes: 1 accepted, 1 rejected, 0 edited, 1 pending");
      await expect(result).toContainText('version: "1.1.0"');
      await expect(result).toContainText('console.log("stopped");');

      await item(1).getByRole("button", { name: "Accept + annotate" }).click();

      await expect(summary).toHaveText("3 changes: 1 accepted, 1 rejected, 1 edited, 0 pending");
      await expect(result).toContainText("// reviewed");

      await page.locator("#accept-all").click();

      await expect(summary).toHaveText("3 changes: 3 accepted, 0 rejected, 0 edited, 0 pending");
      await expect(result).toHaveText(initial.modified);

      await page.locator("#reject-all").click();

      await expect(result).toHaveText(initial.original);

      await page.locator("#reset").click();

      await expect(summary).toHaveText("3 changes: 0 accepted, 0 rejected, 0 edited, 3 pending");

      // neither side was edited
      const state = await getDiffState(page);

      expect(state.original).toBe(initial.original);
      expect(state.modified).toBe(initial.modified);
    });

    test("monaco-api: an option, the navigation and an event of Monaco", async ({ page }) => {
      await page.goto(url("monaco-api"));

      await getDiffState(page);

      // the class Monaco gives its diff editor while it shows two columns
      const sideBySide = () => page.locator("composite-monaco-diff .monaco-diff-editor.side-by-side").count();

      await expect.poll(sideBySide).toBe(1);

      await page.getByTestId("knob-inline").check();

      await expect(page).toHaveURL(`${url("monaco-api")}?in=1`);

      await expect.poll(sideBySide).toBe(0);

      await page.getByTestId("knob-inline").uncheck();

      await expect.poll(sideBySide).toBe(1);

      await expect(page.locator("#position")).toHaveText("-");

      // goToDiff() of Monaco needs the diff, which is computed again after the option was switched
      await expect(async () => {
        await page.locator("#next").click();

        await expect(page.locator("#position")).toContainText("of 17, column", { timeout: 500 });
      }).toPass();
    });

    test("url-state: editors, their languages and texts are in the url and survive a reload", async ({ page }) => {
      const errors = collectPageErrors(page);

      await page.goto(url("url-state"));

      await getDiffState(page);

      await expect(page.locator("composite-monaco-diff")).toHaveCount(1);

      // adding keeps editor 1 (it has only default values, so no keys of its own in the url)
      await page.locator("#add").click();

      await expect(page).toHaveURL(`${url("url-state")}?i=1,2`);
      await expect(page.locator("composite-monaco-diff")).toHaveCount(2);

      await page.getByLabel("Language of editor 2").selectOption("json");

      await expect(page).toHaveURL(`${url("url-state")}?i=1,2&l-2=json`);

      await expect.poll(async () => (await getDiffState(page, 1)).modifiedLanguage).toBe("json");

      expect((await getDiffState(page, 0)).modifiedLanguage).toBe("javascript");

      // text typed into editor 2: compressed, under its own key
      await page.locator("composite-monaco-diff").nth(1).locator(".editor.modified .view-lines").click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type("// typed");

      await expect(page).toHaveURL(/[?&]m-2=[^&]+/);

      await page.reload();

      await expect(page.locator("composite-monaco-diff")).toHaveCount(2);

      expect((await getDiffState(page, 1)).modified).toContain("// typed");
      expect((await getDiffState(page, 1)).modifiedLanguage).toBe("json");
      expect((await getDiffState(page, 0)).modified).not.toContain("// typed");

      // the other flavour reads the same url
      await page.getByTestId("other-flavour").click();

      await expect(page).toHaveURL(
        new RegExp(`${other.url("url-state").replaceAll(".", "\\.")}\\?i=1,2&l-2=json&m-2=`),
      );
      await expect(page.locator("composite-monaco-diff")).toHaveCount(2);

      expect((await getDiffState(page, 1)).modified).toContain("// typed");

      await page.goBack();

      await expect(page).toHaveURL(new RegExp(`${url("url-state").replaceAll(".", "\\.")}\\?i=1,2&l-2=json&m-2=`));

      await allCompared(page);

      // removing an editor removes its keys. What is left, "only editor 1", is the default: nothing in the url
      await page.locator("section").nth(1).getByRole("button", { name: "Remove" }).click();

      await expect(page).toHaveURL(url("url-state"));
      await expect(page.locator("composite-monaco-diff")).toHaveCount(1);

      // no editors at all is a state too (not the default one)
      await page.locator("section").getByRole("button", { name: "Remove" }).click();

      await expect(page).toHaveURL(`${url("url-state")}?i=`);
      await expect(page.locator("composite-monaco-diff")).toHaveCount(0);

      await page.locator("#add").click();

      await expect(page).toHaveURL(url("url-state"));
      await expect(page.locator("composite-monaco-diff")).toHaveCount(1);

      expect(errors).toEqual([]);
    });

    test("url-state: broken values in the url never reach the editor", async ({ page }) => {
      await page.goto(`${url("url-state")}?i=2,x,-1&l-2=nope&m-2=%%%`);

      await expect(page.locator("composite-monaco-diff")).toHaveCount(1);

      const state = await getDiffState(page);

      expect(state.modifiedLanguage).toBe("javascript");
      expect(state.modified).toContain("port: 8080,");
    });

    test("manager: an editor without the custom element, driven through methods", async ({ page }) => {
      await page.goto(url("manager"));

      await expect(page.locator("composite-monaco-diff")).toHaveCount(0);
      await expect(page.locator("#container .monaco-diff-editor")).toBeVisible({ timeout: EDITOR_TIMEOUT });

      // the height the example gave to its container (style="height: 300px") is kept by the manager
      await expect
        .poll(async () => (await page.locator("#container .monaco-diff-editor").boundingBox())?.height)
        .toBe(300);

      await expect.poll(() => modifiedLanguage(page)).toBe("javascript");

      await page.getByTestId("knob-language").selectOption("typescript");

      await expect(page).toHaveURL(`${url("manager")}?l=typescript`);

      await expect.poll(() => modifiedLanguage(page)).toBe("typescript");

      // a link opens in that state
      await page.goto(`${url("manager")}?l=json`);

      await expect.poll(() => modifiedLanguage(page), { timeout: EDITOR_TIMEOUT }).toBe("json");
    });
  });
}
