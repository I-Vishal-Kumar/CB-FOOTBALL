import CustomError from "@/app/helpers/Error";
import ErrorReport from "@/app/helpers/ErrorReport";
import { isValidUser } from "@/app/helpers/auth";
import { getFormattedDate } from "@/app/helpers/formattedDate";
import {
    TOPPAY_MAX_AMOUNT,
    TOPPAY_MIN_AMOUNT,
    createToppayPayin,
    toppayConfig,
} from "@/app/helpers/toppay";
import { connect } from "@/app/modals/dbConfig";
import { ADMIN, TRANSACTION, USER } from "@/app/modals/modal";
import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request) {
    await connect();
    const token   = cookies().get("token")?.value   || "";
    const session = cookies().get("session")?.value || "";

    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session Expired login again" });

        const adminDoc  = await ADMIN.findOne({});
        const dbEnabled = adminDoc?.GatewaySettings?.ToppayPayin !== false;
        if (!toppayConfig().payinEnabled || !dbEnabled)
            throw new CustomError(705, "This payment channel is currently unavailable, please use another channel.", {});

        let { Amount } = await request.json();
        Amount = Number(Amount);

        if (!Number.isFinite(Amount) || Amount <= 0)
            throw new CustomError(705, "Enter a valid amount", {});
        if (Amount < TOPPAY_MIN_AMOUNT)
            throw new CustomError(705, `Minimum deposit amount is ₹${TOPPAY_MIN_AMOUNT}`, {});
        if (Amount > TOPPAY_MAX_AMOUNT)
            throw new CustomError(705, `Maximum deposit amount for this channel is ₹${TOPPAY_MAX_AMOUNT}`, {});
        // TopPay collection orders do not accept decimals, so the order must be
        // whole rupees — otherwise we would bill a different amount than we record
        if (!Number.isInteger(Amount))
            throw new CustomError(705, "This channel accepts whole rupees only, please remove the paise", {});

        const user = await USER.findOne({ UserName });
        if (!user) throw new CustomError(404, "User not found", {});

        const TransactionId = `TP${Date.now()}${randomBytes(3).toString("hex")}`;

        await TRANSACTION.create({
            UserName,
            Amount:        Math.round(Amount * 100),
            TransactionId,
            Method:        "TopPay",
            Date:          getFormattedDate(),
            Parent:        user?.Parent || "",
            Remark:        "pending",
            Type:          "gateway",
        });

        const res = await createToppayPayin({ orderNum: TransactionId, amount: Amount });

        if (Number(res?.code) !== 0 || !res?.data?.payUrl) {
            await TRANSACTION.updateOne(
                { TransactionId, Status: 0 },
                { Status: 2, Remark: `gateway error: ${res?.message || JSON.stringify(res)}` }
            );
            ErrorReport(new Error(`TopPay payin create failed: ${JSON.stringify(res)}`));
            throw new CustomError(705, "Payment gateway is unavailable right now, please try another channel.", {});
        }

        const d = res.data;
        return NextResponse.json({
            status:  200,
            message: "order created",
            data: {
                pay_url:       d.payUrl,
                order_no:      TransactionId,
                plat_order_no: d.platOrderNum || "",
                amount:        Amount,
                // TopPay varies the paise so it can tell concurrent payments to
                // the same VPA apart, so the figure the UPI app asks for is not
                // the order amount. Show the payer what they will actually be
                // charged, taken from the intent itself.
                pay_amount:    (() => {
                    const m = String(d.upiQrCode || "").match(/[?&]am=([0-9.]+)/);
                    return m ? m[1] : String(Amount);
                })(),
                // Deep links, so the app can hand off straight to a payment app.
                // Note TopPay's `upi` field is a bare VPA (9142634869-3@axl),
                // NOT a link — the real upi:// intent lives in `upiQrCode`.
                // `gpay` comes back null on some orders, so nothing is assumed.
                upi_link: d.upiQrCode || "",
                upi_vpa:  d.upi       || "",
                gpay:     d.gpay      || "",
                phonepe:  d.phonepe   || "",
                paytm:    d.paytm     || "",
            },
        });
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({
            status:  error?.status || 500,
            message: error?.status ? error.message : "something went wrong",
            data:    {},
        });
    }
}
