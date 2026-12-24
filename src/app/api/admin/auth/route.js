import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { generateToken } from "@/app/helpers/auth";

export async function POST(request) {
    try {
        const { password } = await request.json();
        const expected = process.env.ADMIN_PASSWORD;

        if (!expected)
            return NextResponse.json({ status: 500, message: "Admin password is not configured" });

        if (!password || password !== expected)
            return NextResponse.json({ status: 401, message: "Wrong password" });

        const token = await generateToken({ admin: true });
        cookies().set("admin_token", token, {
            httpOnly: true,
            secure: process.env.COOKIE_SECURE !== "false",
            sameSite: "lax",
            path: "/",
            maxAge: 60 * 60 * 24,
        });

        return NextResponse.json({ status: 200, message: "ok" });
    } catch (error) {
        return NextResponse.json({ status: 500, message: "something went wrong" });
    }
}

export async function DELETE() {
    cookies().delete("admin_token");
    return NextResponse.json({ status: 200, message: "signed out" });
}
