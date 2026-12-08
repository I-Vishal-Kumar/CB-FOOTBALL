/*
 This api route will handle the match page which consists of all the 
 matches that are ongoing and not started .
 This will also handle the function to place bet's on the matches provided
*/

import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { USER, MATCH, BET } from "@/app/modals/modal";
import { connect } from "@/app/modals/dbConfig";
import mongoose from "mongoose";
import { scheduleMatches } from "@/app/api/matchScheduler/route";
import CustomError from "@/app/helpers/Error";
import { cookies } from "next/headers";
import ErrorReport from "@/app/helpers/ErrorReport";
import { settleFixDeposit } from "@/app/helpers/SettleFixDeposit";
import { getUpcomingMatches } from "@/app/helpers/fetchMatches";
// 200 -> Everything went fine
// 700 -> something went wrong with data sent by the client;
// 703 -> database issue;
// 705 -> server got crashed;

// this function will deal with the user's balance and the 10 match home data which will be fetched from the MATCH modal

const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID;

export async function GET(request) {
    let { session, token } = await getCookieData();
    try {
        let UserName = await isValidUser(token, session);
        if (!UserName)
            throw new CustomError(302, "Session time out login again", {});

        await connect();
        let userData = await USER.findOne({ UserName }, { _id: 0, Balance: 1 });
        if (!userData)
            throw new CustomError(703, "Login again", {});

        // Use DB-cached matches (populated once per day by scheduleMatches / matchScheduler).
        // Only fall back to a live API call when the cache is empty or stale (previous day).
        let matches = await getLiveBets();
        await settleFixDeposit(UserName);

        return NextResponse.json({
            status: 200,
            message: "",
            data: { userData, matches },
        });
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

async function getLiveBets() {
    await connect();
    try {
        let matchDoc = await MATCH.findOne({ _id: MATCH_ID });

        // Parse what's stored
        let parsed = [];
        if (matchDoc?.data) {
            try { parsed = JSON.parse(matchDoc.data); } catch {}
            if (!Array.isArray(parsed)) parsed = [];
        }

        // Check if the stored matches are from today (IST).
        // The match dates are stored in ISO format; check if any match is scheduled for today.
        const nowIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Calcutta" }));
        const todayIST = nowIST.toISOString().slice(0, 10); // "YYYY-MM-DD"

        const hasMatchesToday = parsed.some((m) => {
            if (!m?.StartsAt) return false;
            const mIST = new Date(new Date(m.StartsAt).toLocaleString("en-US", { timeZone: "Asia/Calcutta" }));
            return mIST.toISOString().slice(0, 10) === todayIST;
        });

        // Refresh if no matches for today (stale / empty)
        if (parsed.length === 0 || !hasMatchesToday) {
            console.log("[MATCH] Cache stale or empty — refreshing from API");
            await scheduleMatches();
            matchDoc = await MATCH.findOne({ _id: MATCH_ID });
            if (matchDoc?.data) {
                try { parsed = JSON.parse(matchDoc.data); } catch {}
                if (!Array.isArray(parsed)) parsed = [];
            }
        }

        // Last resort: if DB still empty after refresh, call API directly
        if (parsed.length === 0) {
            console.log("[MATCH] DB still empty after refresh — live API fallback");
            const apiMatches = await getUpcomingMatches(50);
            return apiMatches || [];
        }

        // Filter to only future matches (kickoff > now), then return up to 50
        const future = parsed.filter((m) => m?.StartsAt && new Date(m.StartsAt) > new Date());
        return future.length > 0 ? future : parsed;
    } catch (error) {
        console.error("[MATCH] Error in getLiveBets:", error);
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        try {
            const apiMatches = await getUpcomingMatches(50);
            return apiMatches || [];
        } catch (fallbackError) {
            console.error("[MATCH] Fallback also failed:", fallbackError);
        }
        return [];
    }
}

async function getExtractedMatches(matches) {
    let ExtractedMatches = [];
    // match_date.getTime() - today.getTime() < 5 * 60 * 1000
    for (let match of matches) {
        let today = new Date(
            new Date().toLocaleString("en-US", {
                timeZone: "Asia/Calcutta",
            })
        );
        let match_date = new Date(
            new Date(match?.StartsAt).toLocaleString("en-US", {
                timeZone: "Asia/Calcutta",
            })
        );
        if (match_date.getTime() - today.getTime() < 6 * 60 * 1000) continue;

        // Extract hours from the match start time
        let matchHour = match_date.getHours();

        // Check if the match starts between 5 PM and 11 PM
        if (matchHour >= 17 && matchHour < 23) {
            ExtractedMatches.push(match);
        }
    }
    return ExtractedMatches;
}

// this function will handle functionality of bet placement;
export async function POST(request) {
    let { token, session } = await getCookieData();
    await connect();
    const Session = await mongoose.startSession();
    await Session.startTransaction();
    try {
        let UserName = await isValidUser(token, session);
        if (!UserName)
            throw new CustomError(302, "Session time out login again ", {});

        let {
            Team_a,
            Team_b,
            StakeId,
            LeagueName,
            Team_a_logo,
            Team_b_logo,
            StartsAt,
            Score_a,
            Score_b,
            Percentage,
            BetAmount,
        } = await request.json();

        if (
            !Team_a ||
            !Team_b ||
            !StakeId ||
            !LeagueName ||
            !Team_a_logo ||
            !Team_b_logo ||
            !StartsAt ||
            (!Score_a && Score_a !== 0) ||
            (!Score_b && Score_b !== 0) ||
            !Percentage ||
            !BetAmount
        )
            throw new CustomError(700, "please fill all the details", {});

        // Ensure StakeId is a number (convert string to number if needed)
        StakeId = typeof StakeId === 'string' ? parseInt(StakeId.replace(/\D/g, '')) : Number(StakeId);
        if (isNaN(StakeId) || StakeId <= 0) {
            throw new CustomError(700, "Invalid StakeId format", {});
        }

        // check for existing bet on this match
        const isBetExists = await BET.findOne({
            UserName,
            StakeId,
        });
        if (isBetExists)
            throw new CustomError(
                409,
                "You have already placed a bet on this match checkout your stakes .",
                {}
            );

        // Server-side match time guard — reject bets on matches that have started
        // or are within 5 minutes of kick-off (matches the client-side check)
        const kickoff = new Date(StartsAt);
        const nowUtc = new Date();
        const minsToKickoff = (kickoff - nowUtc) / 60000;
        if (minsToKickoff < 5) {
            throw new CustomError(705, "Betting is closed — this match has already started or is about to begin.");
        }

        if (BetAmount < 200) {
            throw new CustomError(
                705,
                "minimum bet amount is 200 , kindly recharge or increase the bet amount."
            );
        }
        BetAmount = Math.floor(BetAmount) * 100;

        let user_updated = await USER.findOneAndUpdate(
            {
                UserName,
                Balance: { $gte: parseFloat(BetAmount) },
            },
            {
                $inc: {
                    Balance: -parseFloat(BetAmount),
                },
            },
            { new: true, session: Session }
        );
        if (!user_updated)
            throw new CustomError(
                703,
                " You don't have enough balance please recharge"
            );

        const newBet = await BET.create(
            [
                {
                    StakeId,
                    Team_a,
                    Team_b,
                    BetAmount: BetAmount,
                    LeagueName,
                    StartsAt,
                    Team_a_logo,
                    Team_b_logo,
                    Score_a,
                    Score_b,
                    Percentage,
                    Parent: user_updated?.Parent,
                    UserName,
                    InvitationCode: user_updated?.InvitationCode,
                    Remark: "Pending",
                },
            ],
            { session: Session }
        );
        if (!newBet) throw new CustomError(500, "Failed to create bets");
        await Session.commitTransaction();
        return NextResponse.json({ status: 200, message: "bet placed" });
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        try {
            await Session.abortTransaction();
        } catch (abortErr) {
            ErrorReport(abortErr);
        }
        return NextResponse.json({
            status: error?.status || error?.code || 500,
            message: error?.message || "something went wrong",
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
