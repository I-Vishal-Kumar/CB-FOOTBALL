import ErrorReport from "@/app/helpers/ErrorReport";
import { readRynpayCallback } from "@/app/helpers/rynpay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

/**
 * RynPay pay-in callback (webhook).
 * URL must be configured in the RynPay merchant dashboard.
 * Callback IPs: 147.93.170.7, 104.21.87.219, 172.67.147.5
 *
 * Crediting mirrors WatchPay/JazPays notify:
 *   first deposit → 8% invitation reward to parent + 6% bonus to user balance.
 */

const reply = (body, status = 200) =>
    NextResponse.json({ status: true, message: "Order processed successfully" }, { status });

export async function POST(request) {
    let p = {};
    try {
        p = await readRynpayCallback(request);
    } catch {
        return NextResponse.json({ status: false, message: "bad request" }, { status: 400 });
    }

    await connect();
    const TransactionId = String(p.order_id || "");

    const order = await TRANSACTION.findOne({ TransactionId, Method: "RynPay" });
    if (!order) return NextResponse.json({ status: false, message: "not found" }, { status: 404 });
    if (order.Status !== 0) return reply(); // duplicate callback

    if (String(p.status).toUpperCase() !== "SUCCESS") {
        await TRANSACTION.updateOne(
            { TransactionId, Status: 0 },
            { Status: 2, Remark: `payment ${p.status || "failed"}` }
        );
        return reply();
    }

    const paidAmount = Math.round(Number(p.amount) * 100);
    if (paidAmount !== order.Amount) {
        ErrorReport(new Error(`RynPay amount mismatch for ${TransactionId}: paid ${p.amount}, order ${order.Amount / 100}`));
        return NextResponse.json({ status: false, message: "amount mismatch" }, { status: 400 });
    }

    const Session = await mongoose.startSession();
    try {
        Session.startTransaction();

        const claimed = await TRANSACTION.findOneAndUpdate(
            { TransactionId, Status: 0 },
            {
                Status: 1,
                Type:   "deposit",
                Remark: p.utr ? `success · UTR ${p.utr}` : "success",
            },
            { session: Session }
        );
        if (!claimed) {
            await Session.abortTransaction();
            return reply();
        }

        const user = await USER.findOne({ UserName: claimed.UserName }).session(Session);
        if (!user) throw new Error(`RynPay deposit ${TransactionId}: user not found`);

        const amount = claimed.Amount;

        if (user.FirstDeposit) {
            if (user.Parent !== "") {
                const parent = await USER.findOneAndUpdate(
                    { UserName: user.Parent },
                    { $inc: { Profit: amount * 0.08, Balance: amount * 0.08, Members: 1 } },
                    { session: Session }
                );
                if (!parent) throw new Error("RynPay: failed to update parent on first deposit");

                const today = new Date();
                await TRANSACTION.create(
                    [{
                        UserName:      parent.UserName,
                        TransactionId: randomBytes(15).toString("hex").slice(0, 15),
                        Amount:        amount * 0.08,
                        Type:          "invitation reward",
                        Remark:        "success",
                        Status:        1,
                        Date:          `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`,
                        Parent:        parent.Parent,
                        From:          user.UserName,
                        Method:        "reward",
                    }],
                    { session: Session }
                );
            }

            await USER.updateOne(
                { UserName: user.UserName },
                {
                    $inc: {
                        Balance:      amount + amount * 0.06,
                        Profit:       amount * 0.06,
                        Deposited:    amount,
                        ValidDeposit: amount,
                    },
                    $set: { FirstDeposit: false, FirstDepositDate: new Date() },
                },
                { session: Session }
            );
        } else {
            await USER.updateOne(
                { UserName: user.UserName },
                { $inc: { Balance: amount, Deposited: amount } },
                { session: Session }
            );
        }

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
