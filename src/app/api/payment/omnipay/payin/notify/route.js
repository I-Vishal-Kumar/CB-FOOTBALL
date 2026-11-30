import ErrorReport from "@/app/helpers/ErrorReport";
import { omnipayConfig, omnipayVerifyCallback, readOmnipayCallback } from "@/app/helpers/omnipay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

// OmniPay expects plain text "success" (or {"code":200}) back within 5 seconds
const reply = (text, status = 200) => new NextResponse(text, { status });

export async function POST(request) {
    let p = {};
    try {
        p = await readOmnipayCallback(request);
    } catch {
        return reply("bad request", 400);
    }

    console.log("OmniPay payin notify received:", JSON.stringify(p));
    const { merchantId, apiKey } = omnipayConfig();
    if (!omnipayVerifyCallback(p, apiKey) || String(p.merchant_id) !== String(merchantId)) {
        console.log("OmniPay payin notify sign failed. Expected merchantId:", merchantId);
        ErrorReport(new Error(`OmniPay payin callback rejected (bad sign): ${p?.merchant_order_no}`));
        return reply("bad sign", 400);
    }

    // Test ping from OmniPay dashboard — just confirm endpoint is alive
    if (String(p.test) === "true") return reply("success");

    await connect();
    const TransactionId = String(p.merchant_order_no || "");

    const order = await TRANSACTION.findOne({ TransactionId, Method: "OmniPay" });
    if (!order) return reply("not found", 404);
    if (order.Status !== 0) return reply("success"); // duplicate callback

    if (p.status === "failed") {
        await TRANSACTION.updateOne({ TransactionId, Status: 0 }, { Status: 2, Remark: "failed" });
        return reply("success");
    }
    if (p.status !== "success") return reply("success"); // pending — nothing to do

    const paidAmount = Math.round(Number(p.amount) * 100);
    if (paidAmount !== order.Amount) {
        ErrorReport(new Error(`OmniPay amount mismatch for ${TransactionId}: paid ${p.amount}, order ${order.Amount / 100}`));
        return reply("amount mismatch", 400);
    }

    const Session = await mongoose.startSession();
    try {
        Session.startTransaction();

        const claimed = await TRANSACTION.findOneAndUpdate(
            { TransactionId, Status: 0 },
            { Status: 1, Type: "deposit", Remark: "success" },
            { session: Session }
        );
        if (!claimed) { await Session.abortTransaction(); return reply("success"); }

        const user = await USER.findOne({ UserName: claimed.UserName }).session(Session);
        if (!user) throw new Error(`OmniPay deposit ${TransactionId}: user not found`);

        const amount = claimed.Amount;

        if (user.FirstDeposit) {
            if (user.Parent !== "") {
                const parent = await USER.findOneAndUpdate(
                    { UserName: user.Parent },
                    { $inc: { Profit: amount * 0.08, Balance: amount * 0.08, Members: 1 } },
                    { session: Session }
                );
                if (!parent) throw new Error("something went wrong while updating the parent");

                const today = new Date();
                await TRANSACTION.create([{
                    UserName: parent.UserName,
                    TransactionId: randomBytes(15).toString("hex").slice(0, 15),
                    Amount: amount * 0.08,
                    Type: "invitation reward",
                    Remark: "success",
                    Status: 1,
                    Date: `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`,
                    Parent: parent.Parent,
                    From: user.UserName,
                    Method: "reward",
                }], { session: Session });
            }

            await USER.updateOne(
                { UserName: user.UserName },
                {
                    $inc: { Balance: amount + amount * 0.06, Profit: amount * 0.06, Deposited: amount, ValidDeposit: amount },
                    FirstDeposit: false,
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
        return reply("success");
    } catch (error) {
        ErrorReport(error);
        try { await Session.abortTransaction(); } catch (e) { ErrorReport(e); }
        return reply("error", 500);
    } finally {
        await Session.endSession().catch(() => {});
    }
}
