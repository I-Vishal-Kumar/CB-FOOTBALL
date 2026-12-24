/**
 * TopPay (India) gateway client — server only.
 *
 * Docs: https://india-apidoc.toppay.asia/en/india/
 *   create  POST https://india-openapi.toppay.asia/pay/newOrder
 *   query   POST https://india-openapi.toppay.asia/pay/get
 *   utr     POST https://india-openapi.toppay.asia/pay/supplementOrder
 *
 * TopPay is a UPI collection channel: the create response hands back a hosted
 * cashier URL plus ready-made UPI deep links (generic upi://, GPay, PhonePe,
 * Paytm), which is what the recharge sheet offers the user.
 *
 * The "signature" is NOT a hash. TopPay RSA-encrypts the canonical parameter
 * string with the MERCHANT PRIVATE key and base64s the result; the platform
 * verifies by decrypting with our public key. Callbacks come the other way
 * round — decrypt with the PLATFORM public key and compare to the rebuilt
 * string. RSA/ECB/PKCS1Padding, processed in blocks.
 */

import crypto from "crypto";

const BASE_URL = "https://india-openapi.toppay.asia";

// 2048-bit key: 256-byte cipher blocks, 245-byte plaintext blocks (256 - 11 PKCS#1 v1.5 overhead)
const PLAIN_BLOCK  = 245;
const CIPHER_BLOCK = 256;

export const TOPPAY_MIN_AMOUNT = 200;
export const TOPPAY_MAX_AMOUNT = 50000;

/** TopPay order states, from the callback and query docs. */
export const TOPPAY_STATUS = { CREATED: 10, PROCESSING: 20, SUCCESS: 30, FAILURE: 40 };

export function toppayConfig() {
    return {
        merchantCode: process.env.TOPPAY_MERCHANT_CODE || "",
        privateKey:   process.env.TOPPAY_PRIVATE_KEY || "",
        publicKey:    process.env.TOPPAY_PLATFORM_PUBLIC_KEY || "",
        appUrl:       (process.env.APP_URL || "https://chelseafootball.online").replace(/\/$/, ""),
        payinEnabled: process.env.TOPPAY_PAYIN_ENABLED === "true",
    };
}

/**
 * TopPay hands out bare base64 keys (PKCS8 / X.509). Node needs PEM, so wrap
 * them if they are not already wrapped. Also tolerates \n escaped in env files.
 */
function toPem(key, label) {
    const raw = String(key || "").trim().replace(/\\n/g, "\n");
    if (!raw) throw new Error(`TopPay ${label} key is not configured`);
    if (raw.includes("-----BEGIN")) return raw;
    const body = raw.replace(/\s+/g, "").match(/.{1,64}/g)?.join("\n") || "";
    const header = label === "private" ? "PRIVATE KEY" : "PUBLIC KEY";
    return `-----BEGIN ${header}-----\n${body}\n-----END ${header}-----`;
}

/**
 * Canonical string to sign: every param except `sign`, with null, empty and
 * whitespace-only values dropped, keys sorted ascending, joined as k=v with &.
 */
export function buildSignSource(params) {
    return Object.keys(params)
        .filter((k) => k !== "sign")
        .filter((k) => {
            const v = params[k];
            return v !== null && v !== undefined && String(v).trim() !== "";
        })
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&");
}

/** RSA-private-encrypt the canonical string, block by block, base64 the result. */
export function signToppay(params, privateKeyOverride) {
    const pem = toPem(privateKeyOverride ?? toppayConfig().privateKey, "private");
    const source = Buffer.from(buildSignSource(params), "utf8");

    const blocks = [];
    for (let i = 0; i < source.length; i += PLAIN_BLOCK) {
        blocks.push(
            crypto.privateEncrypt(
                { key: pem, padding: crypto.constants.RSA_PKCS1_PADDING },
                source.subarray(i, i + PLAIN_BLOCK)
            )
        );
    }
    return Buffer.concat(blocks).toString("base64");
}

/**
 * Verify a callback: decrypt `sign` with the platform public key and compare
 * against the canonical string rebuilt from the other params.
 * Returns false rather than throwing — a bad signature is not an exception.
 */
export function verifyToppaySign(params, publicKeyOverride) {
    try {
        const pem = toPem(publicKeyOverride ?? toppayConfig().publicKey, "public");
        const cipher = Buffer.from(String(params?.sign || ""), "base64");
        if (!cipher.length || cipher.length % CIPHER_BLOCK !== 0) return false;

        const blocks = [];
        for (let i = 0; i < cipher.length; i += CIPHER_BLOCK) {
            blocks.push(
                crypto.publicDecrypt(
                    { key: pem, padding: crypto.constants.RSA_PKCS1_PADDING },
                    cipher.subarray(i, i + CIPHER_BLOCK)
                )
            );
        }

        const decrypted = Buffer.concat(blocks);
        const expected  = Buffer.from(buildSignSource(params), "utf8");
        return decrypted.length === expected.length && crypto.timingSafeEqual(decrypted, expected);
    } catch {
        return false;
    }
}

async function postJson(path, payload) {
    const res = await fetch(`${BASE_URL}${path}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(payload),
        cache:   "no-store",
        signal:  AbortSignal.timeout(20000),
    });
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch {
        return { code: -1, message: `non-JSON response (${res.status}): ${text.slice(0, 300)}` };
    }
}

/**
 * Create a collection order.
 * orderAmount is in WHOLE RUPEES — the docs say collect orders do not accept decimals.
 */
export async function createToppayPayin({ orderNum, amount }) {
    const { merchantCode, appUrl } = toppayConfig();
    if (!merchantCode) throw new Error("TopPay merchant code is not configured");

    const params = {
        merchantCode,
        orderNum,
        orderAmount: String(Math.round(Number(amount))),
        callback:    `${appUrl}/api/payment/toppay/payin/notify`,
        redirectUrl: `${appUrl}/profile`,
        timestamp:   String(Math.floor(Date.now() / 1000)),
    };

    return postJson("/pay/newOrder", { ...params, sign: signToppay(params) });
}

/** Query an order's current state — used to reconcile when a callback never lands. */
export async function queryToppayOrder(orderNum) {
    const { merchantCode } = toppayConfig();
    if (!merchantCode) throw new Error("TopPay merchant code is not configured");

    const params = {
        merchantCode,
        orderNum,
        timestamp: String(Math.floor(Date.now() / 1000)),
    };

    return postJson("/pay/get", { ...params, sign: signToppay(params) });
}

/** Attach a UTR to an order the payer completed without one being captured. */
export async function supplementToppayUtr({ orderNum, utr }) {
    const { merchantCode } = toppayConfig();
    if (!merchantCode) throw new Error("TopPay merchant code is not configured");

    const params = {
        merchantCode,
        orderNum,
        utr,
        timestamp: String(Math.floor(Date.now() / 1000)),
    };

    return postJson("/pay/supplementOrder", { ...params, sign: signToppay(params) });
}

/** The docs do not state the callback Content-Type, so accept JSON or form-encoded. */
export async function readToppayCallback(request) {
    const contentType = request.headers.get("content-type") || "";
    const raw = await request.text();
    try {
        if (contentType.includes("application/json")) return JSON.parse(raw);
        if (contentType.includes("form-urlencoded")) return Object.fromEntries(new URLSearchParams(raw));
        return JSON.parse(raw);
    } catch {
        return Object.fromEntries(new URLSearchParams(raw));
    }
}
