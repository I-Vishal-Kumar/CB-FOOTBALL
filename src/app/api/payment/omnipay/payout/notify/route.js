import ErrorReport from "@/app/helpers/ErrorReport";
import { omnipayConfig, omnipayVerifyCallback, readOmnipayCallback } from "@/app/helpers/omnipay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

const reply = (text, status = 200) => new NextResponse(text, { status });
const ok = () => NextResponse.json({ code: 200 });

export async function POST(request) {
    let p = {};
    try {
        p = await readOmnipayCallback(request);
    } catch {
        return reply("bad request", 400);
    }

    const { merchantId, payoutKey } = omnipayConfig();
    if (!omnipayVerifyCallback(p, payoutKey) || String(p.merchant_id) !== String(merchantId)) {
        ErrorReport(new Error(`OmniPay payout callback rejected (bad sign): ${p?.transaction_id || p?.merchant_order_no}`));
        return reply("bad sign", 400);
    }

    // Test ping from OmniPay dashboard — just confirm endpoint is alive
    if (String(p.test) === "true") return ok();

    await connect();
    // Payout requests use transaction_id; merchant_order_no is a payin field
    const TransactionId = String(p.transaction_id || p.merchant_order_no || "");

    const withdrawal = await TRANSACTION.findOne({ TransactionId, Type: "withdrawal" });
    if (!withdrawal) return ok();
    if (withdrawal.Status !== 0) return ok(); // already handled

    if (p.status === "success") {
        await TRANSACTION.updateOne(
            { TransactionId, Type: "withdrawal", Status: 0 },
            { Status: 1, Remark: "withdrawal processed" }
        );
        return ok();
    }
    if (p.status !== "failed") return ok(); // pending — nothing to do

    const Session = await mongoose.startSession();
    try {
        Session.startTransaction();

        const claimed = await TRANSACTION.findOneAndUpdate(
            { TransactionId, Type: "withdrawal", Status: 0 },
            { Status: 2, Remark: "payout failed, amount refunded" },
            { session: Session }
        );
        if (!claimed) { await Session.abortTransaction(); return reply("success"); }

        const refunded = await USER.updateOne(
            { UserName: claimed.UserName },
            { $inc: { Balance: claimed.Amount, Withdrawal: -claimed.Amount } },
            { session: Session }
        );
        if (!refunded?.modifiedCount)
            throw new Error(`OmniPay payout ${TransactionId}: refund failed, user not found`);

        await Session.commitTransaction();
        return ok();
    } catch (error) {
        ErrorReport(error);
        try { await Session.abortTransaction(); } catch (e) { ErrorReport(e); }
        return reply("error", 500);
    } finally {
        await Session.endSession().catch(() => {});
    }
}
