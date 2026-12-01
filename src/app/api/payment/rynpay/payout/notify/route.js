import ErrorReport from "@/app/helpers/ErrorReport";
import { rynpayConfig } from "@/app/helpers/rynpay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

/**
 * RynPay payout callback (redirect_url in create_payout).
 * Called only for final states: APPROVED or REJECTED.
 */

const reply = () => NextResponse.json({ status: true, message: "Order processed successfully" });

export async function POST(request) {
    let p = {};
    try {
        p = await request.json();
    } catch {
        return NextResponse.json({ status: false, message: "bad request" }, { status: 400 });
    }

    // Verify callback by checking user_token matches our configured token
    const { userToken } = rynpayConfig();
    if (userToken && String(p.user_token) !== String(userToken)) {
        ErrorReport(new Error(`RynPay payout callback rejected (bad token): ${p?.payout_order_id}`));
        return NextResponse.json({ status: false, message: "bad token" }, { status: 400 });
    }

    await connect();
    const TransactionId = String(p.payout_order_id || "");

    const withdrawal = await TRANSACTION.findOne({ TransactionId, Type: "withdrawal" });
    if (!withdrawal) return reply();
    if (withdrawal.Status !== 0) return reply(); // duplicate callback

    if (String(p.status).toUpperCase() === "APPROVED") {
        await TRANSACTION.updateOne(
            { TransactionId, Type: "withdrawal", Status: 0 },
            {
                Status: 1,
                Remark: p.utr ? `withdrawal processed · UTR ${p.utr}` : "withdrawal processed",
            }
        );
        return reply();
    }

    if (String(p.status).toUpperCase() !== "REJECTED") return reply(); // unknown state

    // REJECTED — cancel and refund user balance
    const Session = await mongoose.startSession();
    try {
        Session.startTransaction();

        const claimed = await TRANSACTION.findOneAndUpdate(
            { TransactionId, Type: "withdrawal", Status: 0 },
            { Status: 2, Remark: "payout rejected, amount refunded" },
            { session: Session }
        );
        if (!claimed) {
            await Session.abortTransaction();
            return reply();
        }

        const refunded = await USER.updateOne(
            { UserName: claimed.UserName },
            { $inc: { Balance: claimed.Amount, Withdrawal: -claimed.Amount } },
            { session: Session }
        );
        if (!refunded?.modifiedCount)
            throw new Error(`RynPay payout ${TransactionId}: refund failed, user not found`);

        await Session.commitTransaction();
        return reply();
    } catch (error) {
        ErrorReport(error);
        try { await Session.abortTransaction(); } catch (e) { ErrorReport(e); }
        return NextResponse.json({ status: false, message: "error" }, { status: 500 });
    } finally {
        await Session.endSession().catch(() => {});
    }
}
