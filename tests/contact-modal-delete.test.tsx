// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextRequest } from "next/server";
import { makeModel } from "./helpers/memoryPrisma";

// Request 2026-12-01: in the dashboard, the lead's "View" window had no way to delete it —
// only the list did. An irrelevant call should be deletable right where it is read: a
// "Delete lead" button in the window, behind the same confirmation, admin-only API.

const { axios, mongo, authAdmin } = vi.hoisted(() => ({
    axios: { post: vi.fn(), get: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    mongo: {} as Record<string, ReturnType<typeof import("./helpers/memoryPrisma").makeModel>>,
    authAdmin: vi.fn(),
}));
vi.mock("axios", () => ({ default: axios }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("@/prisma/client", () => ({ default: mongo }));
vi.mock("@/lib/predict", () => ({ authAdmin }));

import ContactRows from "@/app/[locale]/dashboard/components/ContactRows";
import { DELETE } from "@/app/api/contact/route";
import { useStore } from "@/lib/zustand";

const lead = { id: "c1", name: "Spam Sam", email: "s@x.com", phone: "+201001234567", subject: "hi", message: "not relevant call",
               stage: "lead", score: 5, status: "new", createdAt: "2026-11-30T10:00:00Z" };

beforeEach(() => {
    for (const fn of Object.values(axios)) fn.mockReset();
    useStore.setState({ contacts: [], unReadContact: 0 } as never);
    window.history.pushState({}, "", "/en/dashboard/contacts");
    axios.get.mockImplementation(async (url: string) => (url.includes("summary") ? { data: null } : { data: { contacts: url.includes("skip=0") ? [lead] : [] } }));
    axios.delete.mockResolvedValue({ data: { message: "Deleted" } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const openView = async () => {
    render(<ContactRows />);
    await screen.findAllByText("Spam Sam");
    fireEvent.click(screen.getAllByRole("button", { name: /view/i })[0]);
    return screen.getByRole("dialog");
};

describe("lead View window — delete", () => {
    it("has a Delete button that, once confirmed, deletes the lead and closes the window", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(true);
        const dialog = await openView();
        fireEvent.click(within(dialog).getByRole("button", { name: /delete lead/i }));
        await waitFor(() => expect(axios.delete).toHaveBeenCalledWith("/api/contact?id=c1"));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(screen.queryAllByText("Spam Sam")).toHaveLength(0);
    });

    it("does nothing when the confirmation is cancelled", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(false);
        const dialog = await openView();
        fireEvent.click(within(dialog).getByRole("button", { name: /delete lead/i }));
        expect(axios.delete).not.toHaveBeenCalled();
        expect(screen.getByRole("dialog")).toBeTruthy();
    });
});

describe("DELETE /api/contact", () => {
    const del = (id: string) => DELETE(new NextRequest(`http://localhost/api/contact?id=${id}`, { method: "DELETE" }));
    beforeEach(async () => {
        mongo.contact = makeModel();
        await mongo.contact.create({ data: { id: "c1", name: "x", email: "x@x.com", subject: "s", message: "m" } });
    });

    it("refuses anyone who isn't an admin and keeps the lead", async () => {
        authAdmin.mockResolvedValue(false);
        expect((await del("c1")).status).toBe(401);
        expect(await mongo.contact.findMany({})).toHaveLength(1);
    });

    it("deletes the lead for an admin", async () => {
        authAdmin.mockResolvedValue(true);
        expect((await del("c1")).status).toBe(200);
        expect(await mongo.contact.findMany({})).toHaveLength(0);
    });
});
