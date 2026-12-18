// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const { open, mongo } = vi.hoisted(() => ({ open: vi.fn(), mongo: { project: { findMany: vi.fn() } } }));
vi.mock("@/app/[locale]/components/promo/PromoLightbox", () => ({ usePromoLightbox: () => ({ open }) }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/prismaMysql", () => ({ default: {} }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: vi.fn() }));

import ProjectsGrid from "@/app/[locale]/our-projects/components/ProjectsGrid";
import { publicPlatformLinks, publicProjects } from "@/lib/publicReads";
import { categoryFirst, fromProject } from "@/lib/platformLinks";

const card = (id: string, types: string[]) => fromProject({ id, img: "/x.png", title: id, description: "وصف", types });
const types = [
    { value: "lms", labelAr: "تعليم", labelEn: "LMS" },
    { value: "games", labelAr: "ألعاب", labelEn: "Games" },
    { value: "deaf", labelAr: "صم", labelEn: "Deaf" },
];
const promo = { id: "b", title: "b", promo: {} } as never;
const show = () => render(<ProjectsGrid projects={[card("a", ["lms"]), card("b", ["games"])]} types={types} promos={[promo]} locale="en" />);
const cards = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

afterEach(cleanup);

describe("Our Projects cards", () => {
    it("offers only the types something carries, and filters by them", () => {
        show();
        expect(screen.queryByRole("button", { name: "Deaf" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Games" }));
        expect(cards()).toEqual(["b"]);
        fireEvent.click(screen.getByRole("button", { name: "All" }));
        expect(cards()).toEqual(["a", "b"]);
    });

    it("zooms the picture on hover, and plays the promo only where there is one", () => {
        const { container } = show();
        expect(container.querySelector("img")!.className).toContain("group-hover:scale-[1.3]");
        const buttons = screen.getAllByRole("button", { name: /:\s*b$/ });
        expect(buttons).toHaveLength(1);
        fireEvent.click(buttons[0]);
        expect(open).toHaveBeenCalled();
    });

    it("never lists a hidden project, on the page or in the public API", async () => {
        const rows = [
            { id: "1", img: "/x", title: "shown", description: "", types: [], links: [] },
            { id: "2", img: "/x", title: "hidden", description: "", types: [], links: [], visible: false },
        ];
        mongo.project.findMany.mockResolvedValue(rows);
        expect((await publicPlatformLinks()).map((p) => p.nameAr)).toEqual(["shown"]);
        expect((await publicProjects(null, false, null)).map((p) => (p as { title: string }).title)).toEqual(["shown"]);
    });

    it.each([["unity-simulations", "simulation"], ["games", "games"], ["meetings", "meetings"], ["3d", null]])(
        "puts a %s project in its own group", (type, category) => {
            expect(card("x", [type]).category).toBe(category);
        });

    it("keeps each group together in the PDF, the chosen one first", () => {
        const list = [["1", "games"], ["2", "lms"], ["3", "3d"], ["4", "meetings"], ["5", "games"]].map(([id, t]) => card(id, [t]));
        expect(categoryFirst(list, "meetings").map((p) => p.id).join("")).toBe("42153");
    });
});

describe("a link to one section", () => {
    afterEach(() => window.history.replaceState(null, "", "/"));

    it("opens the page on that section, and keeps the address in step with the filter", () => {
        window.history.replaceState(null, "", "/ar/our-projects?type=games");
        show();
        expect(cards()).toEqual(["b"]);
        fireEvent.click(screen.getByRole("button", { name: "LMS" }));
        expect(window.location.search).toBe("?type=lms");
        fireEvent.click(screen.getByRole("button", { name: "All" }));
        expect(window.location.search).toBe("");
    });

    it("shows everything for a type nothing carries", () => {
        window.history.replaceState(null, "", "/?type=deaf");
        show();
        expect(cards()).toEqual(["a", "b"]);
    });

    it("copies the section's link", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { clipboard: { writeText } });
        show();
        fireEvent.click(screen.getByRole("button", { name: "Games" }));
        fireEvent.click(screen.getByRole("button", { name: "Copy the link to this section" }));
        expect(await screen.findByText("Link copied ✓")).toBeTruthy();
        expect(writeText.mock.calls[0][0]).toContain("?type=games");
    });
});

