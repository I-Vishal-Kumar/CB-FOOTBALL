import { connect } from "@/app/modals/dbConfig";
import { ADMIN } from "@/app/modals/modal";
import { NextResponse } from "next/server";

export async function GET() {
    await connect();
    const adminDoc = await ADMIN.findOne({}, { "GatewaySettings.PayoutGateway": 1 });
    const gateway = adminDoc?.GatewaySettings?.PayoutGateway || "jazpays";
    return NextResponse.json({ status: 200, gateway });
}
