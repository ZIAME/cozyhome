"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { db, type Item } from "@/lib/db";
import { addItem, num, setDayItem, str, updateItem, useDayItem, useItems } from "@/lib/items";
import { addDays, todayStr } from "@/lib/dates";
import { useShared } from "@/lib/shared";
import { CopyButton, keepInView, TodayBox, useShowSide, Board, BoardAdd, Empty, Form, ItemList, MonthGrid, PageHead, Section, Tag, copyText, daysUntil, dueText, monthStart, prettyDay, streaks, type Field } from "./kit";
import { useHideStreaks } from "./privacy";
import { useProfile } from "@/lib/profile";
import { CODING_PROBLEMS, CONTENT_IDEAS, DESIGN_CHALLENGES, WRITING_PROMPTS, ofTheDay } from "@/data/prompts";

// ---------- task boards (Work board, Design Studio) ----------
const PRIORITY = ["Low", "Medium", "High"];
const taskFields: Field[] = [
  { key: "title", label: "Task", required: true }, { key: "client", label: "Client" }, { key: "deadline", label: "Deadline", type: "date" },
  { key: "priority", label: "Priority", type: "select", options: PRIORITY }, { key: "notes", label: "Notes", type: "textarea", rows: 2 },
];
const taskMeta = (it: Item, done: string) => (
  <>
    {it.f.client ? <Tag tone="soft">{str(it.f.client)}</Tag> : null}
    {it.f.priority === "High" && <Tag tone="warn">High</Tag>}
    {it.f.deadline && it.f.status !== done ? <Tag tone={daysUntil(str(it.f.deadline)) < 1 ? "warn" : undefined}>{dueText(str(it.f.deadline))}</Tag> : null}
  </>
);
function BoardSummary({ tracker, columns }: { tracker: string; columns: string[] }) {
  const all = useItems(tracker, "task");
  const done = columns[columns.length - 1];
  const soon = (all ?? []).filter(t => t.f.deadline && t.f.status !== done && daysUntil(str(t.f.deadline)) <= 7).sort((a, b) => str(a.f.deadline).localeCompare(str(b.f.deadline)));
  return (
    <>
      <div className="k-stats">{columns.map(c => <div key={c}><b>{(all ?? []).filter(t => (str(t.f.status) || columns[0]) === c).length}</b><small>{c.toLowerCase()}</small></div>)}</div>
      <Section title="Due soon">{soon.length ? <ul className="k-plain">{soon.map(t => <li key={t.id}><b>{str(t.f.title)}</b> <small>{dueText(str(t.f.deadline))}{t.f.client ? ` · ${str(t.f.client)}` : ""}</small></li>)}</ul> : <Empty>Nothing due in the next week.</Empty>}</Section>
    </>
  );
}
const TaskBoard = ({ tracker, columns }: { tracker: string; columns: string[] }) => (
  <Board tracker={tracker} kind="task" columns={columns} fields={taskFields} filterBy="client" add="Add a task" noAdd
    title={it => str(it.f.title)} meta={it => taskMeta(it, columns[columns.length - 1])} />
);
/** The facing page of a task board: add a task (it lands in the first column), then the week at a glance. */
const TaskAdd = ({ tracker, columns }: { tracker: string; columns: string[] }) => (
  <><BoardAdd tracker={tracker} kind="task" columns={columns} fields={taskFields} add="Add a task" title="New task" /><BoardSummary tracker={tracker} columns={columns} /></>
);

// ================= Work board =================
const WORK_COLS = ["To do", "Doing", "Done"];
export const WorkBoardLeft = () => <><PageHead eyebrow="Work board" title="This week’s work" /><TaskAdd tracker="work" columns={WORK_COLS} /></>;
export const WorkBoardRight = () => <TaskBoard tracker="work" columns={WORK_COLS} />;
// ---------- clients ----------
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SAR", "QAR", "PKR", "BDT", "CAD", "AUD", "SGD", "MYR", "IDR", "TRY", "EGP", "NGN"];
const EURO = new Set(["DE", "FR", "IT", "ES", "NL", "BE", "AT", "IE", "PT", "FI", "GR", "SK", "SI", "LT", "LV", "EE", "LU", "MT", "CY", "HR"]);
const BY_COUNTRY: Record<string, string> = { IN: "INR", US: "USD", GB: "GBP", AE: "AED", SA: "SAR", QA: "QAR", PK: "PKR", BD: "BDT", CA: "CAD", AU: "AUD", SG: "SGD", MY: "MYR", ID: "IDR", TR: "TRY", EG: "EGP", NG: "NGN" };
const currencyFor = (country?: string) => (country ? BY_COUNTRY[country] ?? (EURO.has(country) ? "EUR" : "USD") : "INR");
const PER = ["per project", "per hour", "per day", "per month", "per post"];
const clientFields: Field[] = [
  { key: "name", label: "Name", required: true },
  { key: "contact", label: "Phone", type: "tel", placeholder: "+91 98765 43210" },
  { key: "email", label: "Email", type: "email", placeholder: "name@example.com" },
  { key: "currency", label: "Currency", type: "select", options: CURRENCIES, required: true },
  { key: "rate", label: "Rate", type: "number", placeholder: "0" },
  { key: "per", label: "For", type: "select", options: PER },
  { key: "notes", label: "Notes", type: "textarea", rows: 3 },
];
/** "₹599 per project", or the rate as it was typed if it isn't a number. */
export function rateText(f: Item["f"]) {
  const raw = str(f.rate).trim(); if (!raw) return "";
  const n = Number(raw.replace(/[^\d.]/g, "")), cur = str(f.currency) || "INR";
  let money = raw;
  if (raw && Number.isFinite(n) && /^[\d.,\s]+$/.test(raw)) {
    try { money = new Intl.NumberFormat(undefined, { style: "currency", currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { money = `${cur} ${raw}`; }
  }
  return f.per ? `${money} ${str(f.per)}` : money;
}
const telOf = (s: string) => s.replace(/[^\d+]/g, "");

function ClientCard({ it }: { it: Item }) {
  const tasks = useItems("work", "task");
  const [more, setMore] = useState(false);
  const phone = str(it.f.contact).trim(), email = str(it.f.email).trim(), notes = str(it.f.notes).trim();
  // an older client may have an email in the one contact box
  const mail = email || (phone.includes("@") ? phone : ""), tel = phone.includes("@") ? "" : phone;
  const name = str(it.f.name).trim().toLowerCase();
  const open = (tasks ?? []).filter(t => str(t.f.client).trim().toLowerCase() === name && t.f.status !== "Done");
  const next = open.filter(t => t.f.deadline).sort((a, b) => str(a.f.deadline).localeCompare(str(b.f.deadline)))[0];
  const long = notes.length > 90 || notes.split("\n").length > 2;
  return (
    <div className="cl">
      {(tel || mail) ? (
        <div className="cl-contact">
          {tel && <div className="cl-line"><span className="cl-ic" aria-hidden="true">☎</span><a href={`tel:${telOf(tel)}`} className="cl-val">{tel}</a><CopyButton text={tel} what="phone number" /></div>}
          {mail && <div className="cl-line"><span className="cl-ic" aria-hidden="true">✉</span><a href={`mailto:${mail}`} className="cl-val">{mail}</a><CopyButton text={mail} what="email" /></div>}
        </div>
      ) : <p className="cl-none">No contact yet</p>}
      {notes && <>
        <div className={"cl-note" + (more ? " open" : "")}><p>{notes}</p></div>
        {long && <button type="button" className="k-link cl-more" onClick={() => setMore(!more)}>{more ? "Show less" : "Show more"}</button>}
      </>}
      {open.length > 0 && <p className="cl-work"><b>{open.length} open task{open.length > 1 ? "s" : ""}</b>{next ? ` · next: ${str(next.f.title)}, ${dueText(str(next.f.deadline))}` : ""}</p>}
    </div>
  );
}
export function WorkClientsLeft() {
  const { profile } = useProfile();
  return (
    <><PageHead eyebrow="Work board · Clients" title="Clients" />
      <ItemList key={profile?.place.country ?? ""} tracker="work" kind="client" add="Add a client" empty="Add the people you work with."
        fields={clientFields} defaults={{ currency: currencyFor(profile?.place.country), per: PER[0] }}
        sort={(a, b) => str(a.f.name).localeCompare(str(b.f.name))}
        title={it => <span className="cl-head"><span className="cl-name">{str(it.f.name)}</span>{rateText(it.f) && <span className="cl-rate">{rateText(it.f)}</span>}</span>}
        body={it => <ClientCard it={it} />} /></>
  );
}
export function WorkClientsRight() {
  const all = useItems("work", "task");
  const open = (all ?? []).filter(t => t.f.deadline && t.f.status !== "Done").sort((a, b) => str(a.f.deadline).localeCompare(str(b.f.deadline)));
  return (
    <>
      <Section title="Deadlines">{open.length ? <ul className="k-plain">{open.map(t => <li key={t.id}><b>{str(t.f.title)}</b> <small>{prettyDay(str(t.f.deadline))} · {dueText(str(t.f.deadline))}{t.f.client ? ` · ${str(t.f.client)}` : ""}</small></li>)}</ul> : <Empty>Tasks with a deadline show here.</Empty>}</Section>
      <Section title="Invoices">
        <ItemList tracker="work" kind="invoice" add="Add an invoice" empty="Keep track of what you’re owed."
          fields={[{ key: "client", label: "Client", required: true }, { key: "amount", label: "Amount" }, { key: "due", label: "Due", type: "date" }, { key: "paid", label: "Paid?", type: "select", options: ["Not yet", "Paid"] }]}
          title={it => <>{str(it.f.client)} {it.f.amount ? `· ${str(it.f.amount)}` : ""}</>}
          meta={it => <>{it.f.paid === "Paid" ? <Tag tone="good">Paid</Tag> : it.f.due ? <Tag tone={daysUntil(str(it.f.due)) < 0 ? "warn" : undefined}>{dueText(str(it.f.due))}</Tag> : null}</>} />
      </Section>
    </>
  );
}

// ================= Design Studio =================
const DESIGN_COLS = ["To do", "Ongoing", "Done"];
export const DesignBoardLeft = () => <><PageHead eyebrow="Design Studio · Work board" title="Work board" /><TaskAdd tracker="design" columns={DESIGN_COLS} /></>;
export const DesignBoardRight = () => <TaskBoard tracker="design" columns={DESIGN_COLS} />;
const PROJECT_STATUS = ["Idea", "In progress", "In review", "Done"];
export function DesignProjectsLeft() {
  const all = useItems("design", "project");
  return (
    <><PageHead eyebrow="Design Studio · Projects" title="Projects" />
      <div className="k-stats">{PROJECT_STATUS.map(s => <div key={s}><b>{(all ?? []).filter(p => p.f.status === s).length}</b><small>{s.toLowerCase()}</small></div>)}</div></>
  );
}
export const DesignProjectsRight = () => (
  <ItemList tracker="design" kind="project" add="Add a project" empty="Add your first project." defaults={{ status: "In progress" }}
    fields={[{ key: "name", label: "Project", required: true }, { key: "client", label: "Client" }, { key: "status", label: "Status", type: "select", options: PROJECT_STATUS, required: true }, { key: "links", label: "Links", type: "textarea", rows: 2, placeholder: "Figma, Drive, live site…" }, { key: "notes", label: "Notes", type: "textarea", rows: 3 }]}
    title={it => str(it.f.name)} meta={it => <>{it.f.status ? <Tag>{str(it.f.status)}</Tag> : null}{it.f.client ? <Tag tone="soft">{str(it.f.client)}</Tag> : null}</>}
    body={it => <>{it.f.links ? <p className="k-links">{str(it.f.links).split(/\s+/).filter(Boolean).map(l => /^https?:\/\//.test(l) ? <a key={l} href={l} target="_blank" rel="noreferrer">{l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)}</a> : <span key={l}>{l} </span>)}</p> : null}{it.f.notes ? <p className="k-text">{str(it.f.notes)}</p> : null}</>} />
);
export const PILLARS = ["Process", "Case studies", "Tools & tips", "Career", "Opinions", "Behind the scenes"];
export function DesignNotebookLeft() {
  const [pillar, setPillar] = useShared("nb:pillar", PILLARS[0]);
  return (
    <><PageHead eyebrow="Design Studio · Notebook" title="Notebook" />
      <TodayBox label="Design challenge of the day" text={ofTheDay(DESIGN_CHALLENGES, "design", todayStr())}
        keep={{ label: "Save to my notebook", run: () => addItem("design", "note", { text: `Challenge: ${ofTheDay(DESIGN_CHALLENGES, "design", todayStr())}`, pillar }, { date: todayStr() }) }} />
      <div className="k-chips">{PILLARS.map(p => <button key={p} className={"k-chip" + (p === pillar ? " on" : "")} onClick={() => setPillar(p)}>{p}</button>)}</div>
      <Form fields={[{ key: "text", label: `A note for ${pillar}`, type: "textarea", rows: 4, required: true }]} submit="Add note"
        onSubmit={v => addItem("design", "note", { ...v, pillar }, { date: todayStr() })} /></>
  );
}
export function DesignNotebookRight() {
  const [pillar] = useShared("nb:pillar", PILLARS[0]);
  const [sent, setSent] = useState<string[]>([]);
  return (
    <><h3 className="k-h3">{pillar}</h3>
      <ItemList tracker="design" kind="note" add="Add" empty="No notes for this pillar yet." filter={it => it.f.pillar === pillar}
        fields={[{ key: "text", label: "Note", type: "textarea", rows: 4, required: true }]} defaults={{ pillar }} dated
        title={it => <span className="k-text">{str(it.f.text)}</span>} meta={it => prettyDay(it.date)}
        actions={it => <button className="k-link" disabled={sent.includes(it.id)} onClick={async () => {
          const text = str(it.f.text);
          await addItem("content", "post", { title: text.split("\n")[0].slice(0, 70), text, status: "Idea", platform: "LinkedIn", from: pillar });
          setSent(s => [...s, it.id]);
        }}>{sent.includes(it.id) ? "In Content Studio ✓" : "Turn into a post →"}</button>} /></>
  );
}

// ================= Content Studio =================
export const PLATFORMS: Record<string, number> = { LinkedIn: 3000, Instagram: 2200, YouTube: 5000 };
const PIPE = ["Idea", "Drafting", "Ready", "Posted"];
const postFields: Field[] = [
  { key: "title", label: "Idea", required: true }, { key: "platform", label: "Platform", type: "select", options: Object.keys(PLATFORMS) },
  { key: "date", label: "Planned for", type: "date" }, { key: "status", label: "Stage", type: "select", options: PIPE, required: true },
];
export function ContentIdeasLeft() {
  const [, setOpen] = useShared<string | null>("post:open", null);
  const showSide = useShowSide();
  return (
    <><PageHead eyebrow="Content Studio · Ideas" title="Idea bank" />
      <TodayBox label="Post idea of the day" text={ofTheDay(CONTENT_IDEAS, "content", todayStr())}
        keep={{ label: "Add to my idea bank", run: () => addItem("content", "post", { title: ofTheDay(CONTENT_IDEAS, "content", todayStr()), status: "Idea", platform: "LinkedIn" }) }} kept="In your idea bank ✓" />
      <ItemList tracker="content" kind="post" add="Add an idea" empty="Ideas you jot down (or send from the Design notebook) land here."
        fields={postFields.filter(f => f.key !== "status")} defaults={{ status: "Idea", platform: "LinkedIn" }} filter={it => (str(it.f.status) || "Idea") === "Idea"}
        title={it => str(it.f.title)} meta={it => <>{it.f.platform ? <Tag tone="soft">{str(it.f.platform)}</Tag> : null}{it.f.from ? <Tag tone="soft">from {str(it.f.from)}</Tag> : null}</>}
        actions={it => <button className="k-link" onClick={async () => { await updateItem(it.id, { status: "Drafting" }); setOpen(it.id); showSide("right"); }}>Draft it →</button>} /></>
  );
}
export function ContentIdeasRight() {
  const all = useItems("content", "post");
  const [open, setOpen] = useShared<string | null>("post:open", null);
  const drafts = (all ?? []).filter(p => p.f.status === "Drafting" || p.f.status === "Ready");
  const post = (all ?? []).find(p => p.id === open) ?? drafts[0];
  const [text, setText] = useState(""), [title, setTitle] = useState(""), [platform, setPlatform] = useState("LinkedIn");
  const [msg, setMsg] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setText(str(post?.f.text)); setTitle(str(post?.f.title)); setPlatform(str(post?.f.platform) || "LinkedIn"); setMsg(""); }, [post?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!post) return <Section title="Draft"><Empty>Pick an idea on the left and tap “Draft it”.</Empty></Section>;
  const limit = PLATFORMS[platform] ?? 3000, over = text.length > limit;
  const save = (extra: Record<string, unknown> = {}) => updateItem(post.id, { text, title, platform, ...extra });
  return (
    <div className="c-editor">
      {drafts.length > 1 && <label className="k-field"><span>Drafts</span><select className="k-in" value={post.id} onChange={e => { save(); setOpen(e.target.value); }}>{drafts.map(d => <option key={d.id} value={d.id}>{str(d.f.title) || "Untitled"}</option>)}</select></label>}
      <input className="k-in c-title" value={title} aria-label="Title" onChange={e => setTitle(e.target.value)} onBlur={() => save()} />
      <div className="k-chips">{Object.keys(PLATFORMS).map(p => <button key={p} className={"k-chip" + (p === platform ? " on" : "")} onClick={() => setPlatform(p)}>{p}</button>)}</div>
      <textarea ref={area} className="k-in c-text" onFocus={keepInView} rows={10} value={text} aria-label="Draft" placeholder="Write the post…" onChange={e => setText(e.target.value)} onBlur={() => save()} />
      <div className={"c-count" + (over ? " over" : "")}>{text.length.toLocaleString()} / {limit.toLocaleString()} characters{over ? ` · ${text.length - limit} over` : ""}</div>
      <div className="k-actions">
        <button className="k-btn" onClick={async () => { const ok = await copyText(text, area.current); setMsg(ok ? "Copied. Paste it into " + platform + "." : "Selected. Press Ctrl/Cmd + C to copy."); }}>Copy</button>
        <button className="k-btn ghost" onClick={async () => { await save({ status: "Ready" }); setMsg("Marked ready."); }}>Mark ready</button>
        <button className="k-btn ghost" onClick={async () => { await save({ status: "Posted", date: str(post.f.date) || todayStr() }); setMsg("Moved to posted."); }}>I posted it</button>
      </div>
      {msg && <p className="k-note" role="status">{msg}</p>}
    </div>
  );
}
export function ContentPipeLeft() {
  const all = useItems("content", "post");
  return <><PageHead eyebrow="Content Studio · Pipeline" title="Pipeline" />
    <div className="k-stats">{PIPE.map(s => <div key={s}><b>{(all ?? []).filter(p => (str(p.f.status) || "Idea") === s).length}</b><small>{s.toLowerCase()}</small></div>)}</div></>;
}
export const ContentPipeRight = () => (
  <Board tracker="content" kind="post" columns={PIPE} fields={postFields} add="Add an idea" filterBy="platform"
    title={it => str(it.f.title) || "Untitled"} meta={it => <>{it.f.platform ? <Tag tone="soft">{str(it.f.platform)}</Tag> : null}{it.f.date ? <Tag>{prettyDay(str(it.f.date))}</Tag> : null}</>} />
);
export function ContentCalLeft() {
  const all = useItems("content", "post");
  const [day, setDay] = useShared("post:day", todayStr());
  const [month, setMonth] = useShared("post:month", monthStart(todayStr()));
  const showSide = useShowSide();
  const dated = useMemo(() => new Set((all ?? []).map(p => str(p.f.date)).filter(Boolean)), [all]);
  return <><PageHead eyebrow="Content Studio · Calendar" title="Posting calendar" /><MonthGrid month={month} setMonth={setMonth} selected={day} onPick={d => { setDay(d); showSide("right"); }} paint={d => (dated.has(d) ? "#F2D27A" : null)} /></>;
}
export function ContentCalRight() {
  const all = useItems("content", "post");
  const [day] = useShared("post:day", todayStr());
  const onDay = (all ?? []).filter(p => p.f.date === day), loose = (all ?? []).filter(p => !p.f.date && p.f.status !== "Posted");
  const row = (p: Item, withDate: boolean) => (
    <li key={p.id} className="k-row"><div className="k-row-main"><div className="k-row-t">{str(p.f.title) || "Untitled"}</div><div className="k-row-m"><Tag tone="soft">{str(p.f.platform) || "—"}</Tag><Tag>{str(p.f.status) || "Idea"}</Tag></div></div>
      {withDate && <div className="k-row-a"><input type="date" className="k-in sm" aria-label={`Plan ${str(p.f.title)} for`} onChange={e => e.target.value && updateItem(p.id, { date: e.target.value })} /></div>}</li>
  );
  return <><Section title={prettyDay(day)}>{onDay.length ? <ul className="k-rows">{onDay.map(p => row(p, false))}</ul> : <Empty>Nothing planned that day.</Empty>}</Section>
    <Section title="Not scheduled yet">{loose.length ? <ul className="k-rows">{loose.map(p => row(p, true))}</ul> : <Empty>Everything has a date.</Empty>}</Section></>;
}

// ================= Code corner =================
const CODE_STATUS = ["Idea", "Building", "Shipped", "Paused"];
export function CodeProjectsLeft() {
  const all = useItems("code", "project");
  const building = (all ?? []).filter(p => p.f.status === "Building");
  return <><PageHead eyebrow="Code corner · Projects" title="Side projects" />
    <Section title="Next steps">{building.length ? <ul className="k-plain">{building.map(p => <li key={p.id}><b>{str(p.f.name)}</b> <small>{str(p.f.next) || "no next step yet"}</small></li>)}</ul> : <Empty>Projects you’re building show their next step here.</Empty>}</Section></>;
}
export const CodeProjectsRight = () => (
  <ItemList tracker="code" kind="project" add="Add a project" empty="Add a project you’re building or dreaming about." defaults={{ status: "Building" }}
    fields={[{ key: "name", label: "Project", required: true }, { key: "status", label: "Status", type: "select", options: CODE_STATUS, required: true }, { key: "stack", label: "Stack" }, { key: "next", label: "Next step" }, { key: "link", label: "Link", type: "url" }]}
    title={it => str(it.f.name)} meta={it => <>{it.f.status ? <Tag>{str(it.f.status)}</Tag> : null}{it.f.stack ? <Tag tone="soft">{str(it.f.stack)}</Tag> : null}</>}
    body={it => <>{it.f.next ? <p className="k-text">Next: {str(it.f.next)}</p> : null}{it.f.link ? <p className="k-links"><a href={str(it.f.link)} target="_blank" rel="noreferrer">{str(it.f.link).replace(/^https?:\/\//, "")}</a></p> : null}</>} />
);
export const CodeLearnLeft = () => (
  <><PageHead eyebrow="Code corner · Learning" title="Learning list" />
    <TodayBox label="Coding problem of the day" text={ofTheDay(CODING_PROBLEMS, "code", todayStr())}
      keep={{ label: "Add to my learning list", run: () => addItem("code", "learn", { title: ofTheDay(CODING_PROBLEMS, "code", todayStr()), status: "To learn" }) }} kept="On your list ✓" />
    <ItemList tracker="code" kind="learn" add="Add something to learn" empty="Courses, docs, talks…" defaults={{ status: "To learn" }}
      fields={[{ key: "title", label: "What", required: true }, { key: "link", label: "Link", type: "url" }, { key: "status", label: "Status", type: "select", options: ["To learn", "Learning", "Done"], required: true }]}
      title={it => str(it.f.title)} meta={it => <Tag tone={it.f.status === "Done" ? "good" : undefined}>{str(it.f.status)}</Tag>}
      body={it => (it.f.link ? <p className="k-links"><a href={str(it.f.link)} target="_blank" rel="noreferrer">{str(it.f.link).replace(/^https?:\/\//, "").slice(0, 48)}</a></p> : null)} /></>
);
export const CodeLearnRight = () => (
  <><h3 className="k-h3">Snippets</h3>
    <ItemList tracker="code" kind="snippet" add="Add a snippet" empty="Bits of code worth keeping."
      fields={[{ key: "title", label: "Title", required: true }, { key: "lang", label: "Language" }, { key: "code", label: "Code", type: "textarea", rows: 5 }]}
      title={it => str(it.f.title)} meta={it => (it.f.lang ? <Tag tone="soft">{str(it.f.lang)}</Tag> : null)} body={it => (it.f.code ? <pre className="k-code">{str(it.f.code)}</pre> : null)} /></>
);
export const CodeLogLeft = () => (
  <><PageHead eyebrow="Code corner · Ship log" title="What did you ship?" />
    <Form fields={[{ key: "what", label: "Shipped", required: true }, { key: "project", label: "Project" }]} submit="Log it" onSubmit={v => addItem("code", "ship", v, { date: todayStr() })} /></>
);
export const CodeLogRight = () => (
  <ItemList tracker="code" kind="ship" add="Log something" dated empty="Your ship log starts with the first thing you finish."
    fields={[{ key: "what", label: "Shipped", required: true }, { key: "project", label: "Project" }]}
    title={it => str(it.f.what)} meta={it => <>{prettyDay(it.date)}{it.f.project ? <> · {str(it.f.project)}</> : null}</>} />
);

// ================= Writer's nook =================
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
export function WriterDraftsLeft() {
  const [, setOpen] = useShared<string | null>("piece:open", null);
  const showSide = useShowSide();
  return (
    <><PageHead eyebrow="Writer’s nook · Drafts" title="Pieces" />
      <ItemList tracker="writer" kind="piece" add="Start a piece" empty="Start a piece and write it on the right." defaults={{ status: "Drafting" }}
        fields={[{ key: "title", label: "Title", required: true }, { key: "type", label: "Kind", type: "select", options: ["Essay", "Story", "Poem", "Article", "Other"] }, { key: "status", label: "Status", type: "select", options: ["Drafting", "Editing", "Finished"], required: true }]}
        title={it => str(it.f.title)} meta={it => <>{it.f.type ? <Tag tone="soft">{str(it.f.type)}</Tag> : null}<Tag>{str(it.f.status)}</Tag><small>{words(str(it.f.text)).toLocaleString()} words</small></>}
        actions={it => <button className="k-link" onClick={() => { setOpen(it.id); showSide("right"); }}>Open →</button>} /></>
  );
}
export function WriterDraftsRight() {
  const all = useItems("writer", "piece");
  const [open] = useShared<string | null>("piece:open", null);
  const piece = (all ?? []).find(p => p.id === open) ?? (all ?? [])[0];
  const [text, setText] = useState("");
  const base = useRef(0);
  useEffect(() => { setText(str(piece?.f.text)); base.current = words(str(piece?.f.text)); }, [piece?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!piece) return <Section title="Editor"><Empty>Start a piece on the left.</Empty></Section>;
  const save = async () => {
    await updateItem(piece.id, { text });
    const gained = words(text) - base.current; base.current = words(text);
    if (gained > 0) { const t = todayStr(); const cur = await db.items.where("[tracker+kind+date]").equals(["writer", "words", t]).first(); await setDayItem("writer", "words", t, { n: num(cur?.f.n) + gained }); }
  };
  return (
    <div className="c-editor">
      <h3 className="k-h3">{str(piece.f.title)}</h3>
      <textarea className="k-in w-text" onFocus={keepInView} rows={16} value={text} aria-label={`Text of ${str(piece.f.title)}`} placeholder="Begin anywhere." onChange={e => setText(e.target.value)} onBlur={save} />
      <div className="c-count">{words(text).toLocaleString()} words · saved when you click away</div>
    </div>
  );
}
export const WriterIdeasLeft = () => <><PageHead eyebrow="Writer’s nook · Ideas" title="Ideas" />
  <TodayBox label="Writing prompt of the day" text={ofTheDay(WRITING_PROMPTS, "writer", todayStr())}
    keep={{ label: "Keep it as an idea", run: () => addItem("writer", "idea", { text: ofTheDay(WRITING_PROMPTS, "writer", todayStr()) }, { date: todayStr() }) }} /><Form fields={[{ key: "text", label: "An idea", type: "textarea", rows: 3, required: true }]} submit="Keep it" onSubmit={v => addItem("writer", "idea", v, { date: todayStr() })} /></>;
export const WriterIdeasRight = () => <ItemList tracker="writer" kind="idea" dated add="Add" empty="Ideas you keep land here." fields={[{ key: "text", label: "Idea", type: "textarea", rows: 3, required: true }]} title={it => <span className="k-text">{str(it.f.text)}</span>} meta={it => prettyDay(it.date)} />;
export function WriterWordsLeft() {
  const t = todayStr();
  const it = useDayItem("writer", "words", t);
  const all = useItems("writer", "words");
  const hidden = useHideStreaks();
  const { cur, best } = streaks(new Set((all ?? []).filter(d => num(d.f.n) > 0).map(d => d.date!)));
  const [n, setN] = useState("");
  return (
    <><PageHead eyebrow="Writer’s nook · Word count" title="Words today" />
      <div className="k-big">{num(it?.f.n).toLocaleString()}<small>words today</small></div>
      <form className="k-inline" onSubmit={e => { e.preventDefault(); const v = parseInt(n, 10); if (v > 0) { setDayItem("writer", "words", t, { n: num(it?.f.n) + v }); setN(""); } }}>
        <input className="k-in" inputMode="numeric" placeholder="Add words" aria-label="Words to add" value={n} onChange={e => setN(e.target.value)} /><button className="k-btn">Add</button>
      </form>
      {!hidden && <div className="k-stats"><div><b>{cur}</b><small>day streak</small></div><div><b>{best}</b><small>best streak</small></div></div>}</>
  );
}
export function WriterWordsRight() {
  const all = useItems("writer", "words");
  const by = new Map((all ?? []).map(d => [d.date!, num(d.f.n)]));
  const days = Array.from({ length: 30 }, (_, i) => addDays(todayStr(), i - 29));
  const max = Math.max(500, ...days.map(d => by.get(d) ?? 0));
  return <Section title="Last 30 days"><div className="m-bars thin">{days.map(d => <div key={d} title={`${prettyDay(d)}: ${by.get(d) ?? 0} words`}><i style={{ height: `${((by.get(d) ?? 0) / max) * 100}%`, background: "#E9A23B" }} /><small>{d.slice(8) === "01" || d === days[0] ? Number(d.slice(8)) : ""}</small></div>)}</div>
    <p className="k-note">Total: {[...by.values()].reduce((a, b) => a + b, 0).toLocaleString()} words.</p></Section>;
}
