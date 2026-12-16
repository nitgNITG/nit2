// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";

const { axios } = vi.hoisted(() => ({ axios: { get: vi.fn(), post: vi.fn() } }));
vi.mock("axios", () => ({ default: axios }));

import TrafficPage from "@/app/[locale]/dashboard/traffic/page";
import { readFileSync } from "node:fs";

const traffic = {
    days: 28, current: { pageviews: 120, visits: 80 }, previous: { pageviews: 90, visits: 50 },
    trackingSince: "2026-09-01T00:00:00.000Z", comparable: true,
    daily: [{ date: "2026-12-13", pageviews: 5, visits: 3 }, { date: "2026-12-14", pageviews: 9, visits: 6 }],
    groups: [{ key: "search", current: 50, previous: 40 }, { key: "ai", current: 12, previous: 2 }, { key: "social", current: 10, previous: 6 }],
    sources: [{ key: "Google", group: "search", current: 50, previous: 40 }, { key: "ChatGPT", group: "ai", current: 12, previous: 2 }, { key: "Facebook", group: "social", current: 10, previous: 6 }],
    countries: [{ key: "EG", current: 40, previous: 30 }, { key: "SA", current: 25, previous: 10 }, { key: "??", current: 3, previous: 1 }],
    pages: [{ key: "/ar/blog/%D9%85%D9%82%D8%A7%D9%84", current: 30, previous: 20 }],
    landing: [{ key: "/ar", current: 25, previous: 20 }],
    changes: { totalDelta: 30, totalPct: 60, movers: [{ dimension: "source", key: "ChatGPT", current: 12, previous: 2, delta: 10 }] },
    leads: { current: { whatsapp_click: 7, contact_submit: 2 }, previous: { whatsapp_click: 4 }, bySource: { Google: 5, ChatGPT: 4 } },
    articlesPublished: [{ slug: "a", title: "مقال جديد", publishedAt: "2026-12-10T08:00:00Z" }], truncated: false,
};
const indexing = {
    configured: false, total: 3, indexed: 1, notIndexed: 1, unchecked: 1,
    rows: [
        { url: "https://www.nitg-eg.com/ar/a", path: "/ar/a", state: "indexed", coverage: "Submitted and indexed", advice: "Indexed.", lastCrawlTime: "2026-12-10T00:00:00Z", checkedAt: "2026-12-12T00:00:00Z", googleCanonical: null, userCanonical: null, error: null },
        { url: "https://www.nitg-eg.com/ar/b", path: "/ar/b", state: "not_indexed", coverage: "Crawled - currently not indexed", advice: "Google crawled it and chose not to index it: the page is thin or overlaps another one.", lastCrawlTime: null, checkedAt: "2026-12-12T00:00:00Z", googleCanonical: "https://www.nitg-eg.com/ar/other", userCanonical: "https://www.nitg-eg.com/ar/b", error: null },
        { url: "https://www.nitg-eg.com/ar/c", path: "/ar/c", state: "unchecked", coverage: null, advice: "Not checked yet.", lastCrawlTime: null, checkedAt: null, googleCanonical: null, userCanonical: null, error: null },
    ],
    indexNow: [{ id: "1", urls: 2, sample: [], status: 200, ok: true, error: null, createdAt: "2026-12-14T08:00:00Z" }],
};

beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockImplementation(async (url: string) => {
        if (url.startsWith("/api/dashboard/traffic")) return { data: traffic };
        if (url.startsWith("/api/dashboard/search-console")) return { data: { configured: false } };
        if (url.startsWith("/api/dashboard/indexing")) return { data: indexing };
        throw new Error(url);
    });
});
afterEach(() => cleanup());

describe("dashboard Traffic & Search page", () => {
    it("shows visits with their change, the AI group, countries, sources and the 'why' sentences", async () => {
        render(<TrafficPage />);
        expect(await screen.findByText("Why did it move?")).toBeTruthy();
        expect(screen.getByText(/Visits went up 60%: 80 in the last 28 days against 50/)).toBeTruthy();
        expect(screen.getByText(/\+10 visits from ChatGPT \(2 → 12\)/)).toBeTruthy();
        expect(screen.getAllByText("AI assistants").length).toBeGreaterThan(0);
        expect(screen.getAllByText("ChatGPT").length).toBeGreaterThan(0);
        expect(screen.getByText(/Saudi Arabia/)).toBeTruthy();
        expect(screen.getByText("🌐 Unknown")).toBeTruthy();
        expect(screen.getByText("WhatsApp clicks")).toBeTruthy();
        expect(screen.getByText("/ar/blog/مقال")).toBeTruthy(); // percent-encoded path shown decoded
    });

    it("still opens when a stored address was cut in the middle of an Arabic letter", async () => {
        const cut = "/ar/blog/%D9%85%D9%82%D8"; // "%D8" is half a letter: decodeURI throws on it
        axios.get.mockImplementation(async (url: string) => {
            if (url.startsWith("/api/dashboard/traffic")) return { data: { ...traffic, pages: [{ key: cut, current: 4, previous: 0 }], landing: [{ key: "/ar/blog/%D9%8", current: 2, previous: 0 }] } };
            if (url.startsWith("/api/dashboard/search-console")) return { data: { configured: false } };
            return { data: indexing };
        });
        render(<TrafficPage />);
        expect(await screen.findByText("/ar/blog/مق…")).toBeTruthy();
        expect(screen.getByText("/ar/blog/…")).toBeTruthy();
    });

    it("asks for the data for the chosen period", async () => {
        render(<TrafficPage />);
        await screen.findByText("Why did it move?");
        fireEvent.click(screen.getByRole("button", { name: "7 days" }));
        await waitFor(() => expect(axios.get).toHaveBeenCalledWith("/api/dashboard/traffic?days=7"));
        expect(axios.get).toHaveBeenCalledWith("/api/dashboard/search-console?days=7");
    });

    it("says Search Console is not connected and how to connect it", async () => {
        render(<TrafficPage />);
        const heading = await screen.findByText("Google Search (Search Console)");
        expect(heading).toBeTruthy();
        expect((await screen.findAllByText(/Search Console is not connected yet/)).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/GSC_SERVICE_ACCOUNT/).length).toBeGreaterThan(0);
    });

    it("lists the pages Google did not index, with the reason and what to do, and what it picked instead", async () => {
        render(<TrafficPage />);
        await screen.findByText("Indexing: is every page in Google?");
        const link = await screen.findByText("/ar/b");
        const row = link.closest("tr")!;
        expect(within(row).getByText("Crawled - currently not indexed")).toBeTruthy();
        expect(within(row).getByText(/thin or overlaps/)).toBeTruthy();
        expect(within(row).getByText(/Google picked:/)).toBeTruthy();
        expect(screen.queryByText("/ar/a")).toBeNull(); // default filter = not indexed
        fireEvent.click(screen.getByRole("button", { name: /^All \(3\)/ }));
        expect(await screen.findByText("/ar/a")).toBeTruthy();
        expect(screen.getByText("OK (200)")).toBeTruthy();
    });

    it("the 'Check next 20' button is off until Search Console is connected, and runs the check once it is", async () => {
        const { unmount } = render(<TrafficPage />);
        const off = await screen.findByRole("button", { name: "Check next 20 URLs" });
        expect((off as HTMLButtonElement).disabled).toBe(true);
        unmount();
        axios.get.mockImplementation(async (url: string) => (url.startsWith("/api/dashboard/indexing") ? { data: { ...indexing, configured: true } } : url.startsWith("/api/dashboard/traffic") ? { data: traffic } : { data: { configured: false } }));
        axios.post.mockResolvedValue({ data: { checked: 20, failed: 0, remaining: 100 } });
        render(<TrafficPage />);
        fireEvent.click(await screen.findByRole("button", { name: "Check next 20 URLs" }));
        await waitFor(() => expect(axios.post).toHaveBeenCalledWith("/api/dashboard/indexing", { limit: 20 }));
        expect(await screen.findByText(/Checked 20\. 100 URLs not in this batch/)).toBeTruthy();
    });

    it("is reachable from the sidebar", () => {
        expect(readFileSync("lib/dashboard/nav.ts", "utf8")).toContain("href: '/dashboard/traffic'");
    });
});
