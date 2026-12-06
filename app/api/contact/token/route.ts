import { NextResponse } from "next/server";
import { signFormToken } from "@/lib/contactSpam";

// The contact form fetches this when it renders and sends the token back with
// the submission (lib/contactSpam.ts: proves the post came from our page, and
// that a person took a few seconds to fill it in). Never cached: the token
// carries the time it was issued.
export const dynamic = "force-dynamic";

export async function GET() {
    return NextResponse.json({ token: signFormToken() }, { headers: { "Cache-Control": "no-store" } });
}
