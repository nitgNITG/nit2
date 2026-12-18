// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

const { axios, mongo, user, redirect } = vi.hoisted(() => ({
    axios: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn(), isAxiosError: () => true },
    mongo: { project: { findMany: vi.fn() } },
    user: vi.fn(),
    redirect: vi.fn((to: string) => { throw new Error(`redirect ${to}`); }),
}));
vi.mock("axios", () => ({ default: axios }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: user }));
vi.mock("next/navigation", () => ({ redirect }));

import Dashboard from "@/app/[locale]/dashboard/platform-links/page";
import Document from "@/app/[locale]/our-projects/document/page";

const row = (id: string, extra: object = {}) => ({
    id, nameAr: `منصة ${id}`, nameEn: null, descriptionAr: "وصف", descriptionEn: null,
    img: "/x.png", webUrl: null, androidUrl: null, iosUrl: null, order: 0, visible: true, ...extra,
});
const record = (id: string, extra: Record<string, unknown> = {}) => ({
    id, title: `منصة ${id}`, description: "وصف", img: "/x.png", types: [], links: [], order: 0, ...extra,
});
const show = () => render(<Dashboard params={{ locale: "en" }} />);
const names = () => screen.getAllByRole("listitem").map((li) => li.querySelector("p")?.textContent);

beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: { platforms: [row("a"), row("b", { visible: false })] } });
});
afterEach(cleanup);

describe("dashboard: Our Projects", () => {
    it("shows loading, then the platforms with their state and both PDF exports", async () => {
        show();
        expect(screen.getByText("Loading…")).toBeTruthy();
        await screen.findByText("منصة a");
        expect(screen.getByText("Hidden")).toBeTruthy();
        expect(screen.getByRole("link", { name: /PDF عربي/ }).getAttribute("href")).toBe("/ar/our-projects/document");
        expect(screen.getByRole("link", { name: /PDF English/ }).getAttribute("href")).toBe("/en/our-projects/document");
    });

    it("puts the chosen category in both PDF links", async () => {
        show();
        await screen.findByText("منصة a");
        fireEvent.change(screen.getByRole("combobox"), { target: { value: "ecommerce" } });
        for (const [lang, label] of [["ar", /PDF عربي/], ["en", /PDF English/]] as const) {
            expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(`/${lang}/our-projects/document?first=ecommerce`);
        }
    });

    it("shows the empty state, and a retry when loading fails", async () => {
        axios.get.mockRejectedValueOnce({ response: { data: { message: "Server error" } } })
            .mockResolvedValueOnce({ data: { platforms: [] } });
        show();
        fireEvent.click(await screen.findByText("Try again"));
        expect(await screen.findByText("No projects yet")).toBeTruthy();
    });

    it("moving a platform saves the whole new order", async () => {
        axios.put.mockResolvedValue({ data: {} });
        show();
        fireEvent.click(await screen.findByLabelText("Move منصة b up"));
        expect(axios.put).toHaveBeenCalledWith("/api/platform-links/reorder", { ids: ["b", "a"] });
        expect(names()).toEqual(["منصة b", "منصة a"]);
    });

    it("goes back to the saved order when the move fails", async () => {
        axios.put.mockRejectedValue({ response: { data: { message: "no" } } });
        show();
        fireEvent.click(await screen.findByLabelText("Move منصة b up"));
        await waitFor(() => expect(names()).toEqual(["منصة a", "منصة b"]));
    });

    it("deletes only after confirmation", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
        axios.delete.mockResolvedValue({ data: { message: "ok" } });
        show();
        const button = await screen.findByLabelText("Delete منصة a");
        fireEvent.click(button);
        expect(axios.delete).not.toHaveBeenCalled();
        fireEvent.click(button);
        await waitFor(() => expect(axios.delete).toHaveBeenCalledWith("/api/platform-links/a"));
        confirm.mockRestore();
    });

    it("saves the ticked types, keeping them even if the list of types never loads", async () => {
        const project = row("a", { types: ["lms"] });
        axios.get.mockImplementation(async (url: string) => {
            if (url === "/api/project-type") throw new Error("offline");
            return { data: { platforms: [project] } };
        });
        axios.put.mockResolvedValue({ data: { message: "ok" } });
        show();
        fireEvent.click(await screen.findByLabelText("Edit منصة a"));
        fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form")!);
        await waitFor(() => expect(axios.put).toHaveBeenCalled());
        expect((axios.put.mock.calls[0][1] as FormData).get("types")).toBe('["lms"]');
    });

    it("keeps the form open when saving fails", async () => {
        axios.put.mockRejectedValue({ response: { data: { message: "bad link" } } });
        show();
        fireEvent.click(await screen.findByLabelText("Edit منصة a"));
        fireEvent.submit(screen.getByRole("button", { name: "Save" }).closest("form")!);
        await waitFor(() => expect(axios.put).toHaveBeenCalled());
        expect(await screen.findByRole("button", { name: "Save" })).toBeTruthy();
    });
});

describe("the platforms PDF document", () => {
    const html = async (locale: string) => renderToStaticMarkup(await Document({ params: { locale } }));

    it("is refused to visitors and clients", async () => {
        for (const who of [null, { role: "client" }]) {
            user.mockResolvedValueOnce(who);
            await expect(Document({ params: { locale: "ar" } })).rejects.toThrow("redirect /ar/dashboard");
        }
        expect(mongo.project.findMany).not.toHaveBeenCalled();
    });

    it("has clickable buttons only for the links a platform has, three per page", async () => {
        user.mockResolvedValue({ role: "admin" });
        mongo.project.findMany.mockResolvedValue([
            record("a", { titleEn: "Alpha", links: ["https://a.example.com/", "https://apps.apple.com/app/1"].map((link) => ({ headerEn: "", headerAr: "", link })) }),
            record("b"), record("c"), record("d"),
        ]);
        const out = await html("en");
        expect(mongo.project.findMany.mock.calls[0][0].where).toBeUndefined(); // hidden ones can be picked
        expect(out).toContain('href="https://apps.apple.com/app/1"');
        expect(out).toContain('<a class="site" href="https://nitg-eg.com/"'); // the cover's address
        expect(out).toContain('aria-label="Alpha – Website"');
        expect(out).not.toContain("Google Play");
        expect(out.match(/class="nit-sheet"/g)).toHaveLength(2); // cover has its own class
        expect(out).toContain('dir="ltr"');
    });

    it("groups by the chosen category under one heading each, in the saved order", async () => {
        user.mockResolvedValue({ role: "admin" });
        mongo.project.findMany.mockResolvedValue([
            record("a", { types: ["ecommerce"] }), record("b", { types: ["lms"] }), record("c", { types: ["ecommerce"] }), record("d", { types: ["lms"] }),
        ]);
        const read = async (first?: string) => {
            const out = renderToStaticMarkup(await Document({ params: { locale: "en" }, searchParams: { first } }));
            return Array.from(out.match(/<h[23][^>]*>(?:<a[^>]*>)?[^<]*(?:<\/a>)?<\/h[23]>/g) ?? [], (h) => h.replace(/<[^>]+>/g, ""));
        };
        expect(await read("education")).toEqual(["E-Learning", "منصة b", "منصة d", "E-Commerce", "منصة a", "منصة c"]);
        expect(await read("ecommerce")).toEqual(["E-Commerce", "منصة a", "منصة c", "E-Learning", "منصة b", "منصة d"]);
        expect(await read("bogus")).toEqual(["منصة a", "منصة b", "منصة c", "منصة d"]);
    });

    it("shows the badge, the flag with the country, the partner and the development note", async () => {
        user.mockResolvedValue({ role: "admin" });
        mongo.project.findMany.mockResolvedValue([
            record("a", { types: ["ecommerce"], country: "ca" }),
            record("b", { types: ["lms"], country: "eg", partnerAr: "وزارة العمل", status: "development" }),
        ]);
        const out = await html("ar");
        for (const text of ["تجارة إلكترونية", "تعليم إلكتروني", 'src="/flags/ca.svg"', "كندا", "مصر", "وزارة العمل"]) expect(out).toContain(text);
        expect(out.match(/تحت التنفيذ/g)).toHaveLength(1);
    });
});

describe("choosing what goes into the PDF", () => {
    const open = async () => {
        user.mockResolvedValue({ role: "admin" });
        mongo.project.findMany.mockResolvedValue([record("a"), record("b", { visible: false })]);
        return render(await Document({ params: { locale: "en" } }));
    };
    const cards = (c: HTMLElement) => Array.from(c.querySelectorAll(".nit-card h2"), (h) => h.textContent);
    beforeEach(() => window.localStorage.clear());

    it("starts as the website, and a switch takes a platform out or puts a hidden one in", async () => {
        const { container } = await open();
        expect(cards(container)).toEqual(["منصة a"]);
        fireEvent.click(screen.getByRole("switch", { name: "منصة b" }));
        fireEvent.click(screen.getByRole("switch", { name: "منصة a" }));
        expect(cards(container)).toEqual(["منصة b"]);
        expect(axios.put).not.toHaveBeenCalled(); // the website is not touched
    });

    it("remembers the picks in this browser, until reset to the website's", async () => {
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Hide all" }));
        cleanup();
        const { container } = await open();
        await waitFor(() => expect(cards(container)).toEqual([]));
        fireEvent.click(screen.getByRole("button", { name: "Same as website" }));
        expect(cards(container)).toEqual(["منصة a"]);
    });

    it("survives damaged storage", async () => {
        window.localStorage.setItem("nit-platforms-pdf", "{oops");
        const { container } = await open();
        expect(cards(container)).toEqual(["منصة a"]);
    });
});

describe("ordering the PDF by hand", () => {
    const open = async (first?: string) => {
        user.mockResolvedValue({ role: "admin" });
        mongo.project.findMany.mockResolvedValue([record("a", { types: ["lms"] }), record("b", { types: ["games"] }), record("c", { types: ["lms"] })]);
        return render(await Document({ params: { locale: "en" }, searchParams: { first } }));
    };
    const cards = (c: HTMLElement) => Array.from(c.querySelectorAll(".nit-card h2"), (h) => h.textContent);
    const groups = (c: HTMLElement) => Array.from(c.querySelectorAll(".nit-group a"), (a) => [a.textContent, a.getAttribute("href")]);
    beforeEach(() => window.localStorage.clear());

    it("moves a project with the arrows and remembers it, until reset", async () => {
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Move up: منصة c" }));
        cleanup();
        const { container } = await open();
        await waitFor(() => expect(cards(container)).toEqual(["منصة a", "منصة c", "منصة b"]));
        fireEvent.click(screen.getByRole("button", { name: "Same as website" }));
        expect(cards(container)).toEqual(["منصة a", "منصة b", "منصة c"]);
    });

    it("starts with a chosen section, each heading linking to it on the site", async () => {
        const { container } = await open();
        expect(groups(container)).toEqual([]);
        fireEvent.change(screen.getByRole("combobox"), { target: { value: "games" } });
        expect(cards(container)).toEqual(["منصة b", "منصة a", "منصة c"]);
        expect(groups(container)).toEqual([
            ["Games", "https://www.nitg-eg.com/en/our-projects?type=games"],
            ["E-Learning", "https://www.nitg-eg.com/en/our-projects?type=lms"],
        ]);
    });
});

