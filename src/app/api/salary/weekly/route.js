import ErrorReport from "@/app/helpers/ErrorReport";
import { isValidUser } from "@/app/helpers/auth";
import { getFormattedDate } from "@/app/helpers/formattedDate";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import mongoose from "mongoose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

const CYCLE_MS = 7 * 24 * 60 * 60 * 1000;

// Global cycle base: 3 Dec 2026 00:00:00 IST = 2 Dec 2026 18:30:00 UTC
const BASE_DATE = new Date("2026-12-02T18:30:00.000Z");

// salary in paise (×100)
const TIERS = [
    { members: 15,  salary: 150000   }, // ₹1,500
    { members: 25,  salary: 250000   }, // ₹2,500
    { members: 50,  salary: 500000   }, // ₹5,000
    { members: 100, salary: 1200000  }, // ₹12,000
    { members: 200, salary: 2500000  }, // ₹25,000
    { members: 300, salary: 5000000  }, // ₹50,000
    { members: 500, salary: 12000000 }, // ₹1,20,000
];

function getCurrentCycle() {
    const now = new Date();
    const elapsed = now - BASE_DATE;

    if (elapsed < 0) {
        // Cycle hasn't opened yet
        const msUntilStart = BASE_DATE - now;
        return {
            started:     false,
            cycleNumber: -1,
            cycleStart:  BASE_DATE,
            cycleEnd:    new Date(BASE_DATE.getTime() + CYCLE_MS),
            daysLeft:    0,
            daysElapsed: 0,
            msUntilStart,
        };
    }

    const cycleNumber = Math.floor(elapsed / CYCLE_MS);
    const cycleStart  = new Date(BASE_DATE.getTime() + cycleNumber * CYCLE_MS);
    const cycleEnd    = new Date(cycleStart.getTime() + CYCLE_MS);
    const msInCycle   = now - cycleStart;
    const daysElapsed = Math.floor(msInCycle / (24 * 60 * 60 * 1000));
    const daysLeft    = Math.max(1, Math.ceil((cycleEnd - now) / (24 * 60 * 60 * 1000)));

    return { started: true, cycleNumber, cycleStart, cycleEnd, daysLeft, daysElapsed };
}

// Returns the paid tiers for the current cycle (empty if user's stored cycle doesn't match)
function getPaidTiersForCycle(user, cycle) {
    if (!user.WeeklySalaryCycleStart || !cycle.started) return [];
    const stored = new Date(user.WeeklySalaryCycleStart).getTime();
    const current = cycle.cycleStart.getTime();
    return Math.abs(stored - current) < 2000 ? (user.WeeklySalaryPaidTiers || []) : [];
}

async function getActiveDownlineCount(userName, since, until) {
    const dateCond = [
        { $eq: ["$$m.FirstDeposit", false] },
        { $gte: ["$$m.FirstDepositDate", since] },
    ];
    if (until) dateCond.push({ $lt: ["$$m.FirstDepositDate", until] });

    const result = await USER.aggregate([
        { $match: { UserName: userName } },
        {
            $graphLookup: {
                from: "users",
                startWith: "$InvitationCode",
                connectFromField: "InvitationCode",
                connectToField: "ParentInv",
                as: "downline",
                maxDepth: 5,
            },
        },
        {
            $project: {
                activeCount: {
                    $size: {
                        $filter: {
                            input: "$downline",
                            as: "m",
                            cond: { $and: dateCond },
                        },
                    },
                },
            },
        },
    ]);
    return result?.[0]?.activeCount ?? 0;
}

// GET /api/salary/weekly
export async function GET() {
    await connect();
    const token   = cookies().get("token")?.value   || "";
    const session = cookies().get("session")?.value || "";

    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session expired, login again" });

        const user = await USER.findOne({ UserName });
        if (!user)
            return NextResponse.json({ status: 404, message: "User not found" });

        const cycle     = getCurrentCycle();
        const paidTiers = getPaidTiersForCycle(user, cycle);

        if (!cycle.started) {
            return NextResponse.json({
                status: 200,
                data: {
                    started:        false,
                    cycleStart:     cycle.cycleStart,
                    daysLeft:       0,
                    daysElapsed:    0,
                    activeCount:    0,
                    tiers:          TIERS.map((t) => ({ members: t.members, salary: t.salary / 100, eligible: false, paid: false })),
                    totalClaimable: 0,
                },
            });
        }

        // Display count: only members recruited in the CURRENT cycle (resets each cycle)
        const activeCount = await getActiveDownlineCount(UserName, cycle.cycleStart, cycle.cycleEnd);

        // Band salary: highest qualifying tier only (not accumulated)
        const bandTier = [...TIERS].reverse().find((t) => activeCount >= t.members) || null;

        // Claimable from previous completed cycle (after midnight end of day 7)
        // Only counts members recruited DURING that cycle, not cumulative
        let totalClaimable = 0;
        if (cycle.cycleNumber > 0) {
            const prevCycleStart = new Date(BASE_DATE.getTime() + (cycle.cycleNumber - 1) * CYCLE_MS);
            const prevCycleEnd = cycle.cycleStart;
            const prevPaid = getPaidTiersForCycle(user, { started: true, cycleStart: prevCycleStart });
            if (prevPaid.length === 0) {
                const prevCount = await getActiveDownlineCount(UserName, prevCycleStart, prevCycleEnd);
                const prevBand = [...TIERS].reverse().find((t) => prevCount >= t.members) || null;
                if (prevBand) totalClaimable = prevBand.salary / 100;
            }
        }

        const tiers = TIERS.map((t) => ({
            members:  t.members,
            salary:   t.salary / 100,
            isBand:   bandTier?.members === t.members,
            paid:     paidTiers.includes(t.members),
        }));

        return NextResponse.json({
            status: 200,
            data: {
                started:        true,
                cycleStart:     cycle.cycleStart,
                cycleEnd:       cycle.cycleEnd,
                daysLeft:       cycle.daysLeft,
                daysElapsed:    cycle.daysElapsed,
                activeCount,
                tiers,
                totalClaimable,
            },
        });
    } catch (error) {
        ErrorReport(error);
        return NextResponse.json({ status: 500, message: error?.message || "Something went wrong" });
    }
}

// POST /api/salary/weekly  — claim all eligible unclaimed tiers
export async function POST() {
    await connect();
    const token   = cookies().get("token")?.value   || "";
    const session = cookies().get("session")?.value || "";

    let Session = null;
    let transactionStarted = false;

    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session expired, login again" });

        const user = await USER.findOne({ UserName });
        if (!user)
            return NextResponse.json({ status: 404, message: "User not found" });

        const cycle = getCurrentCycle();
        if (!cycle.started)
            return NextResponse.json({ status: 400, message: "Cycle has not started yet" });

        // Claims open only after the full 7-day cycle completes (midnight end of day 7)
        if (cycle.cycleNumber === 0)
            return NextResponse.json({ status: 400, message: "First cycle has not completed yet" });

        // Claim from the previous completed cycle — only members from that cycle count
        const prevCycleStart = new Date(BASE_DATE.getTime() + (cycle.cycleNumber - 1) * CYCLE_MS);
        const prevCycleEnd = cycle.cycleStart;

        const activeCount = await getActiveDownlineCount(UserName, prevCycleStart, prevCycleEnd);
        const paidTiers   = getPaidTiersForCycle(user, { started: true, cycleStart: prevCycleStart });

        const claimable = TIERS.filter(
            (t) => activeCount >= t.members && !paidTiers.includes(t.members)
        );

        if (claimable.length === 0)
            return NextResponse.json({ status: 400, message: "Nothing to claim right now" });

        const totalAmount  = claimable.reduce((sum, t) => sum + t.salary, 0);
        const newPaidTiers = [...paidTiers, ...claimable.map((t) => t.members)];
        const today        = getFormattedDate();
        const txId         = randomBytes(15).toString("hex").slice(0, 15);

        Session = await mongoose.startSession();
        await Session.startTransaction();
        transactionStarted = true;

        await USER.findOneAndUpdate(
            { UserName },
            {
                $inc: { Balance: totalAmount, Profit: totalAmount },
                $set: {
                    WeeklySalaryCycleStart:  prevCycleStart,
                    WeeklySalaryPaidTiers:   newPaidTiers,
                },
            },
            { session: Session }
        );

        await TRANSACTION.create(
            [
                {
                    UserName,
                    TransactionId: txId,
                    Amount:        totalAmount,
                    Type:          "weekly salary",
                    Method:        "reward",
                    Remark:        `Weekly salary — ${claimable.length} tier(s)`,
                    Status:        1,
                    Date:          today,
                    Parent:        user.Parent || "",
                },
            ],
            { session: Session }
        );

        await Session.commitTransaction();

        return NextResponse.json({
            status: 200,
            message: `Claimed ₹${(totalAmount / 100).toLocaleString("en-IN")} successfully`,
            data: { totalClaimed: totalAmount / 100 },
        });
    } catch (error) {
        if (transactionStarted && Session) {
            try { await Session.abortTransaction(); } catch {}
        }
        ErrorReport(error);
        return NextResponse.json({ status: 500, message: error?.message || "Something went wrong" });
    } finally {
        if (Session) {
            try { await Session.endSession(); } catch {}
        }
    }
}

export const dynamic = "force-dynamic";
