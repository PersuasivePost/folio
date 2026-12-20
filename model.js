export const stages = ["Queue", "Reading", "Finished"];
export const kinds = [
  "Article",
  "Video",
  "Repository",
  "Docs",
  "Course",
  "Podcast",
  "Paper",
  "Tutorial",
];
export function classify(value) {
  try {
    const u = new URL(value),
      h = u.hostname.replace(/^www\./, ""),
      path = u.pathname.toLowerCase();
    if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(h)) return "Video";
    if (h === "github.com" || h === "gitlab.com") return "Repository";
    if (h === "arxiv.org" || path.endsWith(".pdf")) return "Paper";
    if (/podcast|spotify/.test(h + path)) return "Podcast";
    if (/coursera|udemy|edx\.org|\/courses?\//.test(h + path)) return "Course";
    if (/tutorial/.test(path)) return "Tutorial";
    if (/(^docs\.|\/docs\/|developer\.mozilla|react\.dev)/.test(h + path))
      return "Docs";
  } catch {}
  return "Article";
}
export function canonical(url) {
  const u = new URL(url);
  const host = u.hostname.replace(/^(www|m)\./, "");
  const video =
    host === "youtu.be"
      ? u.pathname.slice(1)
      : host === "youtube.com"
        ? u.pathname === "/watch"
          ? u.searchParams.get("v")
          : u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1]
        : null;
  if (video && /^[\w-]{11}$/.test(video))
    return "https://www.youtube.com/watch?v=" + video;
  for (const key of [...u.searchParams.keys()])
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) u.searchParams.delete(key);
  return u.href;
}
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status, publicMessage: message });
}
export function clean(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    fail("Choose a valid link record.");
  const {
    title,
    topic,
    url,
    status,
    notes = "",
    favorite = false,
    kind = classify(url),
  } = raw;
  for (const [value, max, name] of [
    [title, 120, "Title"],
    [topic, 32, "Topic"],
    [url, 2048, "URL"],
  ]) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > max)
      fail(name + " must contain 1 to " + max + " characters.");
  }
  let addr;
  try {
    addr = new URL(url);
  } catch {
    fail("Enter a complete web address.");
  }
  if (
    !["http:", "https:"].includes(addr.protocol) ||
    addr.username ||
    addr.password ||
    addr.href.length > 2048
  )
    fail("Use an HTTP or HTTPS link without login details.");
  if (!stages.includes(status) || !kinds.includes(kind))
    fail("Choose a valid type and status.");
  if (
    typeof notes !== "string" ||
    notes.length > 3000 ||
    typeof favorite !== "boolean"
  )
    fail("Check the favorite setting and keep notes within 3,000 characters.");
  return {
    title: title.trim(),
    topic: topic.trim(),
    url: addr.href,
    status,
    notes,
    favorite,
    kind,
    key: canonical(addr.href),
  };
}
