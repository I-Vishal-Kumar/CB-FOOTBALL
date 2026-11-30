import crypto from "crypto";

const BASE_URL = "https://omnipay.click/functions/v1";

export const OMNIPAY_MIN_AMOUNT = 200;
export const OMNIPAY_MAX_AMOUNT = 50000;

export function omnipayConfig() {
    return {
        merchantId:   process.env.OMNIPAY_MCH_ID      || "",
        apiKey:       process.env.OMNIPAY_MCH_KEY      || "",   // payin signing key
        payoutKey:    process.env.OMNIPAY_MCH_SECRET   || "",   // payout signing key
        appUrl:       (process.env.APP_URL || "https://chelseafootball.online").replace(/\/$/, ""),
        payinEnabled: process.env.OMNIPAY_PAYIN_ENABLED === "true",
    };
}

const md5 = (str) => crypto.createHash("md5").update(str, "utf8").digest("hex");

// Payin sign: MD5(merchant_id + amount + merchant_order_no + API_KEY + callback_url) — lowercase
export function omnipayPayinSign({ merchant_id, amount, merchant_order_no, callback_url }, apiKey) {
    return md5(`${merchant_id}${amount}${merchant_order_no}${apiKey}${callback_url}`);
}

// Payout sign: MD5(account_number + amount + bank_name + callback_url + ifsc + merchant_id + name + transaction_id + PAYOUT_KEY) — lowercase
export function omnipayPayoutSign({ account_number, amount, bank_name, callback_url, ifsc, merchant_id, name, transaction_id }, payoutKey) {
    return md5(`${account_number}${amount}${bank_name}${callback_url}${ifsc}${merchant_id}${name}${transaction_id}${payoutKey}`);
}

// Callback verification — tries multiple callback URL and order field variants because
// OmniPay may or may not echo callback_url back, and payout uses transaction_id not merchant_order_no.
export function omnipayVerifyCallback(p, key) {
    if (!key || !p?.sign) return false;
    const received = String(p.sign).toLowerCase();
    const { appUrl } = omnipayConfig();

    const cbCandidates = [...new Set([
        p.callback_url  || "",
        p.notify_url    || "",
        "",
        `${appUrl}/api/payment/omnipay/payin/notify`,
        `${appUrl}/api/payment/omnipay/payout/notify`,
    ])];

    const orderCandidates = [...new Set([
        p.merchant_order_no || "",
        p.transaction_id    || "",
    ])];

    const amtRaw = p.amount;
    const amtCandidates = [...new Set([
        String(amtRaw ?? ""),
        !isNaN(Number(amtRaw)) ? Number(amtRaw).toFixed(2) : null,
    ].filter(v => v !== null))];

    for (const cbUrl of cbCandidates) {
        for (const orderNo of orderCandidates) {
            for (const amt of amtCandidates) {
                const expected = md5(`${p.merchant_id}${amt}${orderNo}${key}${cbUrl}`);
                const exp = Buffer.from(expected);
                const rcv = Buffer.from(received);
                if (exp.length === rcv.length && crypto.timingSafeEqual(exp, rcv)) return true;
            }
        }
    }
    return false;
}

async function omnipayPost(path, body) {
    const res = await fetch(`${BASE_URL}${path}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
        cache:   "no-store",
        signal:  AbortSignal.timeout(20000),
    });
    return res.json();
}

export function createOmnipayPayin({ orderNo, amount }) {
    const { merchantId, apiKey, appUrl } = omnipayConfig();
    if (!merchantId || !apiKey)
        throw new Error("OmniPay is not configured (merchant ID / API key missing)");

    const callbackUrl = `${appUrl}/api/payment/omnipay/payin/notify`;
    const body = {
        merchant_id:       merchantId,
        amount:            Number(amount).toFixed(2),
        merchant_order_no: orderNo,
        callback_url:      callbackUrl,
        return_url:        `${appUrl}/profile`,
        trade_type:        "INRUPI",
    };
    body.sign = omnipayPayinSign(body, apiKey);
    return omnipayPost("/payin", body);
}

export function createOmnipayPayout({ orderNo, amount, accountName, accountNo, ifsc, bankName }) {
    const { merchantId, payoutKey, appUrl } = omnipayConfig();
    if (!merchantId || !payoutKey)
        throw new Error("OmniPay payout is not configured (merchant ID / payout key missing)");

    const callbackUrl = `${appUrl}/api/payment/omnipay/payout/notify`;
    const body = {
        merchant_id:    merchantId,
        amount:         Number(Math.floor(amount)).toFixed(2),
        transaction_id: orderNo,
        account_number: String(accountNo),
        name:           accountName || "",
        bank_name:      bankName    || "",
        ifsc:           String(ifsc || "").toUpperCase(),
        callback_url:   callbackUrl,
    };
    body.sign = omnipayPayoutSign(body, payoutKey);
    return omnipayPost("/payout", body);
}

export async function readOmnipayCallback(request) {
    const raw = await request.text();
    try { return JSON.parse(raw); } catch { return Object.fromEntries(new URLSearchParams(raw)); }
}
