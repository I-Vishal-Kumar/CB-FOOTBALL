"use server";
import ErrorReport from "@/app/helpers/ErrorReport";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";

export async function updateTransaction(prevState, formData) {
    try {
        let data = {
            prevTransactionId: formData.get("prevTransactionId"),
            TransactionId: formData.get("RefrenceNo"),
            UserName: formData.get("UserName"),
            Amount: Number(formData.get("Amount")) * 100,
            Remark: formData.get("Remark"),
        };

        // JazPays payouts are settled or refunded by their callback — editing them here
        // could pay the user twice or refund a payout that still goes through
        if (!formData.get("stat_0")) {
            await connect();
            const sentToJazpays = await TRANSACTION.exists({
                TransactionId: data.prevTransactionId,
                Type: "withdrawal",
                Method: "JazPays payout",
                Status: 0,
            });
            if (sentToJazpays)
                return {
                    message:
                        "This withdrawal is being paid by JazPays and will update automatically.",
                };
        }

        if (formData.get("stat_0")) {
            //its in pending state;
        } else if (formData.get("stat_1")) {
            // confirm the deposit
            let res = await settleWithdraw(data);
            if (res === "done") {
                revalidatePath("/sdkfjslkdf/withdraw");
                return {
                    message: "done",
                };
            } else {
                return {
                    message: res,
                };
            }
        } else if (formData.get("stat_2")) {
            // cancel the deposit
            let res = await cancelWithdraw(data);
            if (res === "done") {
                revalidatePath("/sdkfjslkdf/withdraw");
                return {
                    message: "done",
                };
            } else {
                return {
                    message: res,
                };
            }
        }
    } catch (error) {
        console.log(error);
    }
}

async function settleWithdraw(data) {
    await connect();
    let Session = null;
    let transactionStarted = false;
    try {
        Session = await mongoose.startSession();
        await Session.startTransaction();
        transactionStarted = true;
        let isWithdrawUpdated = await TRANSACTION.findOneAndUpdate(
            {
                UserName: data?.UserName,
                Type: "withdrawal",
                TransactionId: data?.prevTransactionId,
            },
            {
                Amount: data?.Amount,
                Status: 1,
                Remark: data?.Remark,
                TransactionId: data?.TransactionId,
            },
            { session: Session }
        );
        if (isWithdrawUpdated) {
            await Session.commitTransaction();
            return "done";
        } else {
            throw Error("error while seettling withdrawal");
        }
    } catch (error) {
        if (transactionStarted && Session) {
            try {
                await Session.abortTransaction();
            } catch (abortErr) {
                ErrorReport(abortErr);
            }
        }
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        return error?.message || "somethign went wrong";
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

async function cancelWithdraw(data) {
    await connect();
    let Session = null;
    let transactionStarted = false;
    try {
        Session = await mongoose.startSession();
        await Session.startTransaction();
        transactionStarted = true;
        let isUpdatedTransaction = await TRANSACTION.findOneAndUpdate(
            {
                UserName: data?.UserName,
                TransactionId: data?.prevTransactionId,
            },
            {
                Status: 2,
                Remark: data?.Remark,
                TransactionId: data?.TransactionId,
            },
            { session: Session }
        );
        let isUserUpdated = await USER.findOneAndUpdate(
            { UserName: data?.UserName },
            {
                $inc: {
                    Balance: data?.Amount,
                    Withdrawal: -data?.Amount,
                },
            },
            { session: Session }
        );
        if (isUpdatedTransaction && isUserUpdated) {
            await Session.commitTransaction();
            return "done";
        } else {
            throw Error("error while canceling the transaction");
        }
    } catch (error) {
        if (transactionStarted && Session) {
            try {
                await Session.abortTransaction();
            } catch (abortErr) {
                ErrorReport(abortErr);
            }
        }
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        return error?.message || "something went wrong";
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
