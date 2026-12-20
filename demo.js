import { samples } from "./samples.js";
import { chromium } from "playwright-core";
import { fixture } from "./fixture.js";
import assert from "node:assert/strict";
const f = await fixture();
const server = f.app.listen(0, "127.0.0.1");
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  });
  const p = await browser.newPage({ viewport: { width: 1310, height: 996 } });
  p.setDefaultTimeout(4000);
  await p.goto("http://127.0.0.1:" + server.address().port);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  for (const { title, url, topic, status } of samples) {
    await click("Save link");
    for (const [key, value] of Object.entries({
      URL: url,
      Title: title,
      Topic: topic,
    }))
      await p.getByLabel(key, { exact: true }).fill(value);
    await click("Save");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p
      .getByRole("button", { name: "Save link", exact: true })
      .and(p.locator(":focus"))
      .waitFor();
    if (status !== "Queue")
      await p.getByLabel("Status for " + title).selectOption(status);
    await p.getByRole("button", { name: "Save link" }).click({ trial: true });
  }
  await p.reload();
  await p.locator("article").nth(8).waitFor();
  await p.screenshot({ path: "library.png", fullPage: true });
  await p.setViewportSize({ width: 375, height: 800 });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  for (const status of ["Queue", "Finished", "Reading"]) {
    await click(status + " 3");
    assert.equal(await p.locator("article").count(), 3);
    assert.equal(await p.locator('article a[href*="youtube.com"]').count(), 1);
    assert.deepEqual(
      await p
        .locator("article select")
        .evaluateAll((nodes) => nodes.map((n) => n.value)),
      Array(3).fill(status),
    );
  }
  assert.equal(await p.locator("article").count(), 3);
  await p.screenshot({ path: "mobile.png", fullPage: true });
  await click("All 9");
  await p.getByRole("searchbox").fill("thinking");
  assert.equal(await p.locator("article").count(), 1);
  await click("Edit Thinking in React");
  await p.getByLabel("Title", { exact: true }).fill("Unsaved");
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await p
    .getByRole("button", { name: "Edit Thinking in React", exact: true })
    .and(p.locator(":focus"))
    .waitFor();
  await click("Edit Thinking in React");
  assert.equal(
    await p.getByLabel("Title", { exact: true }).inputValue(),
    "Thinking in React",
  );
  await p.getByLabel("Title", { exact: true }).fill("Updated");
  await click("Save");
  await p
    .getByRole("button", { name: "Edit Updated", exact: true })
    .and(p.locator(":focus"))
    .waitFor();
  p.on("dialog", (d) => d.accept());
  await click("Delete Updated");
  await p.getByText("All 8", { exact: true }).waitFor();
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  server.close();
  await f.close();
}
