export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { refreshMatches } from "@/app/helpers/matchStore";
import ErrorReport from "@/app/helpers/ErrorReport";

export async function POST(request) {
    const auth = request.headers.get("authorization") || "";
    if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`)
        return NextResponse.json({ status: 401, message: "unauthorized" }, { status: 401 });

    try {
        const matches = await refreshMatches();
        return NextResponse.json({ status: 200, stored: matches.length });
    } catch (error) {
        ErrorReport(error);
        return NextResponse.json({ status: 500, message: error?.message || "refresh failed" });
    }
}
