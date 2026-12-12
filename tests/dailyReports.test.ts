// NIT daily reports (ClickUp P10, pm/daily-reports-spec.md): the script that runs on the
// NIT server from ops/daily-reports. ClickUp, Gmail and the clock are faked; the report
// logic, the routing and the state files are the real code.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as R from "../ops/daily-reports/report.mjs";
import * as C from "../ops/daily-reports/clickup.mjs";
import { buildMessages, route, sendAll, main, parseArgs } from "../ops/daily-reports/send-daily-reports.mjs";

// Saturday 12 Dec 2026, 20:00 Cairo (UTC+2).
const NOW = new Date("2026-12-12T18:00:00Z");
const H = 60 * 60 * 1000;
const at = (offsetHours: number) => String(NOW.getTime() + offsetHours * H);

const BENU = "1200390000011841";
const PAY = "1200390000011117";
const OLD = "1200390000099999";

const ZIAD = { id: 112653371, username: "ziad", email: "zamtag11@example.com" };
const ABDO = { id: 112653790, username: "Abdulrahim Sakr", email: "abdo@example.com" };
const AHMED = { id: 170547757, username: "Ahmed Ibrahim", email: "ahmed@example.com" };

const config = {
  workspace_id: "90152489100",
  space_id: "901510635971",
  default_pm: ["pm@example.com"],
  exclude_folders: ["1200390000011120"],
  weekend_days: [5],
  people: {
    "112653790": { name: "عبد الرحيم صقر" },
    "170547757": { name: "أحمد إبراهيم", personal_email: false },
  },
  projects: { [BENU]: { name: "🎓 BENU" } },
};
const projects = [
  { id: BENU, name: "🎓 BENU" },
  { id: PAY, name: "💳 PayPoints" },
];

type T = Record<string, unknown>;
let seq = 0;
function task(over: T = {}): T {
  seq++;
  return {
    id: `t${seq}`,
    name: `Task ${seq}`,
    url: `https://app.clickup.com/t/t${seq}`,
    status: { status: "to do", type: "open" },
    assignees: [ABDO],
    due_date: at(48),
    date_updated: at(-2),
    folder: { id: BENU },
    tags: [],
    ...over,
  };
}
const inProgress = { status: "in progress", type: "custom" };
const inReview = { status: "in review", type: "custom" };
const done = { status: "done", type: "closed" };

const byKind = <M extends { kind: string }>(msgs: M[], kind: string): M[] => msgs.filter((m) => m.kind === kind);

describe("dates (Cairo)", () => {
  it("end of tomorrow is 23:59:59.999 Cairo, winter and summer time", () => {
    expect(new Date(R.endOfTomorrow(NOW)).toISOString()).toBe("2026-12-13T21:59:59.999Z");
    // Egypt is UTC+3 in summer.
    expect(new Date(R.endOfTomorrow(new Date("2026-07-15T17:00:00Z"))).toISOString()).toBe("2026-07-16T20:59:59.999Z");
  });
  it("a task due today (ClickUp stores a date-only due at 04:00) is not late until the day is over", () => {
    const dueToday = String(Date.parse("2026-12-12T02:00:00Z")); // Sat 12 Dec 04:00 Cairo
    const dueYesterday = String(Date.parse("2026-12-11T02:00:00Z"));
    const [today, yesterday] = R.analyse([task({ due_date: dueToday }), task({ due_date: dueYesterday })], { now: NOW });
    expect(today.overdue).toBe(false);
    expect(yesterday.overdue).toBe(true);
  });
  it("Friday is weekday 5 in Cairo even when it is still Thursday in UTC", () => {
    expect(R.cairoWeekday(new Date("2026-12-10T22:30:00Z"))).toBe(5);
    expect(R.cairoWeekday(NOW)).toBe(6);
  });
});

describe("project reports", () => {
  it("one report per project with open work, the idle ones in one email, other folders ignored", () => {
    const tasks = [
      task({ name: "Admin UI" }),
      task({ folder: { id: PAY }, status: done, date_closed: at(-30), date_updated: at(-30) }),
      task({ folder: { id: OLD }, name: "Not a project" }),
    ];
    const { messages } = buildMessages({ config, projects, tasks, now: NOW, previous: {} });
    const reports = byKind(messages, "project");
    expect(reports).toHaveLength(1);
    expect(reports[0].to).toEqual(["pm@example.com"]);
    expect(reports[0].subject).toBe("🎓 BENU — التقرير اليومي 2026-12-12");
    expect(reports[0].html).toContain("Admin UI");
    expect(reports[0].html).not.toContain("Not a project");
    const idle = byKind(messages, "idle");
    expect(idle).toHaveLength(1);
    expect(idle[0].text).toContain("💳 PayPoints: مفيش شغل مفتوح");
  });

  it("a project's own manager and tag are used", () => {
    const cfg = { ...config, projects: { [BENU]: { name: "🎓 BENU", pm: ["benu-pm@example.com"], tag: "phase-1" } } };
    const tasks = [task({ name: "Tagged", tags: [{ name: "phase-1" }] }), task({ name: "Untagged" })];
    const { messages } = buildMessages({ config: cfg, projects: [{ id: BENU, name: "🎓 BENU", pm: ["benu-pm@example.com"], tag: "phase-1" }], tasks, now: NOW, previous: {} });
    const [report] = byKind(messages, "project");
    expect(report.to).toEqual(["benu-pm@example.com"]);
    expect(report.html).toContain("Tagged");
    expect(report.html).not.toContain("Untagged");
  });

  it("flags late, unowned and undated tasks and counts the days to a deadline", () => {
    const tasks = [task({ name: "Late one", due_date: at(-30) }), task({ name: "Nobody", assignees: [], due_date: null })];
    const p = [{ id: BENU, name: "🎓 BENU", deadline: "2026-12-20T23:59:00+02:00" }];
    const { messages } = buildMessages({ config, projects: p, tasks, now: NOW, previous: {} });
    const text = byKind(messages, "project")[0].text;
    expect(text).toContain("🔴 متأخر");
    expect(text).toMatch(/متأخرة:\n- Late one/);
    expect(text).toMatch(/من غير مسئول:\n- Nobody/);
    expect(text).toMatch(/من غير موعد:\n- Nobody/);
    expect(text).toContain("باقي 8 أيام");
  });
});

describe("personal emails", () => {
  it("one email per employee across projects; nobody marked personal_email:false, nobody without email", () => {
    const tasks = [
      task({ assignees: [ZIAD] }),
      task({ assignees: [ZIAD], folder: { id: PAY } }),
      task({ assignees: [AHMED] }),
      task({ assignees: [{ id: 5, username: "no mail", email: "" }] }),
    ];
    const { messages } = buildMessages({ config, projects, tasks, now: NOW, previous: {} });
    const personal = byKind(messages, "person");
    expect(personal.map((m) => m.to[0])).toEqual(["zamtag11@example.com"]);
    expect(personal[0].subject).toBe("📋 مهامك اليومية — 2026-12-12");
    expect(personal[0].text).toContain("## 🎓 BENU");
    expect(personal[0].text).toContain("## 💳 PayPoints");
  });

  it("each employee sees only their own tasks", () => {
    const tasks = [task({ name: "Abdo's" }), task({ name: "Ziad's", assignees: [ZIAD] })];
    const { messages } = buildMessages({ config, projects, tasks, now: NOW, previous: {} });
    const abdo = messages.find((m) => m.to[0] === "abdo@example.com")!;
    expect(abdo.text).toContain("Abdo's");
    expect(abdo.text).not.toContain("Ziad's");
  });

  it("done in the last 24h, still open, and tomorrow: overdue, then due by tomorrow, then in progress", () => {
    const tasks = [
      task({ name: "Closed today", status: done, date_closed: at(-3), date_updated: at(-3) }),
      task({ name: "Closed last week", status: done, date_closed: at(-170), date_updated: at(-1) }),
      task({ name: "Working, due later", status: inProgress, due_date: at(24 * 10) }),
      task({ name: "Due tomorrow", due_date: at(20) }),
      task({ name: "Overdue", due_date: at(-24) }),
      task({ name: "Due next week", due_date: at(24 * 7) }),
      task({ name: "No date", due_date: null }),
    ];
    const { messages } = buildMessages({ config, projects, tasks, now: NOW, previous: {} });
    const text = messages.find((m) => m.to[0] === "abdo@example.com")!.text;
    const doneBlock = text.split("⏳")[0];
    expect(doneBlock).toContain("Closed today");
    expect(doneBlock).not.toContain("Closed last week");
    const tomorrow = text.split("📅 المطلوب بكرة:")[1];
    const order = ["Overdue", "Due tomorrow", "Working, due later"].map((n) => tomorrow.indexOf(n));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(tomorrow).not.toContain("- Due next week");
    expect(text).toContain("⚠️ No date: تاسك من غير موعد، حدّد موعد على ClickUp.");
    expect(text).toContain("لو فيه حاجة مش صح، حدّثها على ClickUp");
  });
});

describe("status-update nudge (§3.7)", () => {
  it("counts a move to in review, not a move to done, and tells the employee", () => {
    const a = task({ name: "Moved", status: inReview });
    const b = task({ name: "Closed by the PM", status: done, date_closed: at(-1), date_updated: at(-1) });
    const previous = { [a.id as string]: "in progress", [b.id as string]: "in review" };
    const { messages } = buildMessages({ config, projects, tasks: [a, b], now: NOW, previous });
    const abdo = messages.find((m) => m.to[0] === "abdo@example.com")!;
    expect(abdo.text).toContain("✅ حدّثت حالة 1 تاسك النهارده");
    expect(abdo.text).toContain("Moved: من «in progress» لـ «in review»");
    expect(abdo.text).not.toContain("Closed by the PM: من");
    expect(byKind(messages, "project")[0].text).toContain("✅ عبد الرحيم صقر: حدّث 1 تاسك");
  });

  it("no change → ⚠️ in the email and in the manager's report", () => {
    const a = task({ status: inProgress });
    const { messages } = buildMessages({ config, projects, tasks: [a], now: NOW, previous: { [a.id as string]: "in progress" } });
    expect(messages.find((m) => m.to[0] === "abdo@example.com")!.text).toContain("⚠️ ماحدّثتش حالة أي تاسك النهارده");
    expect(byKind(messages, "project")[0].text).toContain("⚠️ عبد الرحيم صقر: ماحدّثش النهارده");
  });

  it("the third working day without an update goes red", () => {
    const a = task();
    const streaks = { "112653790": { days: 2, last: "2026-12-10", before: 1 } };
    const { messages, streaks: next } = buildMessages({ config, projects, tasks: [a], now: NOW, previous: { [a.id as string]: "to do" }, streaks });
    expect(next["112653790"].days).toBe(3);
    expect(messages.find((m) => m.to[0] === "abdo@example.com")!.text).toContain("ده اليوم رقم 3 من غير تحديث");
    expect(byKind(messages, "project")[0].html).toContain("ماحدّثش من 3 أيام شغل");
  });

  it("Friday: no warning and the streak stays", () => {
    const friday = new Date("2026-12-11T18:00:00Z");
    const a = task({ due_date: String(friday.getTime() + 48 * H) });
    const streaks = { "112653790": { days: 2, last: "2026-12-10", before: 1 } };
    const { messages, streaks: next } = buildMessages({ config, projects, tasks: [a], now: friday, previous: { [a.id as string]: "to do" }, streaks });
    expect(next["112653790"].days).toBe(2);
    expect(messages.find((m) => m.to[0] === "abdo@example.com")!.text).not.toContain("ماحدّثتش");
  });

  it("the streak doesn't grow when the same day runs twice", () => {
    const once = R.nextStreaks({}, [{ id: "1", updated: false }], { today: "2026-12-12", weekend: false });
    const twice = R.nextStreaks(once, [{ id: "1", updated: false }], { today: "2026-12-12", weekend: false });
    expect(twice["1"].days).toBe(1);
    const next = R.nextStreaks(twice, [{ id: "1", updated: true }], { today: "2026-12-13", weekend: false });
    expect(next["1"].days).toBe(0);
  });

  it("first run: falls back to ClickUp time in status, only for counted statuses in the last 24h", () => {
    const data = {
      a: { current_status: { status: "in progress", total_time: { since: at(-5) } } },
      b: { current_status: { status: "to do", total_time: { since: at(-5) } } },
      c: { current_status: { status: "in review", total_time: { since: at(-30) } } },
      d: { current_status: { status: "done", total_time: { since: at(-1) } }, status_history: [{ status: "in review", total_time: { since: at(-6) } }] },
    };
    const changes = R.changesFromTimeInStatus(data, NOW);
    expect(Array.from(changes.keys()).sort()).toEqual(["a", "d"]);
  });

  it("no snapshot and no time in status: says it isn't available, no ⚠️, streaks unchanged", () => {
    const streaks = { "112653790": { days: 2, last: "2026-12-10", before: 1 } };
    const { messages, streaks: next, nudgeAvailable } = buildMessages({ config, projects, tasks: [task()], now: NOW, previous: null, streaks });
    expect(nudgeAvailable).toBe(false);
    expect(next).toEqual(streaks);
    expect(messages.find((m) => m.to[0] === "abdo@example.com")!.text).not.toContain("ماحدّثتش");
    expect(byKind(messages, "project")[0].text).toContain("مش متاح النهارده");
  });
});

describe("routing and sending", () => {
  const msgs = [
    { kind: "project", key: "p", to: ["pm@example.com", "pm2@example.com"], subject: "S1", html: "", text: "" },
    { kind: "person", key: "1", to: ["abdo@example.com"], subject: "S2", html: "", text: "" },
  ];

  it("--only keeps that person's emails; --to sends everything to the test address", () => {
    expect(route(msgs, { only: "pm2@example.com", to: null })).toEqual([{ ...msgs[0], to: ["pm2@example.com"] }]);
    const test = route(msgs, { only: null, to: "me@example.com" });
    expect(test.map((m) => m.to)).toEqual([["me@example.com"], ["me@example.com"]]);
    expect(test[1].subject).toContain("abdo@example.com");
  });

  it("parseArgs refuses a flag with no value", () => {
    expect(() => parseArgs(["--only"])).toThrow("--only needs a value");
    expect(parseArgs(["--data", "x.json"]).dryRun).toBe(true);
  });

  const env = { MAIL_HOST: "smtp.gmail.com", MAIL_PORT: "587", MAIL_USER: "r@example.com", MAIL_PASS: "abcd efgh", MAIL_FROM: "NIT <r@example.com>" };

  it("one failed email doesn't stop the others and is tried once more", async () => {
    let calls = 0;
    const sendMail = vi.fn(async (m: { to: string }) => {
      calls++;
      if (m.to === "pm@example.com, pm2@example.com" && calls === 1) throw new Error("421 try later");
      return { messageId: `id${calls}` };
    });
    const sleep = vi.fn(async () => {});
    const r = await sendAll(env, msgs, { createTransport: () => ({ sendMail }), sleep });
    expect(r).toEqual({ sent: 2, failed: [] });
    expect(sendMail).toHaveBeenCalledTimes(3);
  });

  it("an email that fails twice is reported as failed", async () => {
    const sendMail = vi.fn(async (m: { to: string }) => {
      if (m.to === "abdo@example.com") throw new Error("550 rejected");
      return {};
    });
    const r = await sendAll(env, msgs, { createTransport: () => ({ sendMail }), sleep: async () => {} });
    expect(r.sent).toBe(1);
    expect(r.failed.map((m: { key: string }) => m.key)).toEqual(["1"]);
  });
});

describe("main", () => {
  let dir: string;
  const env = (): NodeJS.ProcessEnv => ({
    NODE_ENV: "test",
    CLICKUP_TOKEN: "pk_test",
    MAIL_HOST: "smtp.gmail.com",
    MAIL_PORT: "587",
    MAIL_USER: "r@example.com",
    MAIL_PASS: "x",
    MAIL_FROM: "NIT <r@example.com>",
    STATE_DIR: path.join(dir, "state"),
  });
  const sent: { to: string; subject: string }[] = [];
  const createTransport = () => ({ sendMail: async (m: { to: string; subject: string }) => (sent.push(m), {}) });
  const fakeClickup = (tasks: T[]) => ({
    fetchProjects: async () => projects,
    fetchTasks: async () => tasks,
    fetchTimeInStatus: async () => null,
    fetchCommits: async () => null,
  });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "nit-reports-"));
    sent.length = 0;
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("ClickUp down: one failure email to the managers, nothing to the employees", async () => {
    const r = await main([], env(), {
      now: NOW,
      config,
      createTransport,
      sleep: async () => {},
      clickup: { ...fakeClickup([]), fetchProjects: async () => { throw new Error("ClickUp 401"); } },
    });
    expect(r.ok).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("pm@example.com");
    expect(sent[0].subject).toContain("فشل");
  });

  it("a full run sends and saves today's statuses; the next day compares with them", async () => {
    const a = task({ name: "A" });
    await main([], env(), { now: NOW, config, createTransport, sleep: async () => {}, clickup: fakeClickup([a]) });
    expect(fs.readdirSync(path.join(dir, "state")).sort()).toEqual(["statuses-2026-12-12.json", "streaks.json"]);
    sent.length = 0;
    const tomorrow = new Date(NOW.getTime() + 24 * H);
    const moved = { ...a, status: inProgress };
    await main([], env(), { now: tomorrow, config, createTransport, sleep: async () => {}, clickup: fakeClickup([moved]) });
    const abdo = sent.find((m) => m.to === "abdo@example.com") as unknown as { text: string };
    expect(abdo.text).toContain("A: من «to do» لـ «in progress»");
  });

  it("--dry-run and --only send/save nothing that would spoil the day's run", async () => {
    const out = path.join(dir, "preview");
    const r = await main(["--dry-run", "--out", out], env(), { now: NOW, config, createTransport, clickup: fakeClickup([task()]) });
    expect(r.ok).toBe(true);
    expect(sent).toHaveLength(0);
    // BENU report, the "no open work" email for PayPoints, and Abdulrahim's own email.
    expect(fs.readdirSync(out).map((f) => f.split("-")[1]).sort()).toEqual(["idle", "person", "project"]);
    expect(fs.existsSync(path.join(dir, "state"))).toBe(false);

    await main(["--only", "abdo@example.com"], env(), { now: NOW, config, createTransport, sleep: async () => {}, clickup: fakeClickup([task()]) });
    expect(sent.map((m) => m.to)).toEqual(["abdo@example.com"]);
    expect(fs.existsSync(path.join(dir, "state"))).toBe(false);
  });
});

describe("ClickUp reading", () => {
  const json = (body: unknown) => ({ ok: true, json: async () => body, text: async () => "" });

  it("projects are the space's folders minus the excluded and paused ones", async () => {
    const fetchImpl = vi.fn(async (_url: string) =>
      json({ folders: [{ id: "1", name: "A" }, { id: "1200390000011120", name: "PMO" }, { id: "3", name: "C" }] }),
    );
    const cfg = { ...config, projects: { "3": { paused: true } } };
    const got = await C.fetchProjects("pk", cfg, { fetchImpl });
    expect(got).toEqual([{ id: "1", folderName: "A", name: "A" }]);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("/space/901510635971/folder?archived=false");
  });

  it("tasks: open ones of every folder plus the recently updated, all pages, no duplicates, GET only", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init: { method?: string }) => {
      expect(init.method ?? "GET").toBe("GET");
      urls.push(url);
      const q = new URL(url).searchParams;
      if (q.get("include_closed") === "false") return json(q.get("page") === "0" ? { tasks: [{ id: "a" }], last_page: false } : { tasks: [{ id: "b" }], last_page: true });
      return json({ tasks: [{ id: "b" }, { id: "c" }], last_page: true });
    });
    const tasks = await C.fetchTasks("pk", config, [{ id: "11" }, { id: "22" }], { now: NOW, fetchImpl });
    expect(tasks.map((t: { id: string }) => t.id).sort()).toEqual(["a", "b", "c"]);
    expect(urls).toHaveLength(3);
    const first = new URL(urls[0]);
    expect(first.pathname).toBe("/api/v2/team/90152489100/task");
    expect(first.searchParams.getAll("project_ids[]")).toEqual(["11", "22"]);
    expect(Number(new URL(urls[2]).searchParams.get("date_updated_gt"))).toBeLessThan(NOW.getTime() - 24 * H);
  });

  it("a ClickUp error carries the status", async () => {
    const fetchImpl = async () => ({ ok: false, status: 401, text: async () => "Token invalid", json: async () => ({}) });
    await expect(C.fetchProjects("pk", config, { fetchImpl })).rejects.toThrow("ClickUp 401");
  });
});
