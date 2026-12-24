import { NextResponse } from "next/server";
import { connect } from "@/app/modals/dbConfig";
import { ADMIN } from "@/app/modals/modal";

async function getBotUrl() {
  await connect();
  const doc = await ADMIN.findOne({}, { "GatewaySettings.TelegramBotUrl": 1 });
  const url = doc?.GatewaySettings?.TelegramBotUrl || process.env.TELEGRAM_BOT_URL;
  if (!url) throw new Error("Telegram Bot URL is not configured");
  return url.replace(/\/$/, "");
}

export async function GET(req) {
  const phone = req.nextUrl.searchParams.get("phone");
  if (!phone) {
    return NextResponse.json(
      { error: "phone query param required" },
      { status: 400 }
    );
  }
  try {
    const botUrl = await getBotUrl();
    const res = await fetch(`${botUrl}/session/${encodeURIComponent(phone)}`);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { action, ...rest } = body;

    const endpointMap = {
      login: "/login",
      verify: "/verify",
      verify_2fa: "/verify_2fa",
    };

    const endpoint = endpointMap[action];
    if (!endpoint) {
      return NextResponse.json({ error: "invalid action" }, { status: 400 });
    }

    const botUrl = await getBotUrl();
    const res = await fetch(`${botUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rest),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
