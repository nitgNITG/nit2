import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { cleanPath, isPage, isSlug, MAX_FILE_BYTES, type UiProject } from "./shared";

// Virtual UI/UX projects live on disk, one folder per slug:
//   <UPLOAD_DIR>/ui-projects/<slug>/...        (UI_PROJECTS_DIR overrides the whole path)
// An upload is written to <root>/.staging/<token>/ first and swapped in on commit,
// so the client keeps seeing the old version until the new one is complete, and a
// re-upload replaces the project's files instead of mixing old and new ones.

export const uiRoot = () =>
    path.resolve(
        process.env.UI_PROJECTS_DIR ||
            path.join(process.env.UPLOAD_DIR || path.join(process.cwd(), "public", "uploads"), "ui-projects"),
    );

const STAGING = ".staging";
const TOKEN_RE = /^([a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?)\.([a-f0-9]{24})$/;
const DAY = 24 * 60 * 60 * 1000;

export class UiProjectError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
    }
}

/** The absolute path of `rel` inside `base`, or null if it would leave `base`. */
export function inside(base: string, rel: string): string | null {
    const full = path.resolve(base, rel);
    return full === base || full.startsWith(base + path.sep) ? full : null;
}

async function exists(p: string) {
    try {
        await fs.access(p);
        return true;
    } catch {
        return false;
    }
}

async function walk(dir: string, prefix = ""): Promise<{ rel: string; size: number; mtime: number }[]> {
    const out: { rel: string; size: number; mtime: number }[] = [];
    for (const d of await fs.readdir(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${d.name}` : d.name;
        if (d.isDirectory()) out.push(...(await walk(path.join(dir, d.name), rel)));
        else if (d.isFile()) {
            const st = await fs.stat(path.join(dir, d.name));
            out.push({ rel, size: st.size, mtime: st.mtimeMs });
        }
    }
    return out;
}

export async function describe(slug: string): Promise<UiProject> {
    const dir = path.join(uiRoot(), slug);
    const files = await walk(dir);
    const st = await fs.stat(dir);
    return {
        slug,
        updatedAt: new Date(st.mtimeMs).toISOString(),
        files: files.length,
        bytes: files.reduce((n, f) => n + f.size, 0),
        pages: files.map((f) => f.rel).filter(isPage).sort(),
    };
}

/** Every project, newest first. */
export async function listProjects(): Promise<UiProject[]> {
    const root = uiRoot();
    if (!(await exists(root))) return [];
    const slugs = (await fs.readdir(root, { withFileTypes: true }))
        .filter((d) => d.isDirectory() && isSlug(d.name))
        .map((d) => d.name);
    const all = await Promise.all(slugs.map(describe));
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Starts an upload for `slug` and returns the token the file batches and the commit carry. */
export async function beginUpload(slug: string): Promise<string> {
    if (!isSlug(slug)) throw new UiProjectError("Use lower-case letters, numbers and dashes for the project name.");
    const staging = path.join(uiRoot(), STAGING);
    await fs.mkdir(staging, { recursive: true });
    // Drop uploads that were started and never finished (closed tab, lost connection).
    for (const d of await fs.readdir(staging, { withFileTypes: true })) {
        const p = path.join(staging, d.name);
        const st = await fs.stat(p).catch(() => null);
        if (st && Date.now() - st.mtimeMs > DAY) await fs.rm(p, { recursive: true, force: true });
    }
    const token = `${slug}.${crypto.randomBytes(12).toString("hex")}`;
    await fs.mkdir(path.join(staging, token));
    return token;
}

function stagingDir(token: unknown): { slug: string; dir: string } {
    const m = typeof token === "string" ? TOKEN_RE.exec(token) : null;
    if (!m) throw new UiProjectError("This upload has expired. Start it again.", 404);
    return { slug: m[1], dir: path.join(uiRoot(), STAGING, token as string) };
}

/** Writes one batch of files into the upload. Returns how many were stored. */
export async function writeFiles(token: unknown, files: { path: string; data: Uint8Array }[]): Promise<number> {
    const { dir } = stagingDir(token);
    if (!(await exists(dir))) throw new UiProjectError("This upload has expired. Start it again.", 404);
    let stored = 0;
    for (const f of files) {
        const rel = cleanPath(f.path);
        if (!rel) continue;
        if (f.data.byteLength > MAX_FILE_BYTES) throw new UiProjectError(`${rel} is larger than 50 MB.`);
        const target = inside(dir, rel);
        if (!target) continue;
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, f.data);
        stored++;
    }
    return stored;
}

/** Puts the finished upload live, replacing the project's previous files. */
export async function commitUpload(token: unknown): Promise<UiProject> {
    const { slug, dir } = stagingDir(token);
    if (!(await exists(dir))) throw new UiProjectError("This upload has expired. Start it again.", 404);
    const files = await walk(dir);
    if (!files.some((f) => isPage(f.rel))) {
        await fs.rm(dir, { recursive: true, force: true });
        throw new UiProjectError("The upload has no .html page.");
    }
    const live = path.join(uiRoot(), slug);
    const old = path.join(uiRoot(), STAGING, `${slug}.old-${Date.now()}`);
    if (await exists(live)) await fs.rename(live, old);
    await fs.rename(dir, live);
    await fs.rm(old, { recursive: true, force: true });
    // The folder's mtime is the project's "updated" date.
    const now = new Date();
    await fs.utimes(live, now, now);
    return describe(slug);
}

export async function deleteProject(slug: string): Promise<boolean> {
    if (!isSlug(slug)) return false;
    const live = path.join(uiRoot(), slug);
    if (!(await exists(live))) return false;
    await fs.rm(live, { recursive: true, force: true });
    return true;
}

/**
 * The file a share link points at. A folder (or the project itself) resolves to its
 * index.html. Returns the file's absolute path and its path inside the project, or
 * null when there is nothing to show.
 */
export async function resolveFile(slug: string, parts: string[]): Promise<{ file: string; rel: string; isDir: boolean } | null> {
    if (!isSlug(slug)) return null;
    const base = path.join(uiRoot(), slug);
    const raw = parts.join("/");
    if (parts.some((p) => !p || p === "." || p === ".." || p.includes("\\") || p.includes("\0"))) return null;
    const target = inside(base, raw);
    if (!target) return null;
    const st = await fs.stat(target).catch(() => null);
    if (!st) return null;
    if (st.isDirectory()) {
        const index = path.join(target, "index.html");
        return (await exists(index)) ? { file: index, rel: raw ? `${raw}/index.html` : "index.html", isDir: true } : null;
    }
    if (!st.isFile() || !cleanPath(raw)) return null;
    return { file: target, rel: raw, isDir: false };
}
