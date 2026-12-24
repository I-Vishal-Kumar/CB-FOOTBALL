/*
  Manual trigger for a fixture refresh. The scheduled refresh runs via
  /api/matches/cron; this endpoint stays as a way to force one by hand.
*/
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { refreshMatches } from "@/app/helpers/matchStore";
import ErrorReport from "@/app/helpers/ErrorReport";

export async function GET() {
    try {
        const matches = await refreshMatches();
        return NextResponse.json(
            { status: 200, msg: "done", stored: matches.length },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        ErrorReport(error);
        return NextResponse.json({ status: 500, msg: error?.message || "refresh failed" });
    }
}
