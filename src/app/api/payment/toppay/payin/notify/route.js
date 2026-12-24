import ErrorReport from "@/app/helpers/ErrorReport";
import {
    TOPPAY_STATUS,
    readToppayCallback,
    toppayConfig,
    verifyToppaySign,
} from "@/app/helpers/toppay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

/**
 * TopPay pay-in callback (webhook).
 * The callback URL is sent with every order as `callback`, so there is nothing
 * to configure in the TopPay dashboard:
 *   <APP_URL>/api/payment/toppay/payin/notify
 *
 * TopPay expects the literal string "success" back; anything else is treated
 * as a failed delivery. Crediting mirrors the RynPay/WatchPay/JazPays notify:
 *   first deposit → 8% invitation reward to the parent + 6% bonus to the user.
 */

// TopPay reads the body as plain text, so do not send JSON here
const ok   = () => new NextResponse("success", { status: 200, headers: { "content-type": "text/plain" } });
const fail = (status = 400) => new NextResponse("fail", { status, headers: { "content-type": "text/plain" } });

export async function POST(request) {
    let p = {};
    try {
        p = await readToppayCallback(request);
    } catch {
        return fail();
    }

    // Verify before touching anything: the signature is the only thing proving
    // this callback came from TopPay and that the amount was not altered.
    if (!toppayConfig().publicKey) {
        ErrorReport(new Error("TopPay callback received but TOPPAY_PLATFORM_PUBLIC_KEY is not set — refusing to credit"));
        return fail(500);
    }
    if (!verifyToppaySign(p)) {
        ErrorReport(new Error(`TopPay callback signature verification failed for order ${p?.orderNum || "unknown"}`));
        return fail(401);
    }

    await connect();
    const TransactionId = String(p.orderNum || "");

    const order = await TRANSACTION.findOne({ TransactionId, Method: "TopPay" });
    if (!order) return fail(404);
    if (order.Status !== 0) return ok(); // duplicate callback, already settled

    const status = Number(p.status);

    // 20 = still processing. Leave the order pending and ack so TopPay stops retrying.
    if (status === TOPPAY_STATUS.PROCESSING || status === TOPPAY_STATUS.CREATED) return ok();

    if (status !== TOPPAY_STATUS.SUCCESS) {
        await TRANSACTION.updateOne(
            { TransactionId, Status: 0 },
            { Status: 2, Remark: `payment failed${p.message ? ` · ${p.message}` : ""}` }
        );
        return ok();
    }

    const paidAmount = Math.round(Number(p.orderAmount) * 100);
    if (!Number.isFinite(paidAmount) || paidAmount !== order.Amount) {
        ErrorReport(new Error(`TopPay amount mismatch for ${TransactionId}: paid ${p.orderAmount}, order ${order.Amount / 100}`));
        return fail();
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
            return ok(); // another callback won the race
        }

        const user = await USER.findOne({ UserName: claimed.UserName }).session(Session);
        if (!user) throw new Error(`TopPay deposit ${TransactionId}: user not found`);

        const amount = claimed.Amount;

        if (user.FirstDeposit) {
            if (user.Parent !== "") {
                const parent = await USER.findOneAndUpdate(
                    { UserName: user.Parent },
                    { $inc: { Profit: amount * 0.08, Balance: amount * 0.08, Members: 1 } },
                    { session: Session }
                );
                if (!parent) throw new Error("TopPay: failed to update parent on first deposit");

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
        return ok();
    } catch (error) {
        ErrorReport(error);
        try { await Session.abortTransaction(); } catch (e) { ErrorReport(e); }
        return fail(500);
    } finally {
        await Session.endSession().catch(() => {});
    }
}
