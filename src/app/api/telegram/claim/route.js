import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isValidUser } from "@/app/helpers/auth";
import { connect } from "@/app/modals/dbConfig";
import { USER, TRANSACTION } from "@/app/modals/modal";

const TELEGRAM_REWARD = 1000; // ₹10 in paise

function normalizePhone(raw) {
  if (!raw) return "";
  return raw.replace(/\D/g, "").slice(-10);
}

export async function POST(request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;
    const session = cookieStore.get("session")?.value;

    const UserName = await isValidUser(token, session);
    if (!UserName) {
      return NextResponse.json({
        success: false,
        status: 302,
        message: "Session Expired login again",
      });
    }

    const body = await request.json();
    const tgPhone = normalizePhone(body.telegramPhone);
    if (tgPhone.length !== 10) {
      return NextResponse.json({
        success: false,
        message: "Invalid Telegram phone number",
      });
    }

    await connect();
    const user = await USER.findOne({ UserName });
    if (!user) {
      return NextResponse.json({
        success: false,
        status: 302,
        message: "User not found",
      });
    }

    if ((user.TelegramPhone || []).includes(tgPhone)) {
      return NextResponse.json({
        success: false,
        message: "You've already claimed the bonus with this Telegram number",
      });
    }

    const linkedElsewhere = await USER.findOne({
      TelegramPhone: tgPhone,
      _id: { $ne: user._id },
    }).select("_id");
    if (linkedElsewhere) {
      return NextResponse.json({
        success: false,
        message: "This Telegram number is already linked to another account",
      });
    }

    const updated = await USER.findOneAndUpdate(
      { _id: user._id, TelegramPhone: { $ne: tgPhone } },
      {
        $inc: { Profit: TELEGRAM_REWARD },
        $addToSet: { TelegramPhone: tgPhone },
        $set: { TelegramVerified: true },
      },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({
        success: false,
        message: "You've already claimed the bonus with this Telegram number",
      });
    }

    const now = new Date();
    const dateStr = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`;

    await TRANSACTION.create({
      UserName,
      Amount: TELEGRAM_REWARD,
      TransactionId: `TG_${Date.now()}_${tgPhone}_${user.InvitationCode}`,
      Method: "TELEGRAM_VERIFY",
      Status: 1,
      Remark: `Telegram account verification reward (${tgPhone})`,
      Date: dateStr,
      Type: "telegram",
      From: "system",
    });

    return NextResponse.json({
      success: true,
      message: `₹${TELEGRAM_REWARD / 100} credited to your account!`,
      data: { amount: TELEGRAM_REWARD / 100, newBalance: updated.Profit / 100 },
    });
  } catch (error) {
    console.error("[telegram/claim] Error:", error);
    return NextResponse.json({
      success: false,
      message: "Failed to claim reward",
    });
  }
}
