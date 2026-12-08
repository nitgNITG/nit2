import { beforeEach, describe, expect, it, vi } from "vitest";

// ClickUp P2. Article pages are now cached (ISR, hourly). getArticle used to turn a DB
// error into "not found", so a momentary Atlas hiccup during a revalidation would cache
// a 404 for a live article for an hour. A DB error must throw (Next keeps serving the
// last good page); only a real miss — or a malformed id — is "not found".

const { findFirst, findUnique } = vi.hoisted(() => ({ findFirst: vi.fn(), findUnique: vi.fn() }));
vi.mock("@/prisma/client", () => ({ default: { article: { findFirst, findUnique } } }));

import { getArticle } from "@/app/[locale]/blog/[articleId]/getArticle";

const PAST = new Date("2026-01-01T00:00:00Z");
beforeEach(() => { findFirst.mockReset(); findUnique.mockReset(); });

describe("getArticle", () => {
    it("throws on a database error instead of reporting the article missing", async () => {
        findFirst.mockRejectedValue(new Error("Server selection timeout"));
        await expect(getArticle("db-down-slug")).rejects.toThrow(/Server selection timeout/);
    });

    it("returns null for a slug that doesn't exist and isn't an id (no id query)", async () => {
        findFirst.mockResolvedValue(null);
        expect(await getArticle("no-such-article")).toBeNull();
        expect(findUnique).not.toHaveBeenCalled();
    });

    it("still finds an article by its MongoDB id", async () => {
        findFirst.mockResolvedValue(null);
        findUnique.mockResolvedValue({ id: "6a0d17a86c1734c8e49722eb", slug: "x", publishedAt: PAST });
        expect(await getArticle("6a0d17a86c1734c8e49722eb")).toMatchObject({ slug: "x" });
    });
});
