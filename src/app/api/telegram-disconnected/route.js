import { NextResponse } from "next/server";
import { connect } from "@/app/modals/dbConfig";
import { USER, TRANSACTION } from "@/app/modals/modal";

export const dynamic = "force-dynamic";

const TELEGRAM_REWARD = 1000; // ₹10 in paise

function normalizePhone(raw) {
  if (!raw) return "";
  return String(raw).replace(/\D/g, "").slice(-10);
}

async function handle(req) {
  try {
    const phone = normalizePhone(req.nextUrl.searchParams.get("phone_number"));

    if (phone.length !== 10) {
      return NextResponse.json(
        { success: false, msg: "A valid 10-digit phone_number is required" },
        { status: 400 }
      );
    }

    await connect();

    const user = await USER.findOneAndUpdate(
      { TelegramPhone: phone },
      [
        {
          $set: {
            Profit: { $subtract: ["$Profit", TELEGRAM_REWARD] },
            TelegramPhone: {
              $filter: {
                input: "$TelegramPhone",
                cond: { $ne: ["$$this", phone] },
              },
            },
          },
        },
        {
          $set: {
            TelegramVerified: { $gt: [{ $size: "$TelegramPhone" }, 0] },
          },
        },
      ],
      { new: true }
    );

    if (!user) {
      console.log("[telegram-disconnected] no-op", { phone });
      return NextResponse.json({
        success: true,
        msg: "No account is telegram-connected with this number — nothing to reverse",
        deducted: 0,
      });
    }

    const del = await TRANSACTION.deleteMany({
      UserName: user.UserName,
      Type: "telegram",
      TransactionId: { $regex: new RegExp(`_${phone}_`) },
    });

    console.log("[telegram-disconnected] reversed", {
      phone,
      userName: user.UserName,
      deducted: TELEGRAM_REWARD,
      txnsDeleted: del.deletedCount,
      newProfit: user.Profit,
      remainingAccounts: (user.TelegramPhone || []).length,
    });

    return NextResponse.json({
      success: true,
      msg: "Telegram disconnected and bonus reversed",
      phone,
      deducted: TELEGRAM_REWARD / 100,
      txnsDeleted: del.deletedCount,
      newProfit: user.Profit / 100,
      remainingAccounts: (user.TelegramPhone || []).length,
    });
  } catch (error) {
    console.error("[telegram-disconnected] error", error);
    return NextResponse.json(
      { success: false, msg: "Internal error" },
      { status: 500 }
    );
  }
}

export async function GET(req) {
  return handle(req);
}

export async function POST(req) {
  return handle(req);
}
