// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const { axios } = vi.hoisted(() => ({
    axios: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), isAxiosError: () => false },
}));
vi.mock("axios", () => ({ default: axios }));

import VirtualUiManager from "@/app/[locale]/dashboard/components/VirtualUiManager";

const BENU = { slug: "benu", updatedAt: "2026-12-08T15:21:00.000Z", files: 49, bytes: 3_400_000, pages: ["guest/index.html"] };

beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: { projects: [BENU] } });
    axios.post.mockImplementation(async (url: string) => {
        if (url === "/api/ui-projects") return { data: { token: "benu.0123456789abcdef01234567" } };
        if (url === "/api/ui-projects/upload") return { data: { stored: 1 } };
        return { data: { project: BENU } };
    });
});
afterEach(() => cleanup());

// A folder as the browser hands it over on drop (FileSystemDirectoryEntry).
const fileEntry = (fullPath: string) => ({
    isFile: true, isDirectory: false, name: fullPath.split("/").pop(), fullPath,
    file: (ok: (f: File) => void) => ok(new File(["<h1/>"], fullPath.split("/").pop()!)),
});
const dirEntry = (fullPath: string, children: unknown[]) => ({
    isFile: false, isDirectory: true, name: fullPath.split("/").pop(), fullPath,
    createReader: () => {
        let sent = false; // the real reader hands the folder over in chunks, then an empty one
        return { readEntries: (ok: (e: unknown[]) => void) => { ok(sent ? [] : children); sent = true; } };
    },
});
const dropFolder = (entry: unknown) =>
    fireEvent.drop(screen.getByText(/Drag the whole mockup folder/).parentElement!, {
        dataTransfer: { items: [{ kind: "file", webkitGetAsEntry: () => entry }], files: [] },
    });
const MOCKUP = dirEntry("/Mockup", [
    dirEntry("/Mockup/guest", [fileEntry("/Mockup/guest/index.html")]),
    dirEntry("/Mockup/assets", [fileEntry("/Mockup/assets/logo.png")]),
]);

describe("Virtual UI/UX dashboard", () => {
    it("takes a dropped folder with its sub-folders, and does not guess the project name from it", async () => {
        render(<VirtualUiManager />);
        await screen.findByRole("button", { name: "benu" });
        dropFolder(MOCKUP);
        expect(await screen.findByText("Mockup/")).toBeTruthy();
        expect(screen.getByText(/2 files/)).toBeTruthy();
        expect((screen.getByLabelText("Project name in the link") as HTMLInputElement).value).toBe("");

        fireEvent.click(screen.getByRole("button", { name: "Upload" }));
        expect((await screen.findByRole("alert")).textContent).toContain("Write the project name");
        expect(axios.post).not.toHaveBeenCalled();
    });

    it("updates an existing project under the same link, and keeps it selected for the next upload", async () => {
        render(<VirtualUiManager />);
        fireEvent.click(await screen.findByRole("button", { name: "benu" }));
        dropFolder(MOCKUP);
        await screen.findByText("Mockup/");
        fireEvent.click(screen.getByRole("button", { name: "Update benu" }));

        await waitFor(() => expect(axios.post).toHaveBeenCalledWith("/api/ui-projects/commit", { token: "benu.0123456789abcdef01234567" }));
        expect(axios.post).toHaveBeenCalledWith("/api/ui-projects", { slug: "benu" });
        const fd = axios.post.mock.calls.find(([u]) => u === "/api/ui-projects/upload")![1] as FormData;
        expect(fd.getAll("path")).toEqual(["guest/index.html", "assets/logo.png"]);

        expect((await screen.findByRole("status")).textContent).toContain("benu is updated. The link is the same");
        expect((screen.getByLabelText("Project name in the link") as HTMLInputElement).value).toBe("benu");
    });

    it("shows a ready link for each folder of a project", async () => {
        axios.get.mockResolvedValue({ data: { projects: [{ ...BENU, pages: ["guest/index.html", "guest/cart.html", "student/index.html", "trainer/home.html"] }] } });
        render(<VirtualUiManager />);
        const guest = await screen.findByRole("link", { name: "Open the guest link" });
        expect(guest.getAttribute("href")).toMatch(/\/ar\/our-projects\/benu\/ui\/guest\/index\.html$/);
        expect(screen.getByRole("link", { name: "Open the student link" }).getAttribute("href")).toMatch(/\/benu\/ui\/student\/index\.html$/);
        expect(screen.getByRole("link", { name: "Open the trainer link" }).getAttribute("href")).toMatch(/\/benu\/ui\/trainer\/home\.html$/);
    });
});
