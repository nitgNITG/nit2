import { NextRequest, NextResponse } from "next/server";
import { authAdmin } from "@/lib/predict";
import { beginUpload, listProjects, UiProjectError } from "@/lib/uiProjects/server";

export const dynamic = "force-dynamic";

// GET /api/ui-projects — every Virtual UI/UX project (admin).
export async function GET(req: NextRequest) {
    if (!(await authAdmin(req))) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ projects: await listProjects() });
}

// POST /api/ui-projects { slug } — starts an upload; the files follow in batches
// (POST /api/ui-projects/upload) and POST /api/ui-projects/commit puts them live.
export async function POST(req: NextRequest) {
    if (!(await authAdmin(req))) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    try {
        const { slug } = await req.json().catch(() => ({}));
        return NextResponse.json({ token: await beginUpload(slug) });
    } catch (e) {
        if (e instanceof UiProjectError) return NextResponse.json({ message: e.message }, { status: e.status });
        throw e;
    }
}
