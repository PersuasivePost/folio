import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Library,
  Plus,
  Search,
  ArrowUpRight,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import "./style.css";

const stages = ["Queue", "Reading", "Finished"];
const blank = { title: "", topic: "", url: "", status: "Queue" };
async function api(method = "GET", item) {
  const response = await fetch(
    "/api/links" + (item?._id ? "/" + item._id : ""),
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "DELETE" ? undefined : JSON.stringify(item),
    },
  );
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

function Cover({ topic }) {
  const seed = Array.from(topic).reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return (
    <svg
      className={"cover tone" + (seed % 5)}
      viewBox="0 0 320 116"
      aria-hidden="true"
    >
      {seed % 3 === 0
        ? Array.from({ length: 10 }, (_, i) => (
            <circle
              key={i}
              cx="160"
              cy="110"
              r={12 + i * 15}
              stroke="currentColor"
              strokeWidth="7"
              fill="none"
            />
          ))
        : seed % 3 === 1
          ? Array.from({ length: 12 }, (_, i) => (
              <ellipse
                key={i}
                cx="160"
                cy="58"
                rx="135"
                ry="23"
                transform={"rotate(" + i * 15 + " 160 58)"}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
              />
            ))
          : Array.from({ length: 15 }, (_, i) => (
              <path
                key={i}
                d={"M-10 " + (i * 10 - 60) + " q85 -90 170 0 t170 0"}
                stroke="currentColor"
                strokeWidth="5"
                fill="none"
              />
            ))}
    </svg>
  );
}

function App() {
  const [items, setItems] = useState([]),
    [query, setQuery] = useState(""),
    [tab, setTab] = useState("All");
  const [draft, setDraft] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  const opener = useRef(null);
  function openForm(event, item) {
    opener.current = event.currentTarget;
    setError("");
    setDraft(item);
  }
  useEffect(() => {
    if (!draft && !busy && opener.current) {
      opener.current.focus();
      opener.current = null;
    }
  }, [draft, busy]);

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run(async () => setItems(await api()));
  }, []);
  function save(item, editing = false) {
    run(async () => {
      const saved = await api(item._id ? "PUT" : "POST", item);
      setItems((old) =>
        item._id
          ? old.map((x) => (x._id === item._id ? saved : x))
          : [saved, ...old],
      );
      if (editing) {
        setDraft(null);
        setTab("All");
        setQuery("");
      }
    });
  }
  function remove(item) {
    if (confirm("Delete “" + item.title + "” from your library?"))
      run(async () => {
        await api("DELETE", item);
        setItems((old) => old.filter((x) => x._id !== item._id));
      });
  }
  const visible = items.filter(
    (x) =>
      (tab === "All" || x.status === tab) &&
      [x.title, x.url, x.topic]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const alert = error && <p role="alert">{error}</p>;
  return (
    <main>
      <header>
        <strong>
          <Library /> Folio
        </strong>
        <button
          className="primary"
          disabled={busy}
          onClick={(event) => openForm(event, blank)}
        >
          <Plus /> Save link
        </button>
      </header>
      <section>
        <h1>Reading library</h1>
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Search library"
            placeholder="Search title, topic or site"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </section>
      <nav>
        {["All", ...stages].map((s) => (
          <button key={s} aria-pressed={tab === s} onClick={() => setTab(s)}>
            {s}{" "}
            <small>
              {items.filter((x) => s === "All" || x.status === s).length}
            </small>
          </button>
        ))}
      </nav>
      {!draft && alert}
      <div className="grid">
        {visible.map((x) => (
          <article key={x._id}>
            <Cover topic={x.topic} />
            <div className="body">
              <small>{x.topic}</small>
              <a href={x.url} target="_blank" rel="noreferrer">
                {x.title}
                <ArrowUpRight />
              </a>
              <span>{new URL(x.url).hostname}</span>
              <footer>
                <select
                  aria-label={"Status for " + x.title}
                  disabled={busy}
                  value={x.status}
                  onChange={(e) => save({ ...x, status: e.target.value })}
                >
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  disabled={busy}
                  aria-label={"Edit " + x.title}
                  onClick={(event) => openForm(event, x)}
                >
                  <Pencil />
                </button>
                <button
                  disabled={busy}
                  aria-label={"Delete " + x.title}
                  onClick={() => remove(x)}
                >
                  <Trash2 />
                </button>
              </footer>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && !error && (
        <aside>
          {busy
            ? "Loading…"
            : items.length
              ? "No matches. Try another search or tab."
              : "Save your first link to start your library."}
        </aside>
      )}
      {draft && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) {
              setError("");
              setDraft(null);
            }
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(draft, true);
            }}
          >
            <header>
              <h2>{draft._id ? "Edit link" : "Save link"}</h2>
              <button
                type="button"
                disabled={busy}
                aria-label="Close"
                onClick={() => {
                  setDraft(null);
                  setError("");
                }}
              >
                <X />
              </button>
            </header>
            {Object.entries({ url: "URL", title: "Title", topic: "Topic" }).map(
              ([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    required
                    type={k === "url" ? "url" : "text"}
                    maxLength={{ title: 120, url: 2048, topic: 32 }[k]}
                    value={draft[k]}
                    onChange={(e) =>
                      setDraft({ ...draft, [k]: e.target.value })
                    }
                  />
                </label>
              ),
            )}
            {alert}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </form>
        </dialog>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
