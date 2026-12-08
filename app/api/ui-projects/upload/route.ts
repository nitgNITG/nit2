import { NextRequest, NextResponse } from "next/server";
import { authAdmin } from "@/lib/predict";
import { UiProjectError, writeFiles } from "@/lib/uiProjects/server";

export const dynamic = "force-dynamic";

// POST /api/ui-projects/upload — one batch of an upload (multipart):
//   token, then pairs of `path` (inside the project) and `file`.
export async function POST(req: NextRequest) {
    if (!(await authAdmin(req))) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    try {
        const form = await req.formData();
        const paths = form.getAll("path");
        const blobs = form.getAll("file");
        if (paths.length !== blobs.length) throw new UiProjectError("Each file needs its path.");
        const files: { path: string; data: Uint8Array }[] = [];
        for (let i = 0; i < blobs.length; i++) {
            const b = blobs[i];
            if (typeof b === "string" || typeof paths[i] !== "string") throw new UiProjectError("Each file needs its path.");
            files.push({ path: paths[i] as string, data: new Uint8Array(await b.arrayBuffer()) });
        }
        const stored = await writeFiles(form.get("token"), files);
        return NextResponse.json({ stored });
    } catch (e) {
        if (e instanceof UiProjectError) return NextResponse.json({ message: e.message }, { status: e.status });
        throw e;
    }
}
