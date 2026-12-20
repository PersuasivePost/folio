import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path, "utf8");
const html = read("index.html")
  .replace('<html lang="en">', '<html lang="en" data-review>')
  .replace(
    /<script [^>]*src="\/([^"]+)"[^>]*><\/script>/,
    (_, src) =>
      '<script type="module">' +
      read(src).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/,
    (_, src) => "<style>" + read(src) + "</style>",
  );
if (
  !html.includes("data-review") ||
  !html.includes("<style>") ||
  html.length < 50000
)
  throw Error("Check standalone build");
mkdirSync("docs", { recursive: true });
writeFileSync("docs/index.html", html);
