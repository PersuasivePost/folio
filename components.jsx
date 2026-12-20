import React, { useEffect, useState, useRef } from "react";
import {
  Star,
  ArrowUpRight,
  Pencil,
  Trash2,
  X,
  Maximize2,
  PlayCircle,
  BookOpen,
  NotebookPen,
} from "lucide-react";
import { classify, kinds, stages } from "./model.js";
export function Cover({ topic }) {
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
export function Icon({ name, children, ...props }) {
  return (
    <button type="button" aria-label={name} title={name} {...props}>
      {children}
    </button>
  );
}
export function Modal({ title, close, children, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-labelledby="heading"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="line">
        <h2 id="heading">{title}</h2>
        <Icon name="Close" disabled={busy} onClick={close}>
          <X />
        </Icon>
      </div>
      {children}
    </dialog>
  );
}
export function Editor({ item, submit, busy }) {
  const [form, set] = useState(
    item || {
      title: "",
      topic: "",
      url: "",
      status: "Queue",
      favorite: false,
      notes: "",
      kind: "Article",
    },
  );
  const [manual, setManual] = useState(!!item);
  function bind(key) {
    return {
      value: form[key],
      onChange: (e) => {
        const value = e.target.value;
        if (key === "kind") setManual(true);
        set({
          ...form,
          [key]: value,
          ...(key === "url" && !manual ? { kind: classify(value) } : {}),
        });
      },
    };
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(form);
      }}
    >
      <label>
        URL
        <input
          type="url"
          placeholder="https://…"
          maxLength={2048}
          required
          {...bind("url")}
        />
      </label>
      <label>
        Title
        <input required maxLength={120} {...bind("title")} />
      </label>
      <label>
        Topic
        <input
          required
          maxLength={32}
          placeholder="e.g. Design"
          {...bind("topic")}
        />
      </label>
      <div className="pair">
        <label>
          Type
          <select {...bind("kind")}>
            {kinds.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select {...bind("status")}>
            {stages.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Personal notes
        <textarea maxLength={3000} {...bind("notes")} />
      </label>
      <button className="primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}
export function Card({ item: x, open, patch, busy }) {
  return (
    <article>
      <div className="art">
        <Cover topic={x.topic} />
        <Icon
          name={"Favorite " + x.title}
          aria-pressed={x.favorite}
          disabled={busy}
          onClick={() => patch(x, { favorite: !x.favorite })}
        >
          <Star fill={x.favorite ? "currentColor" : "none"} />
        </Icon>
      </div>
      <div className="body">
        <small>
          {x.kind === "Video" ? <PlayCircle /> : <BookOpen />}
          {x.kind} · {x.topic}
        </small>
        <a href={x.url} target="_blank" rel="noreferrer">
          {x.title}
          <ArrowUpRight />
        </a>
        <span className="host">
          {new URL(x.url).hostname}
          {x.notes && <NotebookPen aria-label="Has notes" />}
        </span>
        <footer>
          <select
            aria-label={"Status for " + x.title}
            disabled={busy}
            value={x.status}
            onChange={(e) => patch(x, { status: e.target.value })}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <Icon name={"Focus on " + x.title} onClick={() => open("Focus", x)}>
            <Maximize2 />
          </Icon>
          <Icon name={"Edit " + x.title} onClick={() => open("Edit link", x)}>
            <Pencil />
          </Icon>
          <Icon
            name={"Delete " + x.title}
            onClick={() => open("Delete link", x)}
          >
            <Trash2 />
          </Icon>
        </footer>
      </div>
    </article>
  );
}
export function Focus({ item, next, commit, busy }) {
  const [notes, set] = useState(item.notes);
  return (
    <section>
      <p>
        {item.kind} · {item.topic} · {item.status}
      </p>
      <a href={item.url} target="_blank" rel="noreferrer">
        {item.title}
        <ArrowUpRight />
      </a>
      <label>
        Personal notes
        <textarea
          rows="6"
          value={notes}
          maxLength={3000}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="tools">
        <button
          className="primary"
          disabled={busy}
          onClick={() => commit({ notes, status: "Finished" }, next)}
        >
          Finish &amp; save
        </button>
        <button disabled={busy} onClick={() => commit({ notes }, null)}>
          Save notes
        </button>
        {next && (
          <button disabled={busy} onClick={() => commit({ notes }, next)}>
            Save &amp; next
          </button>
        )}
      </div>
    </section>
  );
}
export function Progress({ stats, goal, open }) {
  const total = Object.values(stats.counts).reduce((a, b) => a + b, 0);
  const done = stats.counts.Finished || 0;
  const week = Object.values(stats.days).reduce((a, b) => a + b, 0);
  return (
    <div className="progress">
      <div>
        <small>Library progress</small>
        <strong>
          {total ? Math.round((100 * done) / total) : 0}% complete
        </strong>
        <progress aria-label="Library progress" value={done} max={total || 1} />
      </div>
      <div>
        <small>Weekly goal · UTC</small>
        <strong>
          {week} / {goal} finished
        </strong>
        <progress
          aria-label="Weekly goal"
          value={Math.min(goal, week)}
          max={goal}
        />
      </div>
      <div>
        <small>Top topic</small>
        <strong>
          {stats.topics[0]
            ? stats.topics[0]._id + " · " + stats.topics[0].count
            : "No topics yet"}
        </strong>
        <button onClick={() => open("Weekly activity")}>View insights ↗</button>
      </div>
    </div>
  );
}
export function Insights({ stats, goal, save }) {
  return (
    <>
      <p>
        Finished since Monday, UTC. Reopening a resource removes it from the
        week.
      </p>
      <div className="week">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <div key={d}>
            {d}
            <b>{stats.days[i + 1] || 0}</b>
          </div>
        ))}
      </div>
      <h3>Most saved topics</h3>
      {stats.topics.map((t) => (
        <p className="line" key={t._id}>
          {t._id}
          <b>{t.count}</b>
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(+e.target.goal.value);
        }}
      >
        <label>
          Weekly target
          <input
            required
            name="goal"
            type="number"
            min="1"
            max="100"
            defaultValue={goal}
          />
        </label>
        <button className="primary">Update goal</button>
      </form>
    </>
  );
}
