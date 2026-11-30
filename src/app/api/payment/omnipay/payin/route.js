import CustomError from "@/app/helpers/Error";
import ErrorReport from "@/app/helpers/ErrorReport";
import { isValidUser } from "@/app/helpers/auth";
import { getFormattedDate } from "@/app/helpers/formattedDate";
import { OMNIPAY_MAX_AMOUNT, createOmnipayPayin, omnipayConfig } from "@/app/helpers/omnipay";
import { connect } from "@/app/modals/dbConfig";
import { ADMIN, TRANSACTION, USER } from "@/app/modals/modal";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const MIN_DEPOSIT = 200;

export async function POST(request) {
    await connect();
    const token   = cookies().get("token")?.value   || "";
    const session = cookies().get("session")?.value || "";

    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session Expired login again" });

        const adminDoc  = await ADMIN.findOne({});
        const dbEnabled = adminDoc?.GatewaySettings?.OmnipayPayin !== false;
        if (!omnipayConfig().payinEnabled || !dbEnabled)
            throw new CustomError(705, "This payment channel is currently unavailable, please use another channel.", {});

        let { Amount } = await request.json();
        Amount = Number(Amount);

        if (!Number.isFinite(Amount) || Amount <= 0)
            throw new CustomError(705, "Enter a valid amount", {});
        if (Amount < MIN_DEPOSIT)
            throw new CustomError(705, `Minimum deposit amount is ${MIN_DEPOSIT}`, {});
        if (Amount > OMNIPAY_MAX_AMOUNT)
            throw new CustomError(705, `Maximum deposit amount for this channel is ${OMNIPAY_MAX_AMOUNT}`, {});
        Amount = Math.round(Amount * 100) / 100;

        const user = await USER.findOne({ UserName });
        if (!user) throw new CustomError(404, "User not found", {});

        const TransactionId = `OP${Date.now()}${randomBytes(3).toString("hex")}`;

        await TRANSACTION.create({
            UserName,
            Amount: Math.round(Amount * 100),
            TransactionId,
            Method: "OmniPay",
            Date: getFormattedDate(),
            Parent: user?.Parent || "",
            Remark: "pending",
            Type: "gateway",
        });

        const res = await createOmnipayPayin({ orderNo: TransactionId, amount: Amount });
        console.log("OmniPay payin:", res);

        // success: code 200, data.payment_url or data.pay_url
        const payUrl = res?.data?.payment_url || res?.data?.pay_url;
        if (res?.code !== 200 || !payUrl) {
            await TRANSACTION.updateOne(
                { TransactionId, Status: 0 },
                { Status: 2, Remark: `gateway error ${res?.code}: ${res?.message || res?.msg}` }
            );
            ErrorReport(new Error(`OmniPay payin create failed: ${JSON.stringify(res)}`));
            throw new CustomError(705, "Payment gateway is unavailable right now, please try another channel.", {});
        }

        return NextResponse.json({
            status: 200,
            message: "redirecting to payment page",
            data: { pay_url: payUrl, order_no: TransactionId },
        });
    } catch (error) {
        console.log(error);
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({
            status: error?.status || 500,
            message: error?.status ? error.message : "something went wrong",
            data: {},
        });
    }
}
