import CustomError from "@/app/helpers/Error";
import ErrorReport from "@/app/helpers/ErrorReport";
import { isValidUser } from "@/app/helpers/auth";
import { createRynpayPayout, rynpayConfig } from "@/app/helpers/rynpay";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION } from "@/app/modals/modal";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const FEE_RATE = 0.1;

export async function POST(request) {
    await connect();
    const token   = cookies().get("token")?.value   || "";
    const session = cookies().get("session")?.value || "";

    try {
        const caller = await isValidUser(token, session);
        if (!caller)
            return NextResponse.json({ status: 302, message: "Session expired, login again" });

        if (!rynpayConfig().userToken)
            throw new CustomError(705, "RynPay payout is not configured.", {});

        const { transactionId } = await request.json();
        if (!transactionId)
            throw new CustomError(705, "transactionId is required", {});

        const withdrawal = await TRANSACTION.findOne({
            TransactionId: transactionId,
            Type: "withdrawal",
            Status: 0,
        });

        if (!withdrawal)
            throw new CustomError(705, "Withdrawal not found or already processed", {});

        if (withdrawal.Method === "RynPay payout")
            throw new CustomError(705, "Payout already submitted to RynPay", {});

        const bank         = withdrawal.Bank || {};
        const amountRupees = withdrawal.Amount / 100;
        const payoutAmount = Math.floor(amountRupees * (1 - FEE_RATE));

        // Mark before calling gateway to prevent double-submit
        await TRANSACTION.updateOne(
            { TransactionId: transactionId, Type: "withdrawal", Status: 0 },
            { Method: "RynPay payout" }
        );

        console.log(`[RYNPAY-PAYOUT-ADMIN] sending txId=${transactionId} amount=${payoutAmount} account=${bank.AccNumber}`);
        const res = await createRynpayPayout({
            orderNo:     transactionId,
            amount:      payoutAmount,
            accountName: bank.AccHolderName || "",
            accountNo:   bank.AccNumber || "",
            ifsc:        bank.Ifsc || "",
            bankName:    bank.BankName || "",
            branchName:  bank.BranchName || "",
        });
        console.log(`[RYNPAY-PAYOUT-ADMIN] response txId=${transactionId}`, JSON.stringify(res));

        if (!res?.status) {
            await TRANSACTION.updateOne(
                { TransactionId: transactionId, Type: "withdrawal" },
                { Method: "bank" }
            );
            ErrorReport(new Error(`RynPay payout create failed: ${JSON.stringify(res)}`));
            throw new CustomError(705, res?.message || "RynPay payout gateway error", {});
        }

        return NextResponse.json({
            status:  200,
            message: "Payout submitted to RynPay. Balance will update once the callback arrives.",
            data:    { order_no: transactionId },
        });
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({
            status:  error?.status || 500,
            message: error?.status ? error.message : "Something went wrong",
        });
    }
}
