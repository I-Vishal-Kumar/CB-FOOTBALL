/**
 * RynPay gateway client (server only)
 * Pay-in:  form-urlencoded POST to /api/create-order
 * Pay-out: JSON POST to /api/create_payout
 */

const BASE_URL = "https://rynpp.com";

export const RYNPAY_MIN_AMOUNT = 100;
export const RYNPAY_MAX_AMOUNT = 50000;

export function rynpayConfig() {
    return {
        userToken:    process.env.RYNPAY_USER_TOKEN || "",
        appUrl:       (process.env.APP_URL || "https://chelseafootball.online").replace(/\/$/, ""),
        payinEnabled: process.env.RYNPAY_PAYIN_ENABLED === "true",
    };
}

export async function createRynpayPayin({ orderNo, amount, customerMobile }) {
    const { userToken, appUrl } = rynpayConfig();
    if (!userToken) throw new Error("RynPay user token not configured");

    const params = new URLSearchParams({
        user_token:      userToken,
        amount:          String(amount),
        order_id:        orderNo,
        customer_mobile: customerMobile || "9999999999",
        redirect_url:    `${appUrl}/profile`,
        remark1:         "deposit",
    });

    const res = await fetch(`${BASE_URL}/api/create-order`, {
        method:  "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body:    params.toString(),
        cache:   "no-store",
        signal:  AbortSignal.timeout(20000),
    });
    return res.json();
}

export async function createRynpayPayout({ orderNo, amount, accountName, accountNo, ifsc, bankName, branchName }) {
    const { userToken, appUrl } = rynpayConfig();
    if (!userToken) throw new Error("RynPay user token not configured");

    const body = {
        user_token:      userToken,
        payout_order_id: orderNo,
        amount:          Number(amount),
        withdraw_type:   "bank",
        redirect_url:    `${appUrl}/api/payment/rynpay/payout/notify`,
        account_holder:  accountName || "",
        account_number:  String(accountNo || ""),
        ifsc_code:       String(ifsc || "").toUpperCase(),
        bank_name:       bankName || "",
        branch_name:     branchName || "",
        remark1:         "withdrawal",
    };

    const res = await fetch(`${BASE_URL}/api/create_payout`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
        cache:   "no-store",
        signal:  AbortSignal.timeout(20000),
    });
    return res.json();
}

export async function createRynpayUpiPayout({ orderNo, amount, upiId, accountHolder }) {
    const { userToken, appUrl } = rynpayConfig();
    if (!userToken) throw new Error("RynPay user token not configured");

    const body = {
        user_token:      userToken,
        payout_order_id: orderNo,
        amount:          Number(amount),
        withdraw_type:   "upi",
        redirect_url:    `${appUrl}/api/payment/rynpay/payout/notify`,
        upi_id:          upiId || "",
        account_holder:  accountHolder || "",
        remark1:         "withdrawal",
    };

    const res = await fetch(`${BASE_URL}/api/create_payout`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
        cache:   "no-store",
        signal:  AbortSignal.timeout(20000),
    });
    return res.json();
}

export async function readRynpayCallback(request) {
    const contentType = request.headers.get("content-type") || "";
    const raw = await request.text();
    try {
        if (contentType.includes("application/json")) return JSON.parse(raw);
        return Object.fromEntries(new URLSearchParams(raw));
    } catch {
        return Object.fromEntries(new URLSearchParams(raw));
    }
}
