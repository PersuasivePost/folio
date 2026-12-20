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
  const samples = [
    ["Thinking in React", "react.dev/learn/thinking-in-react", "React"],
    [
      "A guide to flexbox",
      "css-tricks.com/snippets/css/a-guide-to-flexbox/",
      "CSS",
    ],
    [
      "Data modeling in MongoDB",
      "mongodb.com/docs/manual/data-modeling/",
      "Database",
    ],
    ["Designing for accessibility", "w3.org/WAI/tips/designing/", "Design"],
    ["The event loop", "javascript.info/event-loop", "JavaScript"],
    ["Learn web performance", "web.dev/learn/performance", "Performance"],
  ];
  for (const [i, [title, url, topic]] of samples.reverse().entries()) {
    await click("Save link");
    for (const [key, value] of Object.entries({
      URL: "https://" + url,
      Title: title,
      Topic: topic,
    }))
      await p.getByLabel(key, { exact: true }).fill(value);
    await click("Save");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    if (i % 3)
      await p
        .getByLabel("Status for " + title)
        .selectOption(i % 3 === 1 ? "Reading" : "Finished");
    await p.getByRole("button", { name: "Save link" }).click({ trial: true });
  }
  await p.reload();
  await p.locator("article").nth(5).waitFor();
  await p.screenshot({ path: "library.png", fullPage: true });
  await p.setViewportSize({ width: 375, height: 800 });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  await p.getByRole("searchbox").fill("thinking");
  assert.equal(await p.locator("article").count(), 1);
  await click("Edit Thinking in React");
  await p.getByLabel("Title", { exact: true }).fill("Updated");
  await click("Save");
  p.on("dialog", (d) => d.accept());
  await click("Delete Updated");
  await p.getByText("All 5", { exact: true }).waitFor();
  console.log("Browser checks passed");
} finally {
  await browser?.close();
  server.close();
  await f.close();
}
