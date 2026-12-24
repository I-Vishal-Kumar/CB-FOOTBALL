import { connect } from "@/app/modals/dbConfig";
import { ADMIN } from "@/app/modals/modal";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
    await connect();
    const adminDoc = await ADMIN.findOne({}, { "GatewaySettings.PayoutGateway": 1, "GatewaySettings.UpiWithdrawal": 1 });
    const gateway = adminDoc?.GatewaySettings?.PayoutGateway || "jazpays";
    const upiWithdrawal = adminDoc?.GatewaySettings?.UpiWithdrawal !== false;
    return NextResponse.json({ status: 200, gateway, upiWithdrawal });
}
