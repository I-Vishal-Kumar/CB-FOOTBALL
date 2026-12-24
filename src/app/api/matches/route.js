import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { cookies } from "next/headers";
import ErrorReport from "@/app/helpers/ErrorReport";
import { getStoredMatches } from "@/app/helpers/matchStore";

export async function GET() {
    const token = cookies().get("token")?.value || "";
    const session = cookies().get("session")?.value || "";
    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session Expired login again" });

        const matches = await getStoredMatches();

        return NextResponse.json(
            { status: 200, data: { matches } },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({ status: error?.status || 500, message: error?.message || "something went wrong" });
    }
}
