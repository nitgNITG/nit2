// -----------------------------------------------------------------------------
// NIT daily reports: the pure part (no network, no files).
//
// Turns ClickUp tasks into:
//   - one report per project (ClickUp Folder in Team Space) for its manager,
//   - one personal email per employee (done / still open / needed tomorrow),
//   - the status-update nudge (spec pm/daily-reports-spec.md §3.7).
// The PM report layout follows the PayPoints PP-F5 report
// (nitgNITG/mostasmer ops/daily-report), generalised to every project.
// -----------------------------------------------------------------------------

export const TZ = "Africa/Cairo";
export const DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_COUNTED_STATUSES = ["in progress", "blocked", "in review", "ready to deploy"];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const ms = (v) => (v == null || v === "" ? null : Number(v));
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const fmt = (opts) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: TZ, ...opts });
const dayFmt = fmt({ weekday: "long", day: "numeric", month: "long" });
const dateTimeFmt = fmt({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** YYYY-MM-DD in Cairo. */
export const isoDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));
export const showDate = (t) => (t == null ? "—" : dayFmt.format(new Date(t)));
export const showDateTime = (t) => (t == null ? "—" : dateTimeFmt.format(new Date(t)));

/** Day of the week in Cairo, 0 = Sunday … 5 = Friday, 6 = Saturday. */
export function cairoWeekday(d) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(new Date(d));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

/** "+02:00" / "+03:00": Cairo's UTC offset on that day (Egypt has summer time). */
function cairoOffset(d) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" })
    .formatToParts(new Date(d))
    .find((p) => p.type === "timeZoneName")?.value;
  const m = /GMT([+-]\d{2}:\d{2})/.exec(part ?? "");
  return m ? m[1] : "+00:00";
}

/** The last millisecond of tomorrow, Cairo time. */
export function endOfTomorrow(now) {
  const today = Date.parse(`${isoDay(now)}T12:00:00Z`);
  const tomorrow = isoDay(today + DAY);
  return Date.parse(`${tomorrow}T23:59:59.999${cairoOffset(today + DAY)}`);
}

/** Calendar days in Cairo from today to the deadline's day (0 = today, negative = past). */
export function daysLeft(deadline, now) {
  const day = (d) => Date.parse(`${isoDay(d)}T00:00:00Z`);
  return Math.round((day(deadline) - day(now)) / DAY);
}

const collator = new Intl.Collator("ar", { numeric: true, sensitivity: "base" });
const byName = (a, b) => collator.compare(a.name, b.name);
const byDue = (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || byName(a, b);

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

/** done | progress | todo, from ClickUp's status type (names differ between places). */
export function stage(task) {
  const type = task.status?.type;
  if (type === "done" || type === "closed") return "done";
  if (type === "open") return "todo";
  return "progress";
}

const STAGE_AR = { done: "خلصت", progress: "شغالة", todo: "لسه" };

/** Display name of a ClickUp user: config.people name, then username, then email. */
export function personName(user, people = {}) {
  return people[String(user.id)]?.name || user.username || user.email || String(user.id);
}

/** Each task with what the reports need to know about it. */
export function analyse(tasks, { now, people = {} }) {
  const t0 = new Date(now).getTime();
  const today = isoDay(t0);
  return tasks.map((task) => {
    const st = stage(task);
    const due = ms(task.due_date);
    const updated = ms(task.date_updated);
    const closed = ms(task.date_done) ?? ms(task.date_closed);
    const open = st !== "done";
    const statusName = task.status?.status ?? "";
    const stale = open && updated != null && t0 - updated > DAY;
    const dueSoonTodo = st === "todo" && due != null && due >= t0 && due - t0 <= DAY;
    const assignees = (task.assignees ?? []).map((a) => ({
      id: String(a.id),
      email: (a.email ?? "").trim().toLowerCase(),
      name: personName(a, people),
    }));
    return {
      id: task.id,
      name: task.name ?? "",
      url: task.url ?? `https://app.clickup.com/t/${task.id}`,
      parent: task.parent ?? null,
      folderId: task.folder?.id != null ? String(task.folder.id) : null,
      tags: (task.tags ?? []).map((t) => t.name),
      stage: st,
      open,
      statusName,
      status: statusName.toLowerCase(),
      blocked: /block/i.test(statusName),
      inProgress: statusName.toLowerCase() === "in progress",
      assignees,
      assigneeNames: assignees.map((a) => a.name),
      due,
      updated,
      closed,
      // Late once its day (Cairo) is over: ClickUp keeps a date-only due date at 04:00 that day.
      overdue: open && due != null && isoDay(due) < today,
      stale,
      atRisk: stale || dueSoonTodo,
      updatedToday: updated != null && t0 - updated <= DAY,
      closedToday: !open && closed != null && t0 - closed <= DAY,
    };
  });
}

/** Top-level tasks with their subtasks under them (a subtask whose parent isn't listed stands alone). */
export function tree(rows) {
  const ids = new Set(rows.map((r) => r.id));
  const roots = rows.filter((r) => !r.parent || !ids.has(r.parent)).sort(byName);
  const out = [];
  const walk = (row, depth) => {
    out.push({ row, depth });
    rows.filter((r) => r.parent === row.id).sort(byName).forEach((c) => walk(c, depth + 1));
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}

export function overall(rows) {
  if (rows.some((r) => r.overdue)) return { key: "late", icon: "🔴", label: "متأخر" };
  if (rows.some((r) => r.atRisk)) return { key: "risk", icon: "🟠", label: "في خطر" };
  return { key: "ok", icon: "🟢", label: "على المسار" };
}

// ---------------------------------------------------------------------------
// Status-update nudge (§3.7)
// ---------------------------------------------------------------------------

/** { taskId: status } of every open task, saved each day to compare with the next day. */
export function snapshotOf(rows) {
  return Object.fromEntries(rows.filter((r) => r.open).map((r) => [r.id, r.status]));
}

/**
 * Status changes since the previous snapshot that count as "the employee updated":
 * the task now sits in one of the counted statuses (not done: the PM closes).
 * @returns Map<taskId, {from, to}>
 */
export function changesFromSnapshot(previous, rows, counted = DEFAULT_COUNTED_STATUSES) {
  const out = new Map();
  for (const r of rows) {
    if (!(r.id in previous)) continue;
    const from = previous[r.id];
    if (from !== r.status && counted.includes(r.status)) out.set(r.id, { from, to: r.status });
  }
  return out;
}

/**
 * Fallback when there is no snapshot yet: ClickUp's bulk time-in-status.
 * A task counts when it entered a counted status in the last 24 hours.
 */
export function changesFromTimeInStatus(data, now, counted = DEFAULT_COUNTED_STATUSES) {
  const t0 = new Date(now).getTime();
  const out = new Map();
  for (const [id, info] of Object.entries(data ?? {})) {
    const entries = [...(info.status_history ?? [])];
    if (info.current_status) entries.push(info.current_status);
    let best = null;
    for (const e of entries) {
      const since = ms(e.total_time?.since);
      const status = String(e.status ?? "").toLowerCase();
      if (since == null || t0 - since > DAY || since > t0) continue;
      if (!counted.includes(status)) continue;
      if (!best || since > best.since) best = { since, to: status };
    }
    if (best) out.set(id, { from: null, to: best.to });
  }
  return out;
}

/**
 * Days in a row each person went without an update. Working days only: the
 * weekend leaves the count as it was. Running twice on one day gives the same result.
 * @param previous  { userId: { days, last, before } }
 * @param people    [{ id, updated: boolean }] everyone with open tasks today
 */
export function nextStreaks(previous, people, { today, weekend }) {
  const out = { ...previous };
  for (const p of people) {
    const prev = previous[p.id] ?? { days: 0, last: null, before: 0 };
    const base = prev.last === today ? prev.before ?? 0 : prev.days ?? 0;
    const days = weekend ? base : p.updated ? 0 : base + 1;
    out[p.id] = { days, last: today, before: base };
  }
  return out;
}

/** What each person's nudge says. Map<userId, {count, changes:[{row, from, to}], streak, weekend, available}> */
export function nudges(rows, changes, streaks, { weekend, available = true }) {
  const out = new Map();
  for (const r of rows) {
    for (const a of r.assignees) {
      if (!out.has(a.id)) out.set(a.id, { count: 0, changes: [], streak: streaks[a.id]?.days ?? 0, weekend, available });
      const c = changes?.get(r.id);
      if (c) {
        const n = out.get(a.id);
        n.changes.push({ row: r, ...c });
        n.count++;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

/** Everything one project's manager report says. */
export function buildProjectModel({ project, rows, now, commits = null, changes, streaks = {}, weekend = false, available = true, skip = new Set() }) {
  const deadline = project.deadline ? new Date(project.deadline) : null;
  const open = rows.filter((r) => r.open);
  const shown = rows.filter((r) => r.open || r.closedToday);
  const counts = { progress: 0, todo: 0 };
  for (const r of open) counts[r.stage]++;

  const byPerson = new Map();
  for (const r of open) {
    for (const who of r.assigneeNames.length ? r.assigneeNames : ["من غير مسئول"]) {
      if (!byPerson.has(who)) byPerson.set(who, []);
      byPerson.get(who).push(r);
    }
  }

  // Status-update line per employee with open tasks here (PMs listed in skip are not tracked).
  const projectNudges = nudges(open.concat(rows.filter((r) => r.closedToday)), changes, streaks, { weekend, available });
  const people = new Map();
  for (const r of open) for (const a of r.assignees) if (!skip.has(a.id)) people.set(a.id, a.name);
  const statusUpdates = [...people.entries()]
    .map(([id, name]) => ({ id, name, ...projectNudges.get(id) }))
    .sort((a, b) => collator.compare(a.name, b.name));

  return {
    project,
    date: isoDay(now),
    dateLabel: showDate(now),
    deadlineLabel: deadline ? showDate(deadline) : null,
    daysLeft: deadline ? daysLeft(deadline, now) : null,
    status: overall(open),
    counts,
    openCount: open.length,
    doneToday: rows.filter((r) => r.closedToday).length,
    table: tree(shown),
    today: rows.filter((r) => r.updatedToday).sort((a, b) => b.updated - a.updated),
    commits,
    statusUpdates: available ? statusUpdates : null,
    weekend,
    risks: {
      overdue: open.filter((r) => r.overdue).sort(byDue),
      stale: open.filter((r) => r.stale).sort((a, b) => a.updated - b.updated),
      noAssignee: open.filter((r) => !r.assignees.length).sort(byName),
      noDue: open.filter((r) => r.due == null).sort(byName),
      blocked: open.filter((r) => r.blocked).sort(byName),
    },
    tomorrow: [...byPerson.entries()]
      .sort(([a], [b]) => collator.compare(a, b))
      .map(([who, list]) => ({ who, tasks: [...list].sort(byDue) })),
  };
}

/**
 * The "needed tomorrow" list: overdue, then due by end of tomorrow, then in progress.
 * Sorting by due date alone gives that order (overdue < due by tomorrow < the rest; no date last).
 */
export function neededTomorrow(openRows, now) {
  const limit = endOfTomorrow(now);
  return openRows.filter((r) => r.overdue || (r.due != null && r.due <= limit) || r.inProgress).sort(byDue);
}

/**
 * One employee's personal email: their tasks in every project.
 * @param projects [{ id, name, rows }] the rows already limited to this person
 */
export function buildPersonModel({ person, projects, now, nudge }) {
  const sections = projects
    .map((p) => {
      const open = p.rows.filter((r) => r.open).sort(byDue);
      return {
        name: p.name,
        done: p.rows.filter((r) => r.closedToday).sort(byName),
        open,
        tomorrow: neededTomorrow(open, now),
        noDue: open.filter((r) => r.due == null),
      };
    })
    .filter((s) => s.done.length || s.open.length)
    .sort((a, b) => collator.compare(a.name, b.name));
  return { person, date: isoDay(now), dateLabel: showDate(now), nudge, sections, hasOpen: sections.some((s) => s.open.length) };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const css = {
  body: "font-family:Tahoma,Arial,sans-serif;font-size:14px;color:#1f2937;line-height:1.6;margin:0;padding:16px;background:#ffffff",
  h1: "font-size:20px;margin:0 0 4px",
  h2: "font-size:16px;margin:24px 0 8px;padding-bottom:4px;border-bottom:2px solid #e5e7eb",
  table: "border-collapse:collapse;width:100%;font-size:13px",
  th: "background:#f3f4f6;border:1px solid #d1d5db;padding:6px 8px;text-align:right;white-space:nowrap",
  td: "border:1px solid #e5e7eb;padding:6px 8px;text-align:right;vertical-align:top",
  muted: "color:#6b7280",
  box: "border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;background:#f9fafb",
  good: "border:1px solid #a7f3d0;border-radius:8px;padding:10px 12px;background:#ecfdf5",
  warn: "border:1px solid #fcd34d;border-radius:8px;padding:10px 12px;background:#fffbeb",
  bad: "border:1px solid #fca5a5;border-radius:8px;padding:10px 12px;background:#fef2f2",
};
const STAGE_COLOR = { done: "#059669", progress: "#2563eb", todo: "#6b7280" };
export const STREAK_RED = 3;

const flags = (r) => `${r.overdue ? " 🔴" : ""}${r.stale ? " ⚠️" : ""}`;
const link = (r) => `<a href="${esc(r.url)}" style="color:#1d4ed8;text-decoration:none">${esc(r.name)}</a>`;
const statusCell = (r) =>
  `<span style="color:${STAGE_COLOR[r.stage]};font-weight:bold">${esc(STAGE_AR[r.stage])}</span>` +
  (r.statusName ? ` <span style="${css.muted}">(${esc(r.statusName)})</span>` : "");
const list = (items) =>
  items.length ? `<ul style="margin:4px 0;padding-right:20px">${items.map((i) => `<li>${i}</li>`).join("")}</ul>` : "";
const page = (title, inner) => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body dir="rtl" style="${css.body}">
<div dir="rtl" style="max-width:900px;margin:0 auto;text-align:right">
${inner}
</div>
</body>
</html>
`;
const FOOTER = "اتبعت أوتوماتيك من سيرفر NIT (التقارير اليومية).";
const PERSONAL_FOOTER = "لو فيه حاجة مش صح، حدّثها على ClickUp. التقرير بيتعمل منه أوتوماتيك.";

const daysLeftAr = (n, label) =>
  n < 0
    ? `عدّى الموعد (${label})`
    : n === 0
      ? `النهارده آخر يوم (${label})`
      : `باقي ${n} ${n === 1 ? "يوم" : n === 2 ? "يومين" : "أيام"} على ${label} آخر اليوم`;

/** One line about one person's status updates, for the PM report. */
export function statusUpdateLine(u) {
  if (u.count > 0) return { icon: "✅", text: `${u.name}: حدّث ${u.count} تاسك` };
  if (u.weekend) return { icon: "➖", text: `${u.name}: ماحدّثش (إجازة)` };
  if (u.streak >= STREAK_RED) return { icon: "🔴", text: `${u.name}: ماحدّثش من ${u.streak} أيام شغل`, red: true };
  return { icon: "⚠️", text: `${u.name}: ماحدّثش النهارده` };
}

/** The nudge at the top of a personal email, or null when there is nothing to say. */
export function nudgeMessage(nudge, hasOpen) {
  if (!nudge || nudge.available === false) return null;
  if (nudge.count > 0) {
    return {
      kind: "good",
      text: `✅ حدّثت حالة ${nudge.count} تاسك النهارده. شكراً، كمّل كده.`,
      items: nudge.changes.map((c) => ({ row: c.row, text: c.from ? `من «${c.from}» لـ «${c.to}»` : `بقت «${c.to}»` })),
    };
  }
  if (!hasOpen || nudge.weekend) return null;
  let text =
    "⚠️ ماحدّثتش حالة أي تاسك النهارده. لو بدأت في تاسك حوّلها in progress، لو خلصتها حوّلها in review، لو واقف حوّلها blocked واكتب السبب في كومنت.";
  if (nudge.streak >= STREAK_RED) text += ` ده اليوم رقم ${nudge.streak} من غير تحديث.`;
  return { kind: nudge.streak >= STREAK_RED ? "bad" : "warn", text, items: [] };
}

export const projectSubject = (m) => `${m.project.name} — التقرير اليومي ${m.date}`;
export const personSubject = (m) => `📋 مهامك اليومية — ${m.date}`;

export function renderProjectHtml(m) {
  const c = m.counts;
  const rowsHtml = m.table
    .map(({ row: r, depth }) => {
      const pad = depth ? `padding-right:${8 + depth * 18}px` : "font-weight:bold";
      return `<tr>
  <td style="${css.td};${pad}">${depth ? "↳ " : ""}${link(r)}${flags(r)}</td>
  <td style="${css.td}">${esc(r.assigneeNames.join("، ") || "—")}</td>
  <td style="${css.td}">${statusCell(r)}</td>
  <td style="${css.td};white-space:nowrap">${esc(showDate(r.due))}</td>
  <td style="${css.td};white-space:nowrap">${esc(showDateTime(r.updated))}</td>
</tr>`;
    })
    .join("\n");

  const todayItems = m.today.map((r) => `${link(r)}: ${statusCell(r)}`);
  const commitItems = (m.commits ?? []).map(
    (k) =>
      `<a href="${esc(k.url)}" style="color:#1d4ed8;font-family:monospace">${esc(k.sha)}</a> ${esc(k.subject)} <span style="${css.muted}">(${esc(k.author)})</span>`,
  );
  const commitsHtml =
    m.commits == null
      ? ""
      : `<p style="margin:12px 0 4px"><b>الـ commits (${esc(m.project.github_repo ?? "")})</b></p>` +
        (commitItems.length ? list(commitItems) : `<p style="${css.muted};margin:0">مفيش commits.</p>`);

  const updatesHtml =
    m.statusUpdates == null
      ? `<p style="${css.muted};margin:0">مش متاح النهارده (مفيش بيانات حالة من امبارح).</p>`
      : m.statusUpdates.length
        ? list(
            m.statusUpdates.map((u) => {
              const l = statusUpdateLine(u);
              return `${l.icon} ${l.red ? `<b style="color:#b91c1c">${esc(l.text)}</b>` : esc(l.text)}`;
            }),
          )
        : `<p style="${css.muted};margin:0">مفيش حد عليه تاسكات مفتوحة.</p>`;

  const rk = m.risks;
  const riskBlock = (title, items, show) =>
    items.length ? `<p style="margin:8px 0 0"><b>${title}</b></p>${list(items.map(show))}` : "";
  const risksHtml =
    riskBlock("متأخرة (عدّى موعدها)", rk.overdue, (r) => `🔴 ${link(r)}: الموعد ${esc(showDate(r.due))}`) +
    riskBlock("متوقفة (من غير تحديث أكتر من 24 ساعة)", rk.stale, (r) => `⚠️ ${link(r)}: آخر تحديث ${esc(showDateTime(r.updated))}`) +
    riskBlock("من غير مسئول", rk.noAssignee, link) +
    riskBlock("من غير موعد", rk.noDue, link) +
    riskBlock("حالتها blocked", rk.blocked, link);

  const tomorrowHtml = m.tomorrow
    .map(({ who, tasks }) => `<p style="margin:8px 0 0"><b>${esc(who)}</b></p>` + list(tasks.map((r) => `${link(r)}${flags(r)}: ${esc(showDate(r.due))}`)))
    .join("");

  const summary =
    `${m.status.icon} <b>${esc(m.status.label)}</b> · ${m.openCount} تاسك مفتوحة: <b>${c.progress}</b> شغالة / <b>${c.todo}</b> لسه · ` +
    `<b>${m.doneToday}</b> خلصت في آخر 24 ساعة` +
    (m.daysLeft != null ? ` · <b>${esc(daysLeftAr(m.daysLeft, m.deadlineLabel))}</b>` : "");

  return page(
    projectSubject(m),
    `<h1 style="${css.h1}">${esc(m.project.name)} — التقرير اليومي</h1>
<p style="${css.muted};margin:0">${esc(m.dateLabel)}</p>

<h2 style="${css.h2}">1. الحالة العامة</h2>
<p style="${css.box};margin:0">${summary}</p>

<h2 style="${css.h2}">2. التاسكات</h2>
<table role="table" dir="rtl" style="${css.table}">
<thead><tr>
  <th style="${css.th}">التاسك</th><th style="${css.th}">المسئول</th><th style="${css.th}">الحالة</th>
  <th style="${css.th}">الموعد</th><th style="${css.th}">آخر تحديث</th>
</tr></thead>
<tbody>
${rowsHtml || `<tr><td colspan="5" style="${css.td}">مفيش تاسكات.</td></tr>`}
</tbody>
</table>
<p style="${css.muted};font-size:12px;margin:4px 0 0">🔴 عدّى موعدها · ⚠️ ماخلصتش ومتحدثتش من أكتر من 24 ساعة</p>

<h2 style="${css.h2}">3. اللي اتعمل في آخر 24 ساعة</h2>
${todayItems.length ? list(todayItems) : `<p style="${css.muted};margin:0">مفيش تاسكات اتحدثت.</p>`}
${commitsHtml}

<h2 style="${css.h2}">4. تحديث الحالة</h2>
${updatesHtml}

<h2 style="${css.h2}">5. مخاطر وعوائق</h2>
${risksHtml || `<p style="${css.muted};margin:0">مفيش.</p>`}

<h2 style="${css.h2}">6. المطلوب بكرة</h2>
${tomorrowHtml || `<p style="${css.muted};margin:0">كل التاسكات خلصت.</p>`}

<p style="${css.muted};font-size:12px;margin-top:24px">${FOOTER}</p>`,
  );
}

export function renderProjectText(m) {
  const c = m.counts;
  const line = (r) => `${r.name}${flags(r)}`;
  const out = [projectSubject(m), m.dateLabel, "", "1. الحالة العامة"];
  out.push(
    `${m.status.icon} ${m.status.label} · ${m.openCount} تاسك مفتوحة: ${c.progress} شغالة / ${c.todo} لسه · ${m.doneToday} خلصت في آخر 24 ساعة` +
      (m.daysLeft != null ? ` · ${daysLeftAr(m.daysLeft, m.deadlineLabel)}` : ""),
    "",
    "2. التاسكات",
  );
  for (const { row: r, depth } of m.table) {
    out.push(
      `${"  ".repeat(depth)}${depth ? "↳ " : "- "}${line(r)} | ${r.assigneeNames.join("، ") || "—"} | ${STAGE_AR[r.stage]}${r.statusName ? ` (${r.statusName})` : ""} | ${showDate(r.due)} | ${showDateTime(r.updated)}`,
      `${"  ".repeat(depth)}  ${r.url}`,
    );
  }
  out.push("", "3. اللي اتعمل في آخر 24 ساعة");
  if (!m.today.length) out.push("مفيش تاسكات اتحدثت.");
  for (const r of m.today) out.push(`- ${r.name}: ${STAGE_AR[r.stage]}`);
  if (m.commits != null) {
    out.push(`الـ commits (${m.project.github_repo ?? ""}):`);
    if (!m.commits.length) out.push("مفيش commits.");
    for (const k of m.commits) out.push(`- ${k.sha} ${k.subject} (${k.author})`);
  }
  out.push("", "4. تحديث الحالة");
  if (m.statusUpdates == null) out.push("مش متاح النهارده (مفيش بيانات حالة من امبارح).");
  else if (!m.statusUpdates.length) out.push("مفيش حد عليه تاسكات مفتوحة.");
  else for (const u of m.statusUpdates) {
    const l = statusUpdateLine(u);
    out.push(`${l.icon} ${l.text}`);
  }
  out.push("", "5. مخاطر وعوائق");
  const rk = m.risks;
  const block = (title, items, show) => items.length && out.push(`${title}:`, ...items.map((r) => `- ${show(r)}`));
  block("متأخرة", rk.overdue, (r) => `${r.name}: الموعد ${showDate(r.due)}`);
  block("متوقفة أكتر من 24 ساعة", rk.stale, (r) => `${r.name}: آخر تحديث ${showDateTime(r.updated)}`);
  block("من غير مسئول", rk.noAssignee, (r) => r.name);
  block("من غير موعد", rk.noDue, (r) => r.name);
  block("حالتها blocked", rk.blocked, (r) => r.name);
  if (!Object.values(rk).some((l) => l.length)) out.push("مفيش.");
  out.push("", "6. المطلوب بكرة");
  if (!m.tomorrow.length) out.push("كل التاسكات خلصت.");
  for (const { who, tasks } of m.tomorrow) out.push(`${who}:`, ...tasks.map((r) => `- ${line(r)}: ${showDate(r.due)}`));
  out.push("", FOOTER);
  return out.join("\n") + "\n";
}

export function renderPersonHtml(m) {
  const n = nudgeMessage(m.nudge, m.hasOpen);
  const nudgeHtml = n
    ? `<div style="${css[n.kind]};margin:12px 0 0"><p style="margin:0">${esc(n.text)}</p>${list(n.items.map((i) => `${link(i.row)}: ${esc(i.text)}`))}</div>`
    : "";
  const sections = m.sections
    .map((s) => {
      const done = s.done.length ? list(s.done.map((r) => `✅ ${link(r)}`)) : `<p style="${css.muted};margin:0">مفيش.</p>`;
      const open = s.open.length
        ? list(s.open.map((r) => `${link(r)}${flags(r)}: ${statusCell(r)} · ${esc(showDate(r.due))}`))
        : `<p style="${css.muted};margin:0">مفيش.</p>`;
      const tomorrow = s.tomorrow.length
        ? list(s.tomorrow.map((r) => `${link(r)}${flags(r)}: ${esc(showDate(r.due))}`))
        : `<p style="${css.muted};margin:0">مفيش حاجة مستعجلة.</p>`;
      const noDue = s.noDue.map((r) => `<p style="margin:4px 0 0">⚠️ ${link(r)}: تاسك من غير موعد، حدّد موعد على ClickUp.</p>`).join("");
      return `<h2 style="${css.h2}">${esc(s.name)}</h2>
<p style="margin:8px 0 0"><b>✅ اللي اتعمل في آخر 24 ساعة</b></p>${done}
<p style="margin:8px 0 0"><b>⏳ لسه ماخلصش</b></p>${open}
<p style="margin:8px 0 0"><b>📅 المطلوب بكرة</b></p>${tomorrow}${noDue}`;
    })
    .join("\n");
  return page(
    personSubject(m),
    `<h1 style="${css.h1}">📋 مهامك اليومية</h1>
<p style="${css.muted};margin:0">${esc(m.dateLabel)} · أهلاً ${esc(m.person.name)}</p>
${nudgeHtml}
${sections}
<p style="margin-top:24px">${PERSONAL_FOOTER}</p>
<p style="${css.muted};font-size:12px;margin-top:4px">🔴 عدّى موعدها · ⚠️ ماتحدثتش من أكتر من 24 ساعة · ${FOOTER}</p>`,
  );
}

export function renderPersonText(m) {
  const out = [personSubject(m), `${m.dateLabel} · أهلاً ${m.person.name}`, ""];
  const n = nudgeMessage(m.nudge, m.hasOpen);
  if (n) {
    out.push(n.text);
    for (const i of n.items) out.push(`- ${i.row.name}: ${i.text}`);
    out.push("");
  }
  for (const s of m.sections) {
    out.push(`## ${s.name}`, "✅ اللي اتعمل في آخر 24 ساعة:");
    out.push(...(s.done.length ? s.done.map((r) => `- ${r.name}  ${r.url}`) : ["مفيش."]));
    out.push("⏳ لسه ماخلصش:");
    out.push(...(s.open.length ? s.open.map((r) => `- ${r.name}${flags(r)}: ${r.statusName} · ${showDate(r.due)}  ${r.url}`) : ["مفيش."]));
    out.push("📅 المطلوب بكرة:");
    out.push(...(s.tomorrow.length ? s.tomorrow.map((r) => `- ${r.name}${flags(r)}: ${showDate(r.due)}`) : ["مفيش حاجة مستعجلة."]));
    for (const r of s.noDue) out.push(`⚠️ ${r.name}: تاسك من غير موعد، حدّد موعد على ClickUp.`);
    out.push("");
  }
  out.push(PERSONAL_FOOTER);
  return out.join("\n") + "\n";
}

/** One email for a manager listing their projects with no open work (spec §3.5). */
export function renderIdleProjects(names, now) {
  const subject = `مشروعات من غير شغل مفتوح — ${isoDay(now)}`;
  const html = page(
    subject,
    `<h1 style="${css.h1}">مشروعات من غير شغل مفتوح</h1>
<p style="${css.muted};margin:0">${esc(showDate(now))}</p>
${list(names.map((n) => `${esc(n)}: مفيش شغل مفتوح`))}
<p style="${css.muted};font-size:12px;margin-top:24px">${FOOTER}</p>`,
  );
  const text = [subject, ...names.map((n) => `- ${n}: مفيش شغل مفتوح`), "", FOOTER].join("\n") + "\n";
  return { subject, html, text };
}

export function renderFailure(reason, now) {
  const subject = `التقارير اليومية ${isoDay(now)}: فشل`;
  const text = `التقارير فشلت: ${reason}\n\nمفيش تقارير ولا إيميلات للموظفين النهارده بسبب الخطأ ده. هيتحاول تاني بكرة 8 مساءً.\n`;
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;text-align:right"><p><b>التقارير فشلت:</b> ${esc(reason)}</p><p>مفيش تقارير ولا إيميلات للموظفين النهارده بسبب الخطأ ده. هيتحاول تاني بكرة 8 مساءً.</p></div>`;
  return { subject, text, html };
}
