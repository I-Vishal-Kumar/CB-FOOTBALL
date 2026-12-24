"use server";

import { connect } from "@/app/modals/dbConfig";
import { ADMIN } from "@/app/modals/modal";
import { revalidatePath } from "next/cache";

export async function updateGatewaySettings(prevState, formData) {
    try {
        await connect();
        let doc = await ADMIN.findOne({});
        if (!doc) doc = await ADMIN.create({});

        const jazpaysPayin  = formData.get("JazpaysPayin")  === "true";
        const watchpayPayin = formData.get("WatchpayPayin") === "true";
        const rynpayPayin   = formData.get("RynpayPayin")   === "true";
        const astropayPayin = formData.get("AstropayPayin") === "true";
        const omnipayPayin  = formData.get("OmnipayPayin")  === "true";
        const toppayPayin   = formData.get("ToppayPayin")   === "true";
        const manualDeposit  = formData.get("ManualDeposit")  === "true";
        const upiWithdrawal = formData.get("UpiWithdrawal") === "true";
        const payoutGateway = formData.get("PayoutGateway") || "jazpays";
        const telegramBotUrl = formData.get("TelegramBotUrl") || "";

        await ADMIN.findByIdAndUpdate(doc._id, {
            GatewaySettings: {
                JazpaysPayin:  jazpaysPayin,
                WatchpayPayin: watchpayPayin,
                RynpayPayin:   rynpayPayin,
                AstropayPayin: astropayPayin,
                OmnipayPayin:  omnipayPayin,
                ToppayPayin:   toppayPayin,
                ManualDeposit: manualDeposit,
                UpiWithdrawal: upiWithdrawal,
                PayoutGateway: payoutGateway,
                TelegramBotUrl: telegramBotUrl,
            },
        });

        revalidatePath("/sdkfjslkdf/betsettlement");
        return { message: "Gateway settings saved." };
    } catch (error) {
        return { message: error?.message || "Something went wrong" };
    }
}
