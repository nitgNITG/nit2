import { NextRequest, NextResponse } from "next/server";
import { authAdmin } from "@/lib/predict";
import { commitUpload, UiProjectError } from "@/lib/uiProjects/server";

export const dynamic = "force-dynamic";

// POST /api/ui-projects/commit { token } — puts a finished upload live, replacing the
// project's previous files. The share link stays the same.
export async function POST(req: NextRequest) {
    if (!(await authAdmin(req))) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    try {
        const { token } = await req.json().catch(() => ({}));
        return NextResponse.json({ project: await commitUpload(token) });
    } catch (e) {
        if (e instanceof UiProjectError) return NextResponse.json({ message: e.message }, { status: e.status });
        throw e;
    }
}
