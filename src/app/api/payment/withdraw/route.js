import CustomError from "@/app/helpers/Error";
import { USER, TRANSACTION } from "@/app/modals/modal";
import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { getFormattedDate } from "@/app/helpers/formattedDate";
import { cookies } from "next/headers";
import { connect } from "@/app/modals/dbConfig";
import ErrorReport from "@/app/helpers/ErrorReport";
import { randomBytes } from "crypto";
import {
    JAZPAYS_MAX_AMOUNT,
    JAZPAYS_MIN_AMOUNT,
    createPayout,
    jazpaysConfig,
    queryPayout,
} from "@/app/helpers/jazpays";
import { createRynpayPayout, createRynpayUpiPayout, rynpayConfig, RYNPAY_MIN_AMOUNT, RYNPAY_MAX_AMOUNT } from "@/app/helpers/rynpay";
import { createAstropayPayout, astropayConfig, ASTROPAY_MIN_AMOUNT, ASTROPAY_MAX_AMOUNT } from "@/app/helpers/astropay";
import { createOmnipayPayout, omnipayConfig, OMNIPAY_MIN_AMOUNT, OMNIPAY_MAX_AMOUNT } from "@/app/helpers/omnipay";
import { ADMIN } from "@/app/modals/modal";
const { mongoose } = require("mongoose");

/**
 *
 *   As the name suggest this will handle the withdrawals made by users;
 *
 */
let parent = "";

export async function GET(request){
    console.log('reciving in withdrwal api' , new Date().toDateString());
    return NextResponse.json({
      status: 302,
      message: "Session Expired login again",
    });
  }

export async function POST(request) {
    await connect();
    let Session = await mongoose.startSession();
    await Session.startTransaction();
    let { session, token } = await getCookieData();
    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({
                status: 302,
                message: "Session Expired login again",
            });

        let body = await request.json();
        let { Amount, WithdrawCode } = body;
        const type = body?.isLocalBank ? "localBank" : body?.isUpiBank ? "upi" : "usdt";
        console.log(`[WITHDRAW] user=${UserName} amount=${Amount} type=${type}`);
        if (!(await validateTime()))
            throw new CustomError(
                705,
                "Withdrawals are not available on Saturday and Sunday. Please try again on Monday to Friday."
            );

        if (!Amount) throw new CustomError(705, "Enter a valid amount", {});
        Amount = Number(Amount);

        // Method-aware minimum check (Amount is still in INR here, before ×100)
        if (body?.isLocalBank) {
            if (Amount < 500)
                throw new CustomError(705, "Minimum withdrawal amount is ₹500", {});
        } else if (body?.isUpiBank) {
            if (Amount < 500)
                throw new CustomError(705, "Minimum UPI withdrawal amount is ₹500", {});
            if (Amount > 9000)
                throw new CustomError(705, "Maximum UPI withdrawal amount is ₹9,000", {});
            // UPI only works with RynPay - check admin gateway
            const adminGwDoc = await ADMIN.findOne({}, { "GatewaySettings.PayoutGateway": 1 });
            const payoutGateway = adminGwDoc?.GatewaySettings?.PayoutGateway || "jazpays";
            if (payoutGateway !== "rynpay")
                throw new CustomError(705, "UPI withdrawal is currently unavailable. Please use bank transfer.", {});
        } else {
            // USDT: 50 USDT minimum at 88 INR/USDT
            if (Amount < 50 * 88)
                throw new CustomError(705, "Minimum USDT withdrawal is 50 USDT (₹4,400)", {});
            if (Amount > 100000 * 88)
                throw new CustomError(705, "Maximum USDT withdrawal is 100,000 USDT", {});
        }

        // if (!(await vipVerified(UserName, body?.Amount)))
        //     throw new CustomError(705, "Your vip level is low", {});
        
        Amount = Amount * 100;

        // check if the transaction already exists for today
        let today = new Date(
            new Date().toLocaleString("en-US", {
                timeZone: "Asia/Calcutta",
            })
        );
        // Set to start of day for comparison
        const startOfToday = new Date(today);
        startOfToday.setHours(0, 0, 0, 0);
        const endOfToday = new Date(today);
        endOfToday.setHours(23, 59, 59, 999);
        
        let isTodayWithdrawal = await TRANSACTION.findOne({
            UserName,
            Type: "withdrawal",
            createdAt: {
                $gte: startOfToday,
                $lte: endOfToday
            }
        });
        if (isTodayWithdrawal)
            throw new CustomError(
                705,
                "you have reached withdrawal limit for today",
                {}
            );

        // Check monthly withdrawal limit (4 successful withdrawals per month)
        // Use createdAt for accurate month calculation
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        startOfMonth.setHours(0, 0, 0, 0);
        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        endOfMonth.setHours(23, 59, 59, 999);
        
        const monthlyWithdrawals = await TRANSACTION.countDocuments({
            UserName,
            Type: "withdrawal",
            Status: 1, // Only count successful withdrawals
            createdAt: {
                $gte: startOfMonth,
                $lte: endOfMonth
            }
        });

        if (monthlyWithdrawals >= 4) {
            throw new CustomError(
                705,
                "You have reached the monthly withdrawal limit of 4 successful withdrawals. Please try again next month.",
                {}
            );
        }
        
        if (body?.isLocalBank) {
            let updatedUser = await updateUser(
                UserName,
                Amount,
                Session,
                "LocalBankAdded",
                WithdrawCode
            );

            if (!updatedUser)
                throw new CustomError(705, "Bank not added or error field", {});
        } else if (body?.isUpiBank) {
            let updatedUser = await updateUserUpi(UserName, Amount, Session, WithdrawCode);
            if (!updatedUser)
                throw new CustomError(705, "UPI not added or wrong withdrawal code", {});
        } else {
            let updatedUser = await updateUser(
                UserName,
                Amount,
                Session,
                "UsdtBankAdded",
                WithdrawCode
            );

            if (!updatedUser)
                throw new CustomError(
                    705,
                    "Bank already added or error field",
                    {}
                );
        }
        let TransactionId = await genTransactionID();

        let UserBank = await USER.findOne({ UserName });
        let Bank = body?.isLocalBank
            ? UserBank?.LocalBank
            : body?.isUpiBank
            ? UserBank?.UpiBank
            : UserBank?.UsdtBank;

        const txMethod = body?.isLocalBank
            ? "Local bank transfer"
            : body?.isUpiBank
            ? "UPI transfer"
            : "usdt transfer";

        let isTransCreated = await TRANSACTION.create(
            [
                {
                    UserName: UserName,
                    Amount: Amount,
                    TransactionId: TransactionId,
                    Method: txMethod,
                    Date: getFormattedDate(),
                    Parent: parent,
                    Remark: "pending",
                    Type: "withdrawal",
                    Bank: Bank,
                },
            ],
            { session: Session }
        );
        if (!isTransCreated)
            throw new CustomError(
                500,
                "something went wrong while withdrawal",
                {}
            );
        await Session.commitTransaction();
        console.log(`[WITHDRAW] txn committed txId=${TransactionId} user=${UserName} amount=${Amount}`);

        // already committed — a gateway problem must not fail the user's request
        if (body?.isLocalBank) {
            const adminDoc = await ADMIN.findOne({}, { "GatewaySettings.PayoutGateway": 1 });
            const gateway = adminDoc?.GatewaySettings?.PayoutGateway || "jazpays";
            console.log(`[WITHDRAW] auto-payout via ${gateway} txId=${TransactionId}`);
            await sendAutoPayout(gateway, TransactionId, Amount, Bank).catch(ErrorReport);
        } else if (body?.isUpiBank) {
            console.log(`[WITHDRAW] auto-payout via rynpay-upi txId=${TransactionId}`);
            await sendRynpayUpiPayout(TransactionId, Amount, Bank).catch(ErrorReport);
        }

        return NextResponse.json({
            status: 200,
            message: "Withdrawall is in processing",
            data: {},
        });
    } catch (error) {
        console.log(`[WITHDRAW] error user=${UserName || "unknown"} msg=${error?.message}`);
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        try {
            await Session.abortTransaction();
        } catch (abortErr) {
            ErrorReport(abortErr);
        }
        return NextResponse.json({
            status: error?.code || error?.status || 500,
            message: error?.message || "something went wrong",
            data: {},
        });
    } finally {
        if (Session) {
            try {
                await Session.endSession();
            } catch (endErr) {
                ErrorReport(endErr);
            }
        }
    }
}

async function updateUser(UserName, Amount, Session, Bank, WithdrawCode) {
    await connect();
    try {
        // Withdraw from Profit only - check Profit has enough funds
        // Dynamic withdraw code path based on bank type
        const withdrawCodePath = Bank === 'LocalBankAdded' 
            ? 'LocalBank.WithdrawCode' 
            : 'UsdtBank.WithdrawCode';
        
        let user = await USER.findOneAndUpdate(
            {
                UserName,
                [Bank]: true,
                Balance: { $gte: Number(Amount) },
                [withdrawCodePath]: WithdrawCode
            },
            {
                $inc: {
                    Balance: -Amount,
                    Withdrawal: Amount,
                },
            },
            { session: Session }
        );
        if (!user) throw Error("Insufficient balance or wrong withdrawal code");
        parent = user?.Parent;
        return true;
    } catch (error) {
        console.log(error, Amount, Bank, WithdrawCode, UserName);
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        parent = "";
        throw new CustomError(705, error?.message || "Insufficient balance or wrong withdrawal code");
    }
}

async function vipVerified(UserName, Ammount) {
    await connect();
    let vipMax = [25000, 50000, 75000, 200000, 500000];
    try {
        // here the amount is not multiplied by 100 for  convenience reasons;
        Ammount = Number(Ammount);
        let { VipLevel } = await USER.findOne({ UserName }, { VipLevel: 1 });
        if (Ammount >= 500 && Ammount <= vipMax[VipLevel]) {
            return true;
        }
        throw new Error(
            "Your vip level is " +
                VipLevel +
                " you can withdraw from 500 - " +
                vipMax[VipLevel]
        );
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        throw new Error(error?.message);
    }
}

/**
 *   Sends a local-bank withdrawal to JazPays right away (when JAZPAYS_AUTO_PAYOUT=true).
 *   The user receives the requested amount minus the 10% withdrawal tax, in whole rupees.
 *   Accepted payouts get Method "JazPays payout" and are settled/refunded by
 *   /api/payment/jazpays/payout/notify. If JazPays rejects the request, the withdrawal
 *   stays a normal pending one for the admin to handle as before.
 */
async function sendJazpaysPayout(TransactionId, Amount, Bank) {
    if (!jazpaysConfig().autoPayout) return;

    const payoutRupees = Math.floor((Amount / 100) * 0.9);
    if (payoutRupees < JAZPAYS_MIN_AMOUNT || payoutRupees > JAZPAYS_MAX_AMOUNT) return;

    const markSentToJazpays = (Remark) =>
        TRANSACTION.updateOne(
            { TransactionId, Type: "withdrawal", Status: 0 },
            { Method: "JazPays payout", Remark }
        );
    const markManual = (Remark) =>
        TRANSACTION.updateOne(
            { TransactionId, Type: "withdrawal", Status: 0 },
            { Remark }
        );

    try {
        console.log(`[JAZPAYS-PAYOUT] sending txId=${TransactionId} amount=${payoutRupees}`);
        const res = await createPayout({
            orderNo: TransactionId,
            amount: payoutRupees,
            accountName: Bank?.AccHolderName,
            accountNo: Bank?.AccNumber,
            ifsc: Bank?.Ifsc,
            bankName: Bank?.BankName,
        });
        console.log(`[JAZPAYS-PAYOUT] response txId=${TransactionId}`, JSON.stringify(res));
        if (res?.code === 0) await markSentToJazpays("processing (JazPays)");
        else await markManual(`pending · JazPays rejected ${res?.code}: ${res?.msg}`);
    } catch (error) {
        ErrorReport(error);
        // timeout / network error: JazPays may still have accepted it, so never resend
        // with a new order_no — look the same order_no up instead
        try {
            const q = await queryPayout(TransactionId);
            if (q?.code === 0) await markSentToJazpays("processing (JazPays)");
            else if (q?.code === 1007) await markManual("pending · JazPays request failed");
            else await markSentToJazpays("JazPays status unknown · check JazPays dashboard");
        } catch (queryError) {
            ErrorReport(queryError);
            await markSentToJazpays("JazPays status unknown · check JazPays dashboard");
        }
    }
}

async function updateUserUpi(UserName, Amount, Session, WithdrawCode) {
    await connect();
    try {
        let user = await USER.findOneAndUpdate(
            {
                UserName,
                UpiBankAdded: true,
                Balance: { $gte: Number(Amount) },
                "UpiBank.WithdrawCode": WithdrawCode,
            },
            { $inc: { Balance: -Amount, Withdrawal: Amount } },
            { session: Session }
        );
        if (!user) throw Error("Insufficient balance or wrong withdrawal code");
        parent = user?.Parent;
        return true;
    } catch (error) {
        console.log(error, Amount, "UpiBank", WithdrawCode, UserName);
        parent = "";
        throw new CustomError(705, error?.message || "Insufficient balance or wrong withdrawal code");
    }
}

async function sendRynpayUpiPayout(TransactionId, Amount, Bank) {
    if (!rynpayConfig().userToken) return;
    const payoutRupees = Math.floor((Amount / 100) * 0.88); // 12% fee for UPI
    if (payoutRupees < RYNPAY_MIN_AMOUNT || payoutRupees > RYNPAY_MAX_AMOUNT) {
        console.log(`[RYNPAY-UPI-PAYOUT] skipped txId=${TransactionId} amount=${payoutRupees} (out of range)`);
        return;
    }

    const mark = (Method, Remark) =>
        TRANSACTION.updateOne({ TransactionId, Type: "withdrawal", Status: 0 }, { Method, Remark });

    try {
        console.log(`[RYNPAY-UPI-PAYOUT] sending txId=${TransactionId} amount=${payoutRupees} upi=${Bank?.UpiId}`);
        const res = await createRynpayUpiPayout({
            orderNo:       TransactionId,
            amount:        payoutRupees,
            upiId:         Bank?.UpiId,
            accountHolder: Bank?.AccountHolder,
        });
        console.log(`[RYNPAY-UPI-PAYOUT] response txId=${TransactionId}`, JSON.stringify(res));
        if (res?.status) await mark("RynPay UPI payout", "processing (RynPay UPI)");
        else await mark("UPI transfer", `pending · RynPay UPI rejected: ${res?.message}`);
    } catch (error) {
        console.log(`[RYNPAY-UPI-PAYOUT] error txId=${TransactionId}`, error?.message);
        ErrorReport(error);
        await mark("UPI transfer", "pending · RynPay UPI request failed");
    }
}

async function sendAutoPayout(gateway, TransactionId, Amount, Bank) {
    if (gateway === "rynpay")   return sendRynpayPayout(TransactionId, Amount, Bank);
    if (gateway === "astropay") return sendAstropayPayout(TransactionId, Amount, Bank);
    if (gateway === "omnipay")  return sendOmnipayPayout(TransactionId, Amount, Bank);
    if (gateway === "manual")   return; // admin will handle manually
    return sendJazpaysPayout(TransactionId, Amount, Bank);
}

async function sendRynpayPayout(TransactionId, Amount, Bank) {
    if (!rynpayConfig().userToken) return;
    const payoutRupees = Math.floor((Amount / 100) * 0.9);
    if (payoutRupees < RYNPAY_MIN_AMOUNT || payoutRupees > RYNPAY_MAX_AMOUNT) {
        console.log(`[RYNPAY-PAYOUT] skipped txId=${TransactionId} amount=${payoutRupees} (out of range)`);
        return;
    }

    const mark = (Method, Remark) =>
        TRANSACTION.updateOne({ TransactionId, Type: "withdrawal", Status: 0 }, { Method, Remark });

    try {
        console.log(`[RYNPAY-PAYOUT] sending txId=${TransactionId} amount=${payoutRupees}`);
        const res = await createRynpayPayout({
            orderNo:     TransactionId,
            amount:      payoutRupees,
            accountName: Bank?.AccHolderName,
            accountNo:   Bank?.AccNumber,
            ifsc:        Bank?.Ifsc,
            bankName:    Bank?.BankName,
            branchName:  Bank?.BranchName,
        });
        console.log(`[RYNPAY-PAYOUT] response txId=${TransactionId}`, JSON.stringify(res));
        if (res?.status) await mark("RynPay payout", "processing (RynPay)");
        else await mark("bank", `pending · RynPay rejected: ${res?.message}`);
    } catch (error) {
        console.log(`[RYNPAY-PAYOUT] error txId=${TransactionId}`, error?.message);
        ErrorReport(error);
        await mark("bank", "pending · RynPay request failed");
    }
}

async function sendAstropayPayout(TransactionId, Amount, Bank) {
    if (!astropayConfig().merchantKey) return;
    const payoutRupees = Math.floor((Amount / 100) * 0.9);
    if (payoutRupees < ASTROPAY_MIN_AMOUNT || payoutRupees > ASTROPAY_MAX_AMOUNT) {
        console.log(`[ASTROPAY-PAYOUT] skipped txId=${TransactionId} amount=${payoutRupees} (out of range)`);
        return;
    }

    const mark = (Method, Remark) =>
        TRANSACTION.updateOne({ TransactionId, Type: "withdrawal", Status: 0 }, { Method, Remark });

    try {
        console.log(`[ASTROPAY-PAYOUT] sending txId=${TransactionId} amount=${payoutRupees}`);
        const res = await createAstropayPayout({
            orderId:     TransactionId,
            amount:      payoutRupees,
            accountName: Bank?.AccHolderName,
            accountNo:   Bank?.AccNumber,
            ifsc:        Bank?.Ifsc,
            phone:       "",
        });
        console.log(`[ASTROPAY-PAYOUT] response txId=${TransactionId}`, JSON.stringify(res));
        if (res?.code === 1000) await mark("AstroPay payout", "processing (AstroPay)");
        else await mark("bank", `pending · AstroPay rejected ${res?.code}: ${res?.msg}`);
    } catch (error) {
        console.log(`[ASTROPAY-PAYOUT] error txId=${TransactionId}`, error?.message);
        ErrorReport(error);
        await mark("bank", "pending · AstroPay request failed");
    }
}

async function sendOmnipayPayout(TransactionId, Amount, Bank) {
    if (!omnipayConfig().payoutKey) return;
    const payoutRupees = Math.floor((Amount / 100) * 0.9);
    if (payoutRupees < OMNIPAY_MIN_AMOUNT || payoutRupees > OMNIPAY_MAX_AMOUNT) {
        console.log(`[OMNIPAY-PAYOUT] skipped txId=${TransactionId} amount=${payoutRupees} (out of range)`);
        return;
    }

    const mark = (Method, Remark) =>
        TRANSACTION.updateOne({ TransactionId, Type: "withdrawal", Status: 0 }, { Method, Remark });

    try {
        console.log(`[OMNIPAY-PAYOUT] sending txId=${TransactionId} amount=${payoutRupees}`);
        const res = await createOmnipayPayout({
            orderNo:     TransactionId,
            amount:      payoutRupees,
            accountName: Bank?.AccHolderName,
            accountNo:   Bank?.AccNumber,
            ifsc:        Bank?.Ifsc,
            bankName:    Bank?.BankName,
        });
        console.log(`[OMNIPAY-PAYOUT] response txId=${TransactionId}`, JSON.stringify(res));
        if (res?.code === 200 && res?.success) await mark("OmniPay payout", "processing (OmniPay)");
        else await mark("bank", `pending · OmniPay rejected: ${res?.message || res?.msg}`);
    } catch (error) {
        console.log(`[OMNIPAY-PAYOUT] error txId=${TransactionId}`, error?.message);
        ErrorReport(error);
        await mark("bank", "pending · OmniPay request failed");
    }
}

async function genTransactionID() {
    return randomBytes(15).toString("hex").slice(0, 15);
    // const PART_A = Math.floor(Math.random() * 90000 + 10000).toString();
    // const PART_B = Math.floor(Math.random() * 90000 + 10000).toString();
    // return PART_A + PART_B;
}
async function getCookieData() {
    let token = cookies().get("token")?.value || "";
    let session = cookies().get("session")?.value || "";
    const cookieData = { token, session };
    return new Promise((resolve) =>
        setTimeout(() => {
            resolve(cookieData);
        }, 1000)
    );
}

async function validateTime() {
    const currentDate = new Date(
        new Date().toLocaleString("en-US", {
            timeZone: "Asia/Calcutta",
        })
    );
    const currentDay = Number(currentDate.getDay()); // Sunday is 0, Monday is 1, ..., Saturday is 6

    // Check if it's Saturday (6) or Sunday (0) - withdrawals are off on weekends
    if (currentDay === 0 || currentDay === 6) {
        return false;
    }

    // No time restrictions - withdrawals available 24/7 on weekdays
    return true;
}
