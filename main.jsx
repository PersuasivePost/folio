import { reviewing, standalone } from "./reviewer.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Library,
  Plus,
  Search,
  LayoutGrid,
  List,
  Settings2,
  LogOut,
  Star,
  Archive,
} from "lucide-react";
import {
  Icon,
  Editor,
  Card,
  Progress,
  Focus,
  Insights,
  Modal,
  Cover,
} from "./components.jsx";
import { api, usePreference, useLibrary, download } from "./client.js";
import { stages, kinds } from "./model.js";
import "./style.css";
const defaults = {
  q: "",
  kind: "",
  status: "",
  favorite: "",
  sort: "Newest",
  page: 1,
};
function LibraryView({ user, setUser, openSettings, view, setView }) {
  const [filters, setFilters] = useState(defaults),
    [revision, refresh] = useState(0);
  const {
    rows = [],
    total = 0,
    stats,
    error: loadError,
    loading,
  } = useLibrary(filters, revision);
  const [modal, show] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, tell] = useState(""),
    [undo, setUndo] = useState(null);
  const opener = useRef(null);
  const item = modal?.item;
  const pages = Math.max(1, Math.ceil(total / 9));
  useEffect(() => {
    if (!loading && stats && filters.page > pages)
      setFilters((old) => ({ ...old, page: pages }));
  }, [pages, loading, stats, filters.page]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => tell(""), 4000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  useEffect(() => {
    if (!modal && !busy && opener.current) {
      const el = opener.current;
      opener.current = null;
      if (el.isConnected) el.focus();
      else document.querySelector("#new")?.focus();
    }
  }, [modal, busy]);
  function open(title, item) {
    opener.current = document.activeElement;
    setError("");
    show({ title, item });
  }
  function close() {
    setError("");
    show(null);
  }
  function filter(data) {
    setFilters((old) => ({ ...old, page: 1, ...data }));
  }
  async function run(task) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
      refresh((r) => r + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function patch(x, changes) {
    return run(async () => {
      await api("links/" + x._id, "PATCH", changes);
      tell("Changes saved");
    });
  }
  async function restore(file) {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data) || !data.length)
      throw Error("Choose a Folio JSON array.");
    let added = 0;
    for (let i = 0; i < data.length; i += 500)
      added += (await api("import", "POST", data.slice(i, i + 500))).added;
    close();
    setFilters(defaults);
    tell(added + " added · " + (data.length - added) + " skipped");
  }
  const alert = error && <p role="alert">{error}</p>;
  const count = stats
    ? Object.values(stats.counts).reduce((a, b) => a + b, 0)
    : 0;
  return (
    <>
      <header>
        <strong>
          <Library /> Folio
        </strong>
        <div className="tools">
          <span className="account">{user.name}</span>
          <Icon name="Backup and import" onClick={() => open("Library backup")}>
            <Archive />
          </Icon>
          <Icon name="Display settings" onClick={openSettings}>
            <Settings2 />
          </Icon>
          {!reviewing && (
            <Icon name="Sign out" onClick={() => open("Sign out")}>
              <LogOut />
            </Icon>
          )}
          <button
            id="new"
            className="primary"
            onClick={() => open("Save link")}
          >
            <Plus />
            Save link
          </button>
        </div>
      </header>
      <section className="line intro">
        <h1 id="content" tabIndex="-1">
          Learning library
        </h1>
        <label className="search">
          <Search />
          <input
            aria-label="Search library"
            type="search"
            placeholder="Search links, notes or topics"
            maxLength={120}
            value={filters.q}
            onChange={(e) => filter({ q: e.target.value })}
          />
        </label>
      </section>
      {stats && <Progress stats={stats} goal={user.goal} open={open} />}
      <div className="line filters">
        <nav aria-label="Progress">
          {["", ...stages].map((s) => (
            <button
              aria-pressed={filters.status === s}
              key={s}
              onClick={() => filter({ status: s })}
            >
              {s || "All"} <span>{s ? stats?.counts[s] || 0 : count}</span>
            </button>
          ))}
          <Icon
            name={"Favorites " + (stats?.favorites || 0)}
            aria-pressed={!!filters.favorite}
            onClick={() => filter({ favorite: filters.favorite ? "" : "1" })}
          >
            <Star />
            {stats?.favorites || 0}
          </Icon>
        </nav>
        <div className="tools">
          <select
            aria-label="Resource type"
            value={filters.kind}
            onChange={(e) => filter({ kind: e.target.value })}
          >
            <option value="">All types</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Sort"
            value={filters.sort}
            onChange={(e) => filter({ sort: e.target.value })}
          >
            {["Newest", "Oldest", "Title", "Updated"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <Icon
            name={view === "grid" ? "List view" : "Grid view"}
            onClick={() => setView(view === "grid" ? "list" : "grid")}
          >
            {view === "grid" ? <List /> : <LayoutGrid />}
          </Icon>
          <button onClick={() => setFilters(defaults)}>Reset</button>
        </div>
      </div>
      {undo && (
        <div className="line banner">
          Link removed
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("import", "POST", [undo]);
                setUndo(null);
                tell("Link restored");
              })
            }
          >
            Undo delete
          </button>
          <button onClick={() => setUndo(null)}>Dismiss</button>
        </div>
      )}
      {!modal && alert}
      <div role="status" className={notice ? "toast" : "sr"}>
        {notice || (loading ? "Loading" : total + " results")}
      </div>
      {loadError ? (
        <p role="alert">
          {loadError} <button onClick={() => location.reload()}>Reload</button>
        </p>
      ) : !stats ? (
        <div className="skeleton" />
      ) : (
        <>
          <div className={view} aria-busy={!!loading}>
            {rows.map((x) => (
              <Card
                key={x._id}
                item={x}
                open={open}
                patch={patch}
                busy={busy}
              />
            ))}
          </div>
          {!rows.length && !loading && (
            <aside>
              {count
                ? "No matches. Try resetting the filters."
                : "Your library is empty. Save your first link or import a JSON backup."}
              <button
                className="primary"
                onClick={() =>
                  count ? setFilters(defaults) : open("Save link")
                }
              >
                {count ? "Clear filters" : "Add first link"}
              </button>
            </aside>
          )}
          {pages > 1 && (
            <div className="pager">
              <button
                disabled={filters.page <= 1}
                onClick={() => filter({ page: filters.page - 1 })}
              >
                Previous
              </button>
              Page {filters.page} of {pages}
              <button
                disabled={filters.page >= pages}
                onClick={() => filter({ page: filters.page + 1 })}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
      {modal && (
        <Modal title={modal.title} close={close} busy={busy}>
          {modal.title === "Sign out" && (
            <>
              <p>Your saved library will be here when you return.</p>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    await api("logout", "POST");
                    setUser(null);
                  })
                }
              >
                Confirm sign out
              </button>
            </>
          )}
          {["Save link", "Edit link"].includes(modal.title) && (
            <Editor
              item={item}
              busy={busy}
              submit={(data) =>
                run(async () => {
                  await api(
                    item ? "links/" + item._id : "links",
                    item ? "PUT" : "POST",
                    data,
                  );
                  if (!item) setFilters(defaults);
                  close();
                  tell("Link saved");
                })
              }
            />
          )}
          {modal.title === "Delete link" && (
            <>
              <p>
                Remove “{item.title}”? Undo is available until you reload or
                delete another link.
              </p>
              <button
                className="danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("links/" + item._id, "DELETE");
                    setUndo(item);
                    close();
                  })
                }
              >
                Remove link
              </button>
            </>
          )}
          {modal.title === "Focus" && (
            <Focus
              key={item._id}
              busy={busy}
              item={item}
              next={
                modal.next ??
                rows[rows.findIndex((x) => x._id === item._id) + 1]
              }
              commit={(changes, next) =>
                run(async () => {
                  await api("links/" + item._id, "PATCH", changes);
                  if (next) show({ title: "Focus", item: next });
                  else close();
                  tell("Progress saved");
                })
              }
            />
          )}
          {modal.title === "Weekly activity" && stats && (
            <Insights
              stats={stats}
              goal={user.goal}
              save={(goal) =>
                run(async () => {
                  await api("goal", "PATCH", { goal });
                  setUser({ ...user, goal });
                  close();
                  tell("Goal saved");
                })
              }
            />
          )}
          {modal.title === "Library backup" && (
            <>
              <p>
                Export all links, including private notes. Keep this file safe.
                Restore from JSON. Existing addresses are skipped.
              </p>
              <div className="tools">
                {["json", "csv"].map((f) => (
                  <button
                    key={f}
                    onClick={() =>
                      run(async () => download(await api("export"), f))
                    }
                  >
                    Export {f.toUpperCase()}
                  </button>
                ))}
              </div>
              <label>
                Import JSON
                <input
                  type="file"
                  disabled={busy}
                  accept=".json"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) run(() => restore(file));
                    e.target.value = "";
                  }}
                />
              </label>
            </>
          )}
          {alert}
        </Modal>
      )}
    </>
  );
}
function Welcome({ setUser, openSettings }) {
  const [register, set] = useState(false),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  async function auth(action, data) {
    wait(true);
    report("");
    try {
      setUser(await api("auth/" + action, "POST", data));
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <header>
        <strong>
          <Library />
          Folio
        </strong>
        <Icon name="Display settings" onClick={openSettings}>
          <Settings2 />
        </Icon>
      </header>
      <div className="welcome">
        <section>
          <small>YOUR LEARNING LIBRARY</small>
          <h1 id="content" tabIndex="-1">
            Make time for what you save.
          </h1>
          <p>
            Keep articles, videos and notes together. Pick up where you left off
            and track what you finish each week.
          </p>
          <Cover topic="Design" />
        </section>
        {standalone ? (
          <section className="review-choice">
            <small>INTERACTIVE DEMO</small>
            <h2>Explore Folio</h2>
            <p>
              Try nine saved articles and videos. Edit a note, mark a link
              finished or set a weekly goal.
            </p>
            <a className="review-link" href="?review">
              for reviewers
            </a>
            <p>No sign-in needed. Your changes disappear when you refresh.</p>
            <a href="https://github.com/PersuasivePost/folio#run-locally">
              Set up the full MERN app ↗
            </a>
          </section>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              auth(
                register ? "register" : "login",
                Object.fromEntries(new FormData(e.target)),
              );
            }}
          >
            <h2>{register ? "Create account" : "Sign in"}</h2>
            <label>
              Username
              <input
                required
                name="name"
                autoComplete="username"
                title="3–32 letters, numbers, hyphens or underscores"
              />
            </label>
            <label>
              Password
              <input
                required
                name="password"
                type="password"
                minLength={10}
                maxLength={128}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            <span>
              Use 3–32 letters, numbers, underscores or hyphens for your
              username and at least 10 characters for your password.
            </span>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {register ? "Register" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={() => {
                set(!register);
                report("");
              }}
            >
              {register ? "Back to sign in" : "Create account"}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
function App() {
  const [user, setUser] = useState(),
    [settings, configure] = useState(false);
  const [theme, setTheme] = usePreference("theme", "light"),
    [view, setView] = usePreference("view", "grid"),
    [size, setSize] = usePreference("size", "100"),
    [motion, setMotion] = usePreference("motion", "auto");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.fontSize = size + "%";
    document.documentElement.dataset.motion = motion;
  }, [theme, size, motion]);
  useEffect(() => {
    if (standalone && !reviewing) {
      setUser(null);
      return;
    }
    api("me")
      .then(setUser)
      .catch(() => setUser(null));
  }, []);
  const props = {
    user,
    setUser,
    openSettings: () => configure(true),
    view,
    setView,
  };
  return (
    <main>
      <a className="skip" href="#content">
        Skip to content
      </a>
      {reviewing ? (
        <aside className="reviewbar">
          <strong>Reviewer demo</strong>
          <span>Changes stay in this tab until you refresh.</span>
          <button onClick={() => location.reload()}>Reset demo</button>
          <a href={location.pathname}>Back to Folio</a>
        </aside>
      ) : (
        !standalone && (
          <aside className="reviewbar">
            <a
              className="review-link"
              href="?review"
              target="_blank"
              rel="noopener"
            >
              for reviewers
            </a>
            <span>Open a separate demo with 9 links · No sign-in needed</span>
          </aside>
        )
      )}
      {user === undefined ? (
        <p>Loading…</p>
      ) : user ? (
        <LibraryView {...props} />
      ) : (
        <Welcome {...props} />
      )}
      {settings && (
        <Modal title="Display settings" close={() => configure(false)}>
          <label>
            Theme
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="contrast">High contrast</option>
            </select>
          </label>
          <label>
            Text size
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              {[100, 115, 130, 150].map((n) => (
                <option key={n} value={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <button
            aria-pressed={motion === "reduce"}
            onClick={() => setMotion(motion === "reduce" ? "auto" : "reduce")}
          >
            Reduce motion
          </button>
        </Modal>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
