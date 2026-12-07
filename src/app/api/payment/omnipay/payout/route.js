import CustomError from "@/app/helpers/Error";
import ErrorReport from "@/app/helpers/ErrorReport";
import { isValidUser } from "@/app/helpers/auth";
import { createOmnipayPayout, omnipayConfig } from "@/app/helpers/omnipay";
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

        if (!omnipayConfig().payoutKey)
            throw new CustomError(705, "OmniPay payout is not configured.", {});

        const { transactionId } = await request.json();
        if (!transactionId) throw new CustomError(705, "transactionId is required", {});

        const withdrawal = await TRANSACTION.findOne({ TransactionId: transactionId, Type: "withdrawal", Status: 0 });
        if (!withdrawal) throw new CustomError(705, "Withdrawal not found or already processed", {});
        if (withdrawal.Method === "OmniPay payout") throw new CustomError(705, "Payout already submitted to OmniPay", {});

        const bank         = withdrawal.Bank || {};
        const amountRupees = withdrawal.Amount / 100;
        const payoutAmount = Math.floor(amountRupees * (1 - FEE_RATE));

        // Mark before gateway call to prevent double-submit
        await TRANSACTION.updateOne(
            { TransactionId: transactionId, Type: "withdrawal", Status: 0 },
            { Method: "OmniPay payout" }
        );

        console.log(`[OMNIPAY-PAYOUT-ADMIN] sending txId=${transactionId} amount=${payoutAmount} account=${bank.AccNumber}`);
        const res = await createOmnipayPayout({
            orderNo:     transactionId,
            amount:      payoutAmount,
            accountName: bank.AccHolderName || "",
            accountNo:   bank.AccNumber     || "",
            ifsc:        bank.Ifsc          || "",
            bankName:    bank.BankName      || "",
        });
        console.log(`[OMNIPAY-PAYOUT-ADMIN] response txId=${transactionId}`, JSON.stringify(res));

        if (res?.code !== 200 || !res?.success) {
            await TRANSACTION.updateOne({ TransactionId: transactionId, Type: "withdrawal" }, { Method: "bank" });
            ErrorReport(new Error(`OmniPay payout create failed: ${JSON.stringify(res)}`));
            throw new CustomError(705, res?.message || res?.msg || "OmniPay payout gateway error", {});
        }

        return NextResponse.json({
            status: 200,
            message: "Payout submitted to OmniPay. Balance will update once the callback arrives.",
            data: { order_no: transactionId },
        });
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({
            status: error?.status || 500,
            message: error?.status ? error.message : "Something went wrong",
        });
    }
}
