#!/usr/bin/env node
// -----------------------------------------------------------------------------
// NIT daily reports (ClickUp task P10, spec pm/daily-reports-spec.md).
//
// Every day at 20:00 Cairo time (systemd timer on the NIT server):
//   - every project (a Folder in Team Space) → its manager gets the project report;
//   - every employee with work → one personal email (done / open / tomorrow),
//     opening with whether they updated their tasks' status today (§3.7).
//
//   node send-daily-reports.mjs                  build and send everything
//   node send-daily-reports.mjs --dry-run        build, save every email as HTML, send nothing
//   node send-daily-reports.mjs --only a@b.com   send only the emails addressed to a@b.com
//   node send-daily-reports.mjs --to a@b.com     send everything to a@b.com instead (testing)
//   node send-daily-reports.mjs --out dir        where --dry-run saves the HTML
//   node send-daily-reports.mjs --data file.json use saved ClickUp data (no token; implies --dry-run)
//
// Settings: config.json (projects, people, managers; no secrets) and the
// environment (.env: CLICKUP_TOKEN, MAIL_*, GITHUB_TOKEN). The state/ folder
// keeps each day's task statuses to see who updated (only a full real run writes it).
// -----------------------------------------------------------------------------
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as R from "./report.mjs";
import * as C from "./clickup.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SEND_GAP_MS = 1000;
const RETRY_DELAY_MS = 5 * 60 * 1000;
const KEEP_STATE_DAYS = 7;

// ---------------------------------------------------------------------------
// Arguments and settings
// ---------------------------------------------------------------------------
export function parseArgs(argv) {
  const args = { dryRun: false, only: null, to: null, out: null, data: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--only") args.only = value().toLowerCase();
    else if (a === "--to") args.to = value();
    else if (a === "--out") args.out = value();
    else if (a === "--data") args.data = value();
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (args.data) args.dryRun = true;
  return args;
}

export function loadConfig(file) {
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const key of ["workspace_id", "space_id", "default_pm"]) {
    if (!config[key] || (Array.isArray(config[key]) && !config[key].length)) throw new Error(`config.json: ${key} is missing`);
  }
  return config;
}

export function mailSettings(env) {
  const need = ["MAIL_HOST", "MAIL_PORT", "MAIL_USER", "MAIL_PASS", "MAIL_FROM"];
  const missing = need.filter((k) => !(env[k] ?? "").trim());
  if (missing.length) throw new Error(`Missing mail settings: ${missing.join(", ")}`);
  const port = Number(env.MAIL_PORT);
  return {
    host: env.MAIL_HOST.trim(),
    port,
    secure: port === 465, // 587: plain first, then STARTTLS (required). The NIT server blocks 465.
    requireTLS: port !== 465,
    auth: { user: env.MAIL_USER.trim(), pass: env.MAIL_PASS.replace(/\s+/g, "") },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 60_000,
  };
}

const asList = (v) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map((s) => String(s).trim()).filter(Boolean);

// ---------------------------------------------------------------------------
// State (yesterday's statuses and the no-update streaks)
// ---------------------------------------------------------------------------
export function loadState(dir, today) {
  let snapshot = null;
  let streaks = {};
  try {
    const days = fs
      .readdirSync(dir)
      .map((f) => /^statuses-(\d{4}-\d{2}-\d{2})\.json$/.exec(f)?.[1])
      .filter((d) => d && d < today)
      .sort();
    if (days.length) snapshot = JSON.parse(fs.readFileSync(path.join(dir, `statuses-${days.at(-1)}.json`), "utf8"));
  } catch {
    // No state folder yet: first run.
  }
  try {
    streaks = JSON.parse(fs.readFileSync(path.join(dir, "streaks.json"), "utf8"));
  } catch {
    streaks = {};
  }
  return { snapshot, streaks };
}

export function saveState(dir, today, snapshot, streaks) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `statuses-${today}.json`), JSON.stringify(snapshot));
  fs.writeFileSync(path.join(dir, "streaks.json"), JSON.stringify(streaks, null, 2));
  const oldest = R.isoDay(Date.parse(`${today}T12:00:00Z`) - KEEP_STATE_DAYS * R.DAY);
  for (const f of fs.readdirSync(dir)) {
    const day = /^statuses-(\d{4}-\d{2}-\d{2})\.json$/.exec(f)?.[1];
    if (day && day < oldest) fs.rmSync(path.join(dir, f));
  }
}

// ---------------------------------------------------------------------------
// Building every email of the day
// ---------------------------------------------------------------------------

/**
 * @returns {{ messages: Array<{kind, key, to: string[], subject, html, text}>, snapshot, streaks, nudgeAvailable }}
 */
export function buildMessages({ config, projects, tasks, now, previous, streaks: prevStreaks = {}, timeInStatus = null, commits = {} }) {
  const people = config.people ?? {};
  const today = R.isoDay(now);
  const weekend = asList(config.weekend_days ?? [4, 5]).map(Number).includes(R.cairoWeekday(now));
  const counted = (config.counted_statuses ?? R.DEFAULT_COUNTED_STATUSES).map((s) => s.toLowerCase());
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const rows = R.analyse(tasks, { now, people }).filter((r) => r.folderId && projectById.has(r.folderId));
  const untracked = new Set(Object.entries(people).filter(([, p]) => p.personal_email === false).map(([id]) => id));

  // Who updated what.
  let changes = null;
  if (previous) changes = R.changesFromSnapshot(previous, rows, counted);
  else if (timeInStatus) changes = R.changesFromTimeInStatus(timeInStatus, now, counted);
  const available = changes != null;
  const openRows = rows.filter((r) => r.open);
  const withOpen = new Map();
  for (const r of openRows) for (const a of r.assignees) withOpen.set(a.id, false);
  if (changes) for (const r of rows) if (changes.has(r.id)) for (const a of r.assignees) withOpen.has(a.id) && withOpen.set(a.id, true);
  const streaks = available
    ? R.nextStreaks(prevStreaks, [...withOpen.entries()].map(([id, updated]) => ({ id, updated })), { today, weekend })
    : prevStreaks;

  const messages = [];

  // 1. Manager reports, one per project with open work; the idle ones in one email per manager.
  const idle = new Map(); // pm list key → { to, names }
  for (const project of projects) {
    const pm = asList(project.pm ?? config.default_pm);
    let projectRows = rows.filter((r) => r.folderId === project.id);
    if (project.tag) projectRows = projectRows.filter((r) => r.tags.includes(project.tag));
    if (!projectRows.some((r) => r.open)) {
      const k = pm.join(",");
      if (!idle.has(k)) idle.set(k, { to: pm, names: [] });
      idle.get(k).names.push(project.name);
      continue;
    }
    const model = R.buildProjectModel({
      project,
      rows: projectRows,
      now,
      commits: commits[project.id] ?? null,
      changes,
      streaks,
      weekend,
      available,
      skip: untracked,
    });
    messages.push({ kind: "project", key: project.id, to: pm, subject: R.projectSubject(model), html: R.renderProjectHtml(model), text: R.renderProjectText(model) });
  }
  for (const { to, names } of idle.values()) {
    const m = R.renderIdleProjects(names, now);
    messages.push({ kind: "idle", key: to.join(","), to, ...m });
  }

  // 2. Personal emails: one per employee, every project inside.
  const allNudges = R.nudges(rows, changes, streaks, { weekend, available });
  const persons = new Map();
  for (const r of rows) {
    if (!r.open && !r.closedToday) continue;
    for (const a of r.assignees) {
      if (untracked.has(a.id) || !a.email) continue;
      if (!persons.has(a.id)) persons.set(a.id, { person: a, byProject: new Map() });
      const p = persons.get(a.id);
      if (!p.byProject.has(r.folderId)) p.byProject.set(r.folderId, []);
      p.byProject.get(r.folderId).push(r);
    }
  }
  for (const { person, byProject } of persons.values()) {
    const model = R.buildPersonModel({
      person,
      projects: [...byProject.entries()].map(([id, list]) => ({ id, name: projectById.get(id).name, rows: list })),
      now,
      nudge: allNudges.get(person.id),
    });
    if (!model.sections.length) continue;
    messages.push({ kind: "person", key: person.id, to: [person.email], subject: R.personSubject(model), html: R.renderPersonHtml(model), text: R.renderPersonText(model) });
  }

  return { messages, snapshot: R.snapshotOf(rows), streaks, nudgeAvailable: available };
}

/**
 * @typedef {{ kind: string, key: string, to: string[], subject: string, html: string, text: string }} Message
 */

/**
 * --only keeps the emails addressed to that person; --to sends everything to one test address.
 * @param {Message[]} messages @param {{ only: string | null, to: string | null }} args
 * @returns {Message[]}
 */
export function route(messages, { only, to }) {
  let out = messages;
  if (only) out = out.filter((m) => m.to.map((a) => a.toLowerCase()).includes(only)).map((m) => ({ ...m, to: [only] }));
  if (to) out = out.map((m) => ({ ...m, subject: `[تجربة ← ${m.to.join(", ")}] ${m.subject}`, to: [to] }));
  return out;
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

/** Sends each email on its own; a failure doesn't stop the others; the failed ones are tried once more. */
export async function sendAll(env, messages, { createTransport, sleep = (t) => new Promise((r) => setTimeout(r, t)), retryDelay = RETRY_DELAY_MS, gap = SEND_GAP_MS } = {}) {
  const transport = createTransport(mailSettings(env));
  const sendOne = async (m) => {
    try {
      const info = await transport.sendMail({ from: env.MAIL_FROM, to: m.to.join(", "), subject: m.subject, html: m.html, text: m.text });
      console.log(`[reports] sent ${m.kind} to ${m.to.join(", ")} (${info?.messageId ?? "no id"})`);
      return true;
    } catch (error) {
      console.error(`[reports] sending ${m.kind} to ${m.to.join(", ")} failed: ${error.message}`);
      return false;
    }
  };
  let failed = [];
  for (const [i, m] of messages.entries()) {
    if (i) await sleep(gap);
    if (!(await sendOne(m))) failed.push(m);
  }
  if (failed.length) {
    await sleep(retryDelay);
    const again = [];
    for (const m of failed) if (!(await sendOne(m))) again.push(m);
    failed = again;
  }
  return { sent: messages.length - failed.length, failed };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
export async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const args = parseArgs(argv);
  const now = deps.now ?? new Date();
  const config = deps.config ?? loadConfig(env.CONFIG_PATH || path.join(here, "config.json"));
  const stateDir = env.STATE_DIR || path.join(here, "state");
  const today = R.isoDay(now);
  const token = (env.CLICKUP_TOKEN ?? "").trim();
  const getTransport = async () => deps.createTransport ?? (await import("nodemailer")).default.createTransport;
  const cu = { fetchProjects: C.fetchProjects, fetchTasks: C.fetchTasks, fetchTimeInStatus: C.fetchTimeInStatus, fetchCommits: C.fetchCommits, ...deps.clickup };

  let projects;
  let tasks;
  let timeInStatus = null;
  const { snapshot: previous, streaks } = loadState(stateDir, today);
  try {
    if (args.data) {
      const data = JSON.parse(fs.readFileSync(args.data, "utf8"));
      projects = data.projects;
      tasks = data.tasks;
      timeInStatus = data.timeInStatus ?? null;
    } else {
      if (!token) throw new Error("CLICKUP_TOKEN is not set");
      projects = await cu.fetchProjects(token, config);
      tasks = await cu.fetchTasks(token, config, projects, { now });
      if (!previous) timeInStatus = await cu.fetchTimeInStatus(token, tasks.map((t) => t.id));
    }
  } catch (error) {
    const reason = error.message;
    console.error(`[reports] ClickUp failed: ${reason}`);
    if (!args.dryRun) {
      const f = R.renderFailure(reason, now);
      const to = args.to ? [args.to] : asList(config.default_pm);
      await sendAll(env, [{ kind: "failure", key: "failure", to, ...f }], { createTransport: await getTransport(), sleep: deps.sleep });
    }
    return { ok: false, reason };
  }

  const commits = {};
  if (!args.data) {
    for (const p of projects) if (p.github_repo) commits[p.id] = await cu.fetchCommits(p.github_repo, env, { now, branch: p.github_branch || "main" });
  }

  const built = buildMessages({ config, projects, tasks, now, previous, streaks, timeInStatus, commits });
  const messages = route(built.messages, args);
  console.log(
    `[reports] ${projects.length} projects, ${tasks.length} tasks, ${messages.length} emails` +
      ` (status updates: ${built.nudgeAvailable ? (previous ? "from yesterday's statuses" : "from ClickUp time in status") : "unavailable"})`,
  );

  if (args.dryRun) {
    const out = args.out ?? path.join(process.cwd(), `preview-${today}`);
    fs.mkdirSync(out, { recursive: true });
    messages.forEach((m, i) => {
      const file = path.join(out, `${String(i + 1).padStart(2, "0")}-${m.kind}-${String(m.key).replace(/[^\w.-]+/g, "_")}.html`);
      fs.writeFileSync(file, m.html);
      console.log(`  ${m.kind.padEnd(7)} → ${m.to.join(", ")} | ${m.subject} | ${path.basename(file)}`);
    });
    console.log(`[reports] dry run: nothing sent, HTML in ${out}`);
    return { ok: true, dryRun: true, out, messages };
  }

  const result = await sendAll(env, messages, { createTransport: await getTransport(), sleep: deps.sleep });
  // Only a full run moves the state on: a test to one person must not eat today's comparison.
  if (!args.only && !args.to) saveState(stateDir, today, built.snapshot, built.streaks);
  if (result.failed.length) {
    console.error(`[reports] ${result.failed.length} email(s) could not be sent`);
    return { ok: false, reason: "send failed", ...result };
  }
  return { ok: true, ...result };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().then(
    (r) => process.exit(r.ok ? 0 : 1),
    (error) => {
      console.error(`[reports] ${error.message}`);
      process.exit(1);
    },
  );
}
