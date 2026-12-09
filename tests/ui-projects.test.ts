import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";

const { authAdmin } = vi.hoisted(() => ({ authAdmin: vi.fn() }));
vi.mock("@/lib/predict", () => ({ authAdmin }));

import { batches, cleanPath, entryPage, folderLinks, isSlug, prepareFiles, toSlug } from "@/lib/uiProjects/shared";
import { GET as list, POST as begin } from "@/app/api/ui-projects/route";
import { POST as uploadBatch } from "@/app/api/ui-projects/upload/route";
import { POST as commit } from "@/app/api/ui-projects/commit/route";
import { DELETE as remove } from "@/app/api/ui-projects/[slug]/route";
import { GET as serve } from "@/app/[locale]/our-projects/[slug]/ui/[[...path]]/route";

let dir: string;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "nit-ui-"));
    process.env.UI_PROJECTS_DIR = dir;
    authAdmin.mockReset().mockResolvedValue(true);
});
afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.UI_PROJECTS_DIR;
});

const json = (url: string, body: unknown, method = "POST") =>
    new NextRequest(`http://localhost${url}`, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

async function send(token: string, files: Record<string, string>) {
    const fd = new FormData();
    fd.append("token", token);
    for (const [p, body] of Object.entries(files)) {
        fd.append("path", p);
        fd.append("file", new Blob([body]), "f");
    }
    return uploadBatch(new NextRequest("http://localhost/api/ui-projects/upload", { method: "POST", body: fd }));
}

/** Begin → one batch → commit, as the dashboard does. */
async function publish(slug: string, files: Record<string, string>) {
    const { token } = await (await begin(json("/api/ui-projects", { slug }))).json();
    expect((await send(token, files)).status).toBe(200);
    return commit(json("/api/ui-projects/commit", { token }));
}

const open = (slug: string, parts: string[], headers: Record<string, string> = {}) =>
    serve(new NextRequest(`https://www.nitg-eg.com/ar/our-projects/${slug}/ui/${parts.join("/")}`, { headers }), {
        params: { locale: "ar", slug, path: parts.length ? parts : undefined },
    });

describe("Virtual UI/UX: file names", () => {
    it("keeps mockup files and drops traversal, hidden files, OS junk and unknown types", () => {
        expect(cleanPath("guest\\assets\\guest.css")).toBe("guest/assets/guest.css");
        expect(cleanPath("../etc/passwd.html")).toBeNull();
        expect(cleanPath("guest/../../x.html")).toBeNull();
        expect(cleanPath("__MACOSX/guest/index.html")).toBeNull();
        expect(cleanPath("guest/.DS_Store")).toBeNull();
        expect(cleanPath(".env")).toBeNull();
        expect(cleanPath("server.php")).toBeNull();
        expect(cleanPath("guest/Thumbs.db")).toBeNull();
    });

    it("drops the single top folder of a zipped or picked folder, so ../assets links keep working", () => {
        const { files, skipped } = prepareFiles([
            { path: "Mockup/guest/index.html", data: 1 },
            { path: "Mockup/assets/brand/logo.png", data: 2 },
            { path: "Mockup/.DS_Store", data: 3 },
        ]);
        expect(files.map((f) => f.path)).toEqual(["guest/index.html", "assets/brand/logo.png"]);
        expect(skipped).toBe(1);
        // Already at the root: nothing to drop.
        expect(prepareFiles([{ path: "guest/index.html", data: 1 }, { path: "index.html", data: 2 }]).files.map((f) => f.path))
            .toEqual(["guest/index.html", "index.html"]);
    });

    it("validates the project name in the link", () => {
        expect(isSlug("benu")).toBe(true);
        expect(isSlug("benu-admin-2")).toBe(true);
        expect(isSlug("Benu")).toBe(false);
        expect(isSlug("-benu")).toBe(false);
        expect(isSlug("upload")).toBe(false); // an API word
        expect(toSlug("BENU Mockup 2")).toBe("benu-mockup-2");
    });

    it("opens a folder's index.html when the project has none at its root", () => {
        expect(entryPage(["student/index.html", "guest/index.html", "guest/cart.html"])).toBe("guest/index.html");
        expect(entryPage(["index.html", "guest/index.html"])).toBe("index.html");
        expect(entryPage(["a/b/page.html"])).toBe("a/b/page.html");
    });

    it("gives every folder its own link, so a new folder (admin, trainer) gets one as soon as it is uploaded", () => {
        expect(folderLinks(["student/cart.html", "guest/courses.html", "student/index.html", "guest/index.html", "admin/users.html"]))
            .toEqual([
                { folder: "admin", page: "admin/users.html", pages: 1 },
                { folder: "guest", page: "guest/index.html", pages: 2 },
                { folder: "student", page: "student/index.html", pages: 2 },
            ]);
        expect(folderLinks(["about.html", "index.html", "guest/index.html"]).map((l) => l.page)).toEqual(["index.html", "guest/index.html"]);
    });

    it("splits uploads into small requests, a big file going alone", () => {
        const f = (size: number) => ({ data: { size } });
        expect(batches([f(3), f(3), f(3)], 6, 40).map((b) => b.length)).toEqual([2, 1]);
        expect(batches([f(1), f(10), f(1)], 6, 40).map((b) => b.length)).toEqual([1, 1, 1]);
        expect(batches([f(1), f(1), f(1)], 100, 2).map((b) => b.length)).toEqual([2, 1]);
    });
});

describe("Virtual UI/UX: dashboard API", () => {
    it("refuses everyone but an admin", async () => {
        authAdmin.mockResolvedValue(false);
        expect((await list(new NextRequest("http://localhost/api/ui-projects"))).status).toBe(401);
        expect((await begin(json("/api/ui-projects", { slug: "benu" }))).status).toBe(401);
        expect((await send("benu.0123456789abcdef01234567", { "index.html": "x" })).status).toBe(401);
        expect((await commit(json("/api/ui-projects/commit", { token: "x" }))).status).toBe(401);
        expect((await remove(new NextRequest("http://localhost/api/ui-projects/benu", { method: "DELETE" }), { params: { slug: "benu" } })).status).toBe(401);
    });

    it("rejects a bad project name and an unknown upload", async () => {
        expect((await begin(json("/api/ui-projects", { slug: "../x" }))).status).toBe(400);
        expect((await send("nope", { "index.html": "x" })).status).toBe(404);
        expect((await commit(json("/api/ui-projects/commit", { token: "benu.0123456789abcdef01234567" }))).status).toBe(404);
    });

    it("publishes a project, lists it, and never writes outside it", async () => {
        const res = await publish("benu", {
            "guest/index.html": "<h1>guest</h1>",
            "guest/assets/guest.css": "body{}",
            "assets/brand/logo.svg": "<svg/>",
            "../../escape.html": "no",
            "evil.php": "no",
        });
        expect(res.status).toBe(200);
        expect((await res.json()).project).toMatchObject({ slug: "benu", files: 3, pages: ["guest/index.html"] });
        expect(fs.existsSync(path.join(dir, "escape.html"))).toBe(false);
        expect(fs.existsSync(path.join(dir, "benu", "evil.php"))).toBe(false);

        const { projects } = await (await list(new NextRequest("http://localhost/api/ui-projects"))).json();
        expect(projects.map((p: { slug: string }) => p.slug)).toEqual(["benu"]);
    });

    it("refuses an upload with no page", async () => {
        const res = await publish("benu", { "a.css": "x" });
        expect(res.status).toBe(400);
        expect(fs.existsSync(path.join(dir, "benu"))).toBe(false);
    });

    it("a new version replaces the old files under the same link", async () => {
        await publish("benu", { "guest/index.html": "v1", "guest/old.html": "old" });
        await publish("benu", { "guest/index.html": "v2", "admin/index.html": "admin" });
        expect(fs.existsSync(path.join(dir, "benu", "guest", "old.html"))).toBe(false);
        expect(await (await open("benu", ["guest", "index.html"])).text()).toBe("v2");
        expect((await open("benu", ["admin", "index.html"])).status).toBe(200);
    });

    it("deletes a project and its link stops working", async () => {
        await publish("benu", { "index.html": "x" });
        const res = await remove(new NextRequest("http://localhost/api/ui-projects/benu", { method: "DELETE" }), { params: { slug: "benu" } });
        expect(res.status).toBe(200);
        expect((await open("benu", ["index.html"])).status).toBe(404);
        expect((await remove(new NextRequest("http://localhost/api/ui-projects/benu", { method: "DELETE" }), { params: { slug: "benu" } })).status).toBe(404);
    });
});

describe("Virtual UI/UX: the share link", () => {
    beforeEach(async () => {
        await publish("benu", {
            "guest/index.html": "<h1>guest</h1>",
            "guest/assets/guest.css": "body{}",
            "assets/brand/bird.webm": "0123456789",
        });
    });

    it("serves pages and their files with the right type, unindexed", async () => {
        const page = await open("benu", ["guest", "index.html"]);
        expect(page.status).toBe(200);
        expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
        expect(page.headers.get("x-robots-tag")).toContain("noindex");
        expect(await page.text()).toBe("<h1>guest</h1>");
        expect((await open("benu", ["guest", "assets", "guest.css"])).headers.get("content-type")).toBe("text/css; charset=utf-8");
    });

    it("sends the bare project link and a folder link to an index.html", async () => {
        const bare = await open("benu", []);
        expect(bare.status).toBe(307);
        expect(bare.headers.get("location")).toBe("https://www.nitg-eg.com/ar/our-projects/benu/ui/guest/index.html");
        const folder = await open("benu", ["guest"]);
        expect(folder.headers.get("location")).toBe("https://www.nitg-eg.com/ar/our-projects/benu/ui/guest/index.html");
    });

    it("refuses traversal, unknown projects and missing files", async () => {
        fs.writeFileSync(path.join(dir, "secret.html"), "secret");
        expect((await open("benu", ["..", "secret.html"])).status).toBe(404);
        expect((await open("..", ["secret.html"])).status).toBe(404);
        expect((await open("other", ["index.html"])).status).toBe(404);
        expect((await open("benu", ["guest", "nope.html"])).status).toBe(404);
        expect((await open("benu", [".staging"])).status).toBe(404);
    });

    it("answers byte ranges for video and 304 for an unchanged file", async () => {
        const part = await open("benu", ["assets", "brand", "bird.webm"], { range: "bytes=2-5" });
        expect(part.status).toBe(206);
        expect(part.headers.get("content-range")).toBe("bytes 2-5/10");
        expect(await part.text()).toBe("2345");

        const first = await open("benu", ["guest", "index.html"]);
        const again = await open("benu", ["guest", "index.html"], { "if-none-match": first.headers.get("etag")! });
        expect(again.status).toBe(304);
    });
});
