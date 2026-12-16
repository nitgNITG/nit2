// -----------------------------------------------------------------------------
// NIT daily reports: reading ClickUp (and, optionally, GitHub). GET only:
// this never writes to ClickUp.
// -----------------------------------------------------------------------------
import { DAY } from "./report.mjs";

const MAX_PAGES = 100;

/** @typedef {{ fetchImpl?: (url: string, init: any) => Promise<any> }} FetchOpts */

/** @param {string} token @param {string} pathAndQuery @param {FetchOpts} [opts] */
export async function api(token, pathAndQuery, { fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`https://api.clickup.com/api/v2${pathAndQuery}`, {
    headers: { Authorization: token },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`ClickUp ${res.status} on ${pathAndQuery.split("?")[0]}: ${body}`);
  }
  return res.json();
}

/**
 * The projects: every Folder of the space, minus the excluded and paused ones.
 * @param {string} token @param {any} config @param {FetchOpts} [opts]
 */
export async function fetchProjects(token, config, opts) {
  const data = await api(token, `/space/${config.space_id}/folder?archived=false`, opts);
  const exclude = new Set((config.exclude_folders ?? []).map(String));
  return (data.folders ?? [])
    .filter((f) => !exclude.has(String(f.id)))
    .map((f) => ({ id: String(f.id), folderName: f.name, ...(config.projects?.[String(f.id)] ?? {}) }))
    .filter((p) => !p.paused)
    .map((p) => ({ ...p, name: p.name || p.folderName }));
}

async function allPages(token, base, opts) {
  const out = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams(base);
    q.set("page", String(page));
    const data = await api(token, `/team/${opts.workspaceId}/task?${q}`, opts);
    const tasks = data.tasks ?? [];
    out.push(...tasks);
    if (data.last_page !== false || !tasks.length) break;
  }
  return out;
}

/**
 * Every open task of the projects, plus the tasks updated in the last 24 hours
 * (that is where the ones closed today are), subtasks included.
 */
/** @param {string} token @param {any} config @param {Array<{id: string}>} projects @param {FetchOpts & { now?: Date }} [options] */
export async function fetchTasks(token, config, projects, { now = new Date(), ...opts } = {}) {
  const folders = projects.map((p) => ["project_ids[]", p.id]);
  const common = [...folders, ["subtasks", "true"]];
  const o = { ...opts, workspaceId: config.workspace_id };
  const open = await allPages(token, [...common, ["include_closed", "false"]], o);
  const since = new Date(now).getTime() - DAY - 60 * 60 * 1000;
  const recent = await allPages(token, [...common, ["include_closed", "true"], ["date_updated_gt", String(since)]], o);
  const byId = new Map();
  for (const t of [...open, ...recent]) byId.set(t.id, t);
  return [...byId.values()];
}

/**
 * ClickUp's time-in-status for many tasks (100 per request). null when unavailable.
 * @param {string} token @param {string[]} ids @param {FetchOpts} [opts]
 */
export async function fetchTimeInStatus(token, ids, opts) {
  try {
    const out = {};
    for (let i = 0; i < ids.length; i += 100) {
      const q = new URLSearchParams(ids.slice(i, i + 100).map((id) => ["task_ids", id]));
      Object.assign(out, await api(token, `/task/bulk_time_in_status/task_ids?${q}`, opts));
    }
    return out;
  } catch (error) {
    console.error(`[reports] time in status unavailable: ${error.message}`);
    return null;
  }
}

/** Last 24 hours of commits on a repo's branch. null when GitHub can't be read. */
export async function fetchCommits(repo, env, { now = new Date(), branch = "main", fetchImpl = fetch } = {}) {
  const since = new Date(new Date(now).getTime() - DAY).toISOString();
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "nit-daily-reports" };
  if ((env.GITHUB_TOKEN ?? "").trim()) headers.Authorization = `Bearer ${env.GITHUB_TOKEN.trim()}`;
  try {
    const res = await fetchImpl(
      `https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&since=${since}&per_page=100`,
      { headers, signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const rows = await res.json();
    return rows.map((c) => ({
      sha: c.sha.slice(0, 7),
      url: c.html_url,
      author: c.commit?.author?.name ?? c.author?.login ?? "",
      subject: String(c.commit?.message ?? "").split("\n")[0],
    }));
  } catch (error) {
    console.error(`[reports] commits of ${repo} skipped: ${error.message}`);
    return null;
  }
}
