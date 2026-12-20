import { samples } from "./test/resources.js";
import { chromium } from "playwright-core";
import { fixture } from "./fixture.js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const f = await fixture();
const server = f.app.listen(0, "127.0.0.1");
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  });
  const p = await browser.newPage({ viewport: { width: 1320, height: 920 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (err) => console.error(err.message));
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const label = (name) =>
    ["Type", "Theme", "Text size"].includes(name)
      ? p.getByRole("combobox", { name, exact: true })
      : p.getByLabel(name, { exact: true });
  const fill = (name, value) => label(name).fill(value);
  const focus = (name) => button(name).and(p.locator(":focus")).waitFor();
  const audit = async (name) => {
    const result = await p.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations.map((v) => [v.id, v.nodes[0].target]),
    );
    console.log(name, JSON.stringify(result));
    assert.deepEqual(result, []);
  };
  let sequence = 0;
  const frame = async () => {
    if (process.env.FRAMES)
      await p.screenshot({
        path: process.env.FRAMES + "/" + ++sequence + ".png",
      });
  };
  await p.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
  await p.goto("http://127.0.0.1:" + server.address().port);
  await button("Create account").waitFor();
  await frame();
  await audit("Sign in");
  await click("Create account");
  await fill("Username", "reader");
  await fill("Password", "example-local-only");
  await click("Register");
  await button("Add first link").waitFor();
  assert.equal(await p.locator("article").count(), 0);
  const calls = [];
  p.context().on("request", (req) => {
    if (req.url().includes("/api/") && req.frame().page() !== p)
      calls.push(req.url());
  });
  const popup = p.waitForEvent("popup");
  await p.getByRole("link", { name: "for reviewers", exact: true }).click();
  const review = await popup;
  review.setDefaultTimeout(6000);
  await review.getByRole("button", { name: "All 9" }).waitFor();
  await review.screenshot({ path: "review.png" });
  await review
    .getByRole("button", { name: /^Delete / })
    .first()
    .click();
  await review.getByRole("button", { name: "Remove link" }).click();
  await review.getByRole("button", { name: "All 8" }).waitFor();
  await review.getByText("Reset demo").click();
  await review.getByRole("button", { name: "All 9" }).waitFor();
  await review.route("**/standalone/*", (route) =>
    route.fulfill({ path: "docs/index.html", contentType: "text/html" }),
  );
  await review.goto(new URL("/standalone/", p.url()).href);
  const entry = review.getByRole("link", {
    name: "for reviewers",
    exact: true,
  });
  await entry.waitFor();
  assert.equal(await review.locator("article").count(), 0);
  await review.screenshot({ path: "welcome.png" });
  await entry.click();
  await review.getByRole("button", { name: "All 9" }).waitFor();
  await review.getByText("Back to Folio").click();
  await entry.waitFor();
  assert.equal(await review.locator("article").count(), 0);
  await review.close();
  assert.deepEqual(calls, []);
  await p.reload();
  await button("Add first link").waitFor();
  await click("Backup and import");
  await label("Import JSON").setInputFiles({
    name: "links.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify(
        samples.map((s, i) => ({ ...s, favorite: i === 1 || i === 8 })),
      ),
    ),
  });
  await p.locator("article").nth(8).waitFor();
  await p.screenshot({ path: "library.png", fullPage: true });
  await frame();
  await audit("Library");
  await click("Save link");
  await fill("URL", "https://nodejs.org/docs/latest/");
  await fill("Title", "Node reference");
  await fill("Topic", "Backend");
  await fill("Personal notes", "Read about streams");
  assert.equal(await label("Type").inputValue(), "Docs");
  await frame();
  await audit("Editor");
  await click("Save");
  await focus("Save link");
  await button("Next").waitFor();
  await click("Next");
  await p.getByText("Page 2 of 2", { exact: false }).waitFor();
  await click("Previous");
  await fill("Search library", "streams");
  await button("Edit Node reference").waitFor();
  await click("Favorite Node reference");
  await p
    .locator('button[aria-label="Favorite Node reference"][aria-pressed=true]')
    .waitFor();
  await frame();
  await click("Edit Node reference");
  await fill("Title", "Discard");
  await p.keyboard.press("Escape");
  await focus("Edit Node reference");
  await click("Edit Node reference");
  assert.equal(await label("Title").inputValue(), "Node reference");
  await fill("Title", "Node streams");
  await click("Save");
  await focus("Edit Node streams");
  await click("Focus on Node streams");
  await frame();
  await click("Finish & save");
  await p
    .locator("article select")
    .first()
    .evaluate((el) => el.value);
  await button("Finished 4").waitFor();
  await click("View insights ↗");
  await fill("Weekly target", "7");
  await frame();
  await click("Update goal");
  await p.getByText(/\/ 7 finished/).waitFor();
  await click("Reset");
  await click("List view");
  await click("Favorites 3");
  await p.locator("article").nth(3).waitFor({ state: "detached" });
  await frame();
  await click("Favorites 3");
  await click("Grid view");
  await click("Delete Node streams");
  await click("Remove link");
  await button("All 9").waitFor();
  await frame();
  await click("Undo delete");
  await button("All 10").waitFor();
  await click("Backup and import");
  const downloading = p.waitForEvent("download");
  await click("Export JSON");
  const data = await readFile(await (await downloading).path());
  assert.equal(JSON.parse(data).length, 10);
  await label("Import JSON").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: data,
  });
  await p.getByText(/10 skipped/).waitFor();
  await click("Display settings");
  await label("Theme").selectOption("dark");
  await click("Close");
  await click("Reading 3");
  await p.locator("article").nth(3).waitFor({ state: "detached" });
  await frame();
  await audit("Dark");
  await p.setViewportSize({ width: 375, height: 800 });
  await p.screenshot({ path: "mobile.png", fullPage: true });
  await click("Display settings");
  await label("Theme").selectOption("contrast");
  await label("Text size").selectOption("150");
  await click("Reduce motion");
  await click("Close");
  await p.reload();
  await button("All 10").waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await audit("High contrast mobile");
  await click("Sign out");
  await click("Confirm sign out");
  await fill("Username", "reader");
  await fill("Password", "example-local-only");
  await click("Sign in");
  await button("All 10").waitFor();
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  server.close();
  await f.close();
}
