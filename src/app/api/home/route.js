import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { USER } from "@/app/modals/modal";
import { connect } from "@/app/modals/dbConfig";
import CustomError from "@/app/helpers/Error";
import { cookies } from "next/headers";
import ErrorReport from "@/app/helpers/ErrorReport";
import { settleFixDeposit } from "@/app/helpers/SettleFixDeposit";
import { getStoredMatches } from "@/app/helpers/matchStore";
// 200 -> Everything went fine
// 700 -> something went wrong with data sent by the client;
// 703 -> database issue;
// 705 -> server got crashed;

// this function will deal with the user's balance and the 10 match home data which will be fetched from the MATCH modal

export async function GET(request) {
    const { session, token } = await getCookieData();
    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({
                status: 302,
                message: "Session Expired login again",
            });

        await connect();
        let userData = await USER.findOne({ UserName }, { _id: 0, Balance: 1 });
        if (!userData) throw new CustomError(703, "Login again", {});

        const [matches] = await Promise.all([
            getStoredMatches(20),
            settleFixDeposit(UserName),
        ]);

        // no-store: the payload carries the user's balance, so it must never sit
        // in a shared cache, and the fixture list goes stale as matches kick off.
        return NextResponse.json(
            {
                status: 200,
                message: "",
                data: { userData, matches },
            },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        return NextResponse.json({
            status: error?.status || error?.code || 500,
            message: error?.message || "something went wrong",
        });
    }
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