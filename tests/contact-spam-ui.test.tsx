// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// Request 2026-12-06: the contact form sends a signed token, and the dashboard has
// a Spam tab — spam out of the leads, "Not spam", bulk delete, re-check old leads.

const { axios, toast } = vi.hoisted(() => ({
    axios: { post: vi.fn(), get: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("axios", () => ({ default: axios }));
vi.mock("react-hot-toast", () => ({ default: toast }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));

import ContactRows from "@/app/[locale]/dashboard/components/ContactRows";
import Contacts from "@/app/[locale]/dashboard/contacts/page";
import ContactForm from "@/app/[locale]/components/ContactForm";
import { useStore } from "@/lib/zustand";

const row = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
    id, name, email: `${id}@x.com`, phone: "+201001234567", subject: "s", message: "m",
    stage: "lead", score: 0, status: "new", createdAt: "2026-12-06T10:00:00Z", ...extra,
});
const bots = [
    row("b1", "qKnHvifVQyKkDrTaKoX", { spam: true, spamReasons: ["random_text", "no_token"] }),
    row("b2", "VbUoMwRxTqPlNcAe", { spam: true, spamReasons: ["too_fast"] }),
];
const leads = [row("l1", "Sara Ahmed", { spamReasons: ["invalid_phone"] }), row("l2", "Omar Ali")];

/** The API, as the list sees it: spam only with spam=1. */
const serve = (spam = bots, real = leads) => axios.get.mockImplementation(async (url: string) => {
    if (url.includes("summary")) return { data: { lead: 2, mql: 0, sql: 0, opportunity: 0, spam: spam.length, services: {}, countries: {}, pages: {} } };
    if (url.includes("skip=0")) return { data: { contacts: url.includes("spam=1") ? spam : real } };
    return { data: { contacts: [] } };
});

beforeEach(() => {
    for (const fn of Object.values(axios)) fn.mockReset();
    useStore.setState({ contacts: [], unReadContact: 0 } as never);
    window.history.pushState({}, "", "/en/dashboard/contacts");
    serve();
    axios.patch.mockResolvedValue({ data: {} });
    axios.delete.mockResolvedValue({ data: { count: 2 } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const names = () => screen.queryAllByText(/qKnHvifVQyKkDrTaKoX|VbUoMwRxTqPlNcAe|Sara Ahmed|Omar Ali/).map((e) => e.textContent);

describe("Spam tab", () => {
    it("lists spam only, with why it was flagged", async () => {
        render(<ContactRows spamOnly />);
        await screen.findAllByText("qKnHvifVQyKkDrTaKoX");
        expect(axios.get.mock.calls.some(([u]) => String(u).includes("spam=1"))).toBe(true);
        expect(screen.getAllByText(/Random text/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Sent too fast/).length).toBeGreaterThan(0);
        expect(names()).not.toContain("Sara Ahmed");
    });

    it("moves selected leads back with Not spam", async () => {
        const changed = vi.fn();
        render(<ContactRows spamOnly onChanged={changed} />);
        await screen.findAllByText("qKnHvifVQyKkDrTaKoX");
        fireEvent.click(screen.getAllByRole("checkbox", { name: "Select qKnHvifVQyKkDrTaKoX" })[0]);
        fireEvent.click(screen.getByRole("button", { name: /not spam/i }));
        await waitFor(() => expect(axios.patch).toHaveBeenCalledWith("/api/contact", { ids: ["b1"], spam: false }));
        await waitFor(() => expect(names()).not.toContain("qKnHvifVQyKkDrTaKoX"));
        expect(names()).toContain("VbUoMwRxTqPlNcAe");
        expect(changed).toHaveBeenCalled();
    });

    it("deletes every spam lead after a confirmation, and nothing without one", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        vi.spyOn(window, "alert").mockImplementation(() => {});
        render(<ContactRows spamOnly />);
        await screen.findAllByText("qKnHvifVQyKkDrTaKoX");
        fireEvent.click(screen.getByRole("button", { name: /delete all spam/i }));
        expect(axios.delete).not.toHaveBeenCalled();
        confirm.mockReturnValue(true);
        fireEvent.click(screen.getByRole("button", { name: /delete all spam/i }));
        await waitFor(() => expect(axios.delete).toHaveBeenCalledWith("/api/contact?spam=all"));
        await waitFor(() => expect(names()).toEqual([]));
    });

    it("keeps the rows and says so when the request fails", async () => {
        const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
        axios.patch.mockRejectedValue(new Error("500"));
        render(<ContactRows spamOnly />);
        await screen.findAllByText("qKnHvifVQyKkDrTaKoX");
        fireEvent.click(screen.getAllByRole("checkbox", { name: "Select all" })[0]);
        fireEvent.click(screen.getByRole("button", { name: /not spam/i }));
        await waitFor(() => expect(alert).toHaveBeenCalled());
        expect(names()).toContain("qKnHvifVQyKkDrTaKoX");
    });
});

describe("leads list", () => {
    it("marks selected leads as spam and bulk-deletes others", async () => {
        vi.spyOn(window, "confirm").mockReturnValue(true);
        render(<ContactRows />);
        await screen.findAllByText("Omar Ali");
        fireEvent.click(screen.getAllByRole("checkbox", { name: "Select Omar Ali" })[0]);
        fireEvent.click(screen.getByRole("button", { name: /mark as spam/i }));
        await waitFor(() => expect(axios.patch).toHaveBeenCalledWith("/api/contact", { ids: ["l2"], spam: true }));
        await waitFor(() => expect(names()).not.toContain("Omar Ali"));

        fireEvent.click(screen.getAllByRole("checkbox", { name: "Select Sara Ahmed" })[0]);
        fireEvent.click(screen.getByRole("button", { name: /delete selected/i }));
        await waitFor(() => expect(axios.delete).toHaveBeenCalledWith("/api/contact?ids=l1"));
        await waitFor(() => expect(names()).toEqual([]));
    });

    it("shows a single warning sign on a lead without calling it spam", async () => {
        render(<ContactRows />);
        await screen.findAllByText("Sara Ahmed");
        expect(screen.getAllByText(/Invalid phone/).length).toBeGreaterThan(0);
    });

    it("re-checks saved leads and reloads when some moved to Spam", async () => {
        const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
        axios.patch.mockResolvedValue({ data: { checked: 2, flagged: 1 } });
        render(<ContactRows />);
        await screen.findAllByText("Omar Ali");
        serve(bots, [leads[0]]);
        fireEvent.click(screen.getByRole("button", { name: /re-check for spam/i }));
        await waitFor(() => expect(axios.patch).toHaveBeenCalledWith("/api/contact", { action: "recheck" }));
        expect(alert).toHaveBeenCalledWith(expect.stringMatching(/1 moved to Spam/));
        await waitFor(() => expect(names()).not.toContain("Omar Ali"));
    });

    it("marks a lead as spam from its View window", async () => {
        render(<ContactRows />);
        await screen.findAllByText("Omar Ali");
        fireEvent.click(screen.getAllByRole("button", { name: /view/i })[1]);
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /mark as spam/i }));
        await waitFor(() => expect(axios.patch).toHaveBeenCalledWith("/api/contact", { ids: ["l2"], spam: true }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});

describe("contacts page", () => {
    it("has a Spam tab with its count that switches the list to spam", async () => {
        render(<Contacts />);
        const tab = await screen.findByRole("button", { name: "🚫 Spam (2)" });
        await screen.findAllByText("Omar Ali");
        fireEvent.click(tab);
        await screen.findAllByText("qKnHvifVQyKkDrTaKoX");
        expect(names()).not.toContain("Omar Ali");
        expect(tab.getAttribute("aria-pressed")).toBe("true");
    });
});

describe("contact form token", () => {
    it("sends the token it was given when it rendered", async () => {
        axios.get.mockResolvedValue({ data: { token: "signed.token.value" } });
        axios.post.mockResolvedValue({ data: { message: "OK" } });
        render(<ContactForm />);
        await waitFor(() => expect(axios.get).toHaveBeenCalledWith("/api/contact/token"));
        const byName = (n: string) => document.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
        for (const [n, v] of [["name", "Sara"], ["email", "sara@example.com"], ["phone", "1001234567"], ["subject", "Moodle"], ["message", "Hello there friend"]])
            fireEvent.input(byName(n), { target: { value: v } });
        await new Promise((r) => setTimeout(r, 0));
        fireEvent.click(screen.getByRole("button", { name: "btn" }));
        await waitFor(() => expect(axios.post).toHaveBeenCalled());
        expect(axios.post.mock.calls[0][1]).toMatchObject({ formToken: "signed.token.value" });
        await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2)); // a fresh token for the next message
    });

    it("still sends the form when the token can't be fetched", async () => {
        axios.get.mockRejectedValue(new Error("offline"));
        axios.post.mockResolvedValue({ data: { message: "OK" } });
        render(<ContactForm />);
        const byName = (n: string) => document.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
        for (const [n, v] of [["name", "Sara"], ["email", "sara@example.com"], ["phone", "1001234567"], ["subject", "Moodle"], ["message", "Hello there friend"]])
            fireEvent.input(byName(n), { target: { value: v } });
        fireEvent.click(screen.getByRole("button", { name: "btn" }));
        await waitFor(() => expect(axios.post).toHaveBeenCalled());
        expect(axios.post.mock.calls[0][1]).toMatchObject({ formToken: "" });
    });
});
