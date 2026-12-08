import { NextRequest, NextResponse } from "next/server";
import { authAdmin } from "@/lib/predict";
import { deleteProject } from "@/lib/uiProjects/server";

export const dynamic = "force-dynamic";

// DELETE /api/ui-projects/<slug> — removes the project; its link stops working.
export async function DELETE(req: NextRequest, { params }: { params: { slug: string } }) {
    if (!(await authAdmin(req))) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    if (!(await deleteProject(params.slug))) return NextResponse.json({ message: "Project not found" }, { status: 404 });
    return NextResponse.json({ deleted: true });
}
