import { connect } from "@/app/modals/dbConfig";
import { ADMIN } from "@/app/modals/modal";
import { NextResponse } from "next/server";

/**
 * Returns which payment gateways are currently enabled.
 * Reads DB (admin toggles) cross-checked against env vars (require a key to be set).
 * No auth needed — the frontend reads this on the recharge page to show/hide options.
 */
export async function GET() {
    try {
        await connect();
        const admin = await ADMIN.findOne({});

        const dbSettings = admin?.GatewaySettings || {};

        const jazpaysPayin  = !!(process.env.JAZPAYS_PAYIN_KEY) &&
                              (dbSettings?.JazpaysPayin !== false);
        const watchpayPayin = !!(process.env.WATCHPAY_PAYIN_KEY) &&
                              (dbSettings?.WatchpayPayin !== false);
        const rynpayPayin   = !!(process.env.RYNPAY_USER_TOKEN) &&
                              process.env.RYNPAY_PAYIN_ENABLED === "true" &&
                              (dbSettings?.RynpayPayin !== false);
        const astropayPayin = !!(process.env.ASTROPAY_MERCHANT_KEY) &&
                              process.env.ASTROPAY_PAYIN_ENABLED === "true" &&
                              (dbSettings?.AstropayPayin !== false);
        const omnipayPayin  = !!(process.env.OMNIPAY_MCH_KEY) &&
                              process.env.OMNIPAY_PAYIN_ENABLED === "true" &&
                              (dbSettings?.OmnipayPayin !== false);
        const toppayPayin   = !!(process.env.TOPPAY_MERCHANT_CODE) &&
                              !!(process.env.TOPPAY_PRIVATE_KEY) &&
                              process.env.TOPPAY_PAYIN_ENABLED === "true" &&
                              (dbSettings?.ToppayPayin !== false);
        const manualDeposit = dbSettings?.ManualDeposit !== false;

        return NextResponse.json({ status: 200, data: { jazpaysPayin, watchpayPayin, rynpayPayin, astropayPayin, omnipayPayin, toppayPayin, manualDeposit } });
    } catch {
        return NextResponse.json({ status: 200, data: { jazpaysPayin: true, watchpayPayin: true, rynpayPayin: true, astropayPayin: false, omnipayPayin: false, toppayPayin: false, manualDeposit: true } });
    }
}

export const dynamic = "force-dynamic";
