import { reviewing, reviewApi } from "./reviewer.js";
import { useState, useEffect } from "react";
export async function api(path, method = "GET", body) {
  if (reviewing) return reviewApi(path, method, body);
  const response = await fetch("/api/" + path, {
    method,
    headers: { "X-Folio": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Try again later.");
  if (path.startsWith("links?"))
    return { rows: data, total: Number(response.headers.get("X-Total")) };
  return data;
}
export function usePreference(key, initial) {
  const [value, set] = useState(() =>
    reviewing ? initial : localStorage.getItem("folio-" + key) || initial,
  );
  useEffect(() => {
    if (!reviewing) localStorage.setItem("folio-" + key, value);
  }, [key, value]);
  return [value, set];
}
export function useLibrary(filters, revision) {
  const [state, set] = useState({ loading: true });
  const query = new URLSearchParams(filters).toString();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      async () => {
        set((old) => ({ ...old, loading: true }));
        try {
          const [result, stats] = await Promise.all([
            api("links?" + query),
            api("stats"),
          ]);
          if (live) set({ ...result, stats });
        } catch (error) {
          if (live) set({ error: error.message });
        }
      },
      filters.q ? 220 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, revision]);
  return state;
}
export function download(rows, format) {
  const fields = [
    "title",
    "url",
    "topic",
    "status",
    "kind",
    "favorite",
    "notes",
    "createdAt",
    "updatedAt",
    "completedAt",
  ];
  const quote = (value) => {
    let s = String(value ?? "");
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const body =
    format === "json"
      ? JSON.stringify(rows, null, 2)
      : [
          fields.join(","),
          ...rows.map((r) => fields.map((k) => quote(r[k])).join(",")),
        ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], {
      type: format === "json" ? "application/json" : "text/csv",
    }),
  );
  a.download = "folio." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
