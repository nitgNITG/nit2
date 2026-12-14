// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import WidgetSitesPage from "@/app/[locale]/dashboard/widgets/page";

type Row = {
    id: string; name: string; domains: string[]; startsAt: string; endsAt: string | null; active: boolean
    options: Record<string, string> | null; tenantSlug: string | null; notes: string | null; lastSeenAt: string | null
};
const row = (over: Partial<Row>): Row => ({
    id: "1", name: "Site", domains: ["a.com"], startsAt: "2020-01-01T00:00:00.000Z", endsAt: null, active: true,
    options: null, tenantSlug: null, notes: null, lastSeenAt: null, ...over,
});

let rows: Row[];
const fetchMock = vi.fn();
const sent = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");
const json = (data: unknown, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });

beforeEach(() => {
    rows = [];
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (!init?.method || init.method === "GET") return json({ items: rows });
        return json({ item: {} }, init.method === "POST" ? 201 : 200);
    });
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const rowOf = (name: string) => screen.getByText(name).closest("tr")!;

describe("widget sites dashboard", () => {
    it("works out each status from the dates and the switch", async () => {
        const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
        const past = new Date(Date.now() - 10 * 86_400_000).toISOString();
        rows = [
            row({ id: "1", name: "Running" }),
            row({ id: "2", name: "Finished", endsAt: past, startsAt: "2020-01-01T00:00:00.000Z" }),
            row({ id: "3", name: "Coming", startsAt: future }),
            row({ id: "4", name: "Stopped", active: false }),
            // switched off AND past its end: still "Disabled"
            row({ id: "5", name: "StoppedOld", active: false, endsAt: past }),
        ];
        render(<WidgetSitesPage />);
        await screen.findByText("Running");
        expect(within(rowOf("Running")).getByText("Live")).toBeTruthy();
        expect(within(rowOf("Finished")).getByText("Expired")).toBeTruthy();
        expect(within(rowOf("Coming")).getByText("Scheduled")).toBeTruthy();
        expect(within(rowOf("Stopped")).getByText("Disabled")).toBeTruthy();
        expect(within(rowOf("StoppedOld")).getByText("Disabled")).toBeTruthy();
    });

    it("shows dates in Cairo time and 'Never' for a site not yet seen", async () => {
        rows = [row({ name: "A", startsAt: "2026-12-14T07:00:00.000Z", endsAt: "2027-06-14T06:00:00.000Z" })];
        render(<WidgetSitesPage />);
        await screen.findByText("A");
        const tr = rowOf("A");
        expect(tr.textContent).toContain("14 Dec 2026, 09:00"); // winter: UTC+2
        expect(tr.textContent).toContain("14 Jun 2027, 09:00"); // summer: UTC+3
        expect(tr.textContent).toContain("Never");
    });

    it("says there are no sites only once the list has loaded", async () => {
        render(<WidgetSitesPage />);
        expect(await screen.findByText("No sites yet.")).toBeTruthy();
    });

    it("adds a site: Cairo times become UTC, domains are split, empty options are left out", async () => {
        render(<WidgetSitesPage />);
        await screen.findByText("No sites yet.");
        fireEvent.click(screen.getByRole("button", { name: "Add site" }));
        fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "Al3aby" } });
        fireEvent.change(screen.getByLabelText(/^Domains/), { target: { value: "al3aby.com\nlocalhost, www.al3aby.com" } });
        fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "2026-12-14T09:00" } });
        fireEvent.change(screen.getByLabelText(/^Until/), { target: { value: "2027-07-14T09:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent()).toHaveLength(1));
        const [url, init] = sent()[0];
        expect(url).toBe("/api/widgets/a11y/sites");
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body)).toEqual({
            name: "Al3aby", domains: ["al3aby.com", "localhost", "www.al3aby.com"],
            startsAt: "2026-12-14T07:00:00.000Z", endsAt: "2027-07-14T06:00:00.000Z",
            active: true, options: null, notes: null,
        });
    });

    it("will not send a start-less form or an end before the start", async () => {
        render(<WidgetSitesPage />);
        await screen.findByText("No sites yet.");
        fireEvent.click(screen.getByRole("button", { name: "Add site" }));
        fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "X" } });
        fireEvent.change(screen.getByLabelText(/^Domains/), { target: { value: "x.com" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect((await screen.findByRole("alert")).textContent).toContain("start date");
        fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "2026-12-14T09:00" } });
        fireEvent.change(screen.getByLabelText(/^Until/), { target: { value: "2026-12-01T09:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect((await screen.findByRole("alert")).textContent).toContain("after the start");
        expect(sent()).toHaveLength(0);
    });

    it("edits a site: the form opens with Cairo times, unknown options survive the save", async () => {
        rows = [row({ id: "7", name: "Old", startsAt: "2026-12-14T07:00:00.000Z", options: { color: "#112233", beside: "#chat" } })];
        render(<WidgetSitesPage />);
        await screen.findByText("Old");
        fireEvent.click(within(rowOf("Old")).getByRole("button", { name: "Edit" }));
        expect((screen.getByLabelText(/^From/) as HTMLInputElement).value).toBe("2026-12-14T09:00");
        expect((screen.getByLabelText(/^Until/) as HTMLInputElement).value).toBe("");
        fireEvent.change(screen.getByLabelText(/^Colour/), { target: { value: "#abcdef" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent()).toHaveLength(1));
        const [, init] = sent()[0];
        expect(init.method).toBe("PATCH");
        const body = JSON.parse(init.body);
        expect(body).toMatchObject({ id: "7", endsAt: null, options: { color: "#abcdef", beside: "#chat" } });
    });

    it("switches a site off and on with one click", async () => {
        rows = [row({ id: "9", name: "Toggle" })];
        render(<WidgetSitesPage />);
        await screen.findByText("Toggle");
        fireEvent.click(within(rowOf("Toggle")).getByRole("button", { name: "Switch off" }));
        await waitFor(() => expect(sent()).toHaveLength(1));
        expect(JSON.parse(sent()[0][1].body)).toEqual({ id: "9", active: false });
    });

    it("deletes only after the admin confirms", async () => {
        rows = [row({ id: "5", name: "Doomed" })];
        render(<WidgetSitesPage />);
        await screen.findByText("Doomed");
        const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
        fireEvent.click(within(rowOf("Doomed")).getByRole("button", { name: "Delete" }));
        expect(sent()).toHaveLength(0);
        fireEvent.click(within(rowOf("Doomed")).getByRole("button", { name: "Delete" }));
        await waitFor(() => expect(sent()).toHaveLength(1));
        expect(sent()[0][0]).toBe("/api/widgets/a11y/sites?id=5");
        expect(sent()[0][1].method).toBe("DELETE");
        expect(confirm).toHaveBeenCalledTimes(2);
    });

    it("shows the server's message when a save is refused", async () => {
        fetchMock.mockImplementation((url: string, init?: RequestInit) =>
            !init?.method ? json({ items: [] }) : json({ message: "domains: Not a valid domain: nope" }, 400));
        render(<WidgetSitesPage />);
        await screen.findByText("No sites yet.");
        fireEvent.click(screen.getByRole("button", { name: "Add site" }));
        fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: "X" } });
        fireEvent.change(screen.getByLabelText(/^Domains/), { target: { value: "nope" } });
        fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "2026-12-14T09:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect((await screen.findByRole("alert")).textContent).toContain("Not a valid domain");
    });

    it("tells a signed-out admin to sign in again", async () => {
        fetchMock.mockImplementation(() => json({ message: "Unauthorized" }, 401));
        render(<WidgetSitesPage />);
        expect((await screen.findByRole("alert")).textContent).toContain("sign in again");
    });
});
