import ErrorReport from "@/app/helpers/ErrorReport";
import { getFormattedDate } from "@/app/helpers/formattedDate";
import { connect } from "@/app/modals/dbConfig";
import { TRANSACTION, USER } from "@/app/modals/modal";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

const CYCLE_MS = 7 * 24 * 60 * 60 * 1000;
const BASE_DATE = new Date("2026-12-02T18:30:00.000Z"); // 3 Dec 2026 00:00 IST

const TIERS = [
    { members: 15,  salary: 150000   },
    { members: 25,  salary: 250000   },
    { members: 50,  salary: 500000   },
    { members: 100, salary: 1200000  },
    { members: 200, salary: 2500000  },
    { members: 300, salary: 5000000  },
    { members: 500, salary: 12000000 },
];

function getCurrentCycle() {
    const now     = new Date();
    const elapsed = now - BASE_DATE;
    if (elapsed < 0) return null;
    const cycleNumber = Math.floor(elapsed / CYCLE_MS);
    const cycleStart  = new Date(BASE_DATE.getTime() + cycleNumber * CYCLE_MS);
    const daysElapsed = Math.floor((now - cycleStart) / (24 * 60 * 60 * 1000));
    return { cycleNumber, cycleStart, daysElapsed };
}

function getPaidTiers(user, cycleStart) {
    if (!user.WeeklySalaryCycleStart) return [];
    const stored  = new Date(user.WeeklySalaryCycleStart).getTime();
    const current = cycleStart.getTime();
    return Math.abs(stored - current) < 2000 ? (user.WeeklySalaryPaidTiers || []) : [];
}

// Count active downline across 6 levels using in-memory BFS (much cheaper than
// running $graphLookup per user when processing all users in one cron pass).
function buildTrees(allUsers, cycleStart, cycleEnd) {
    // childrenMap: invitationCode -> [child invitationCodes]
    const childrenMap = new Map();
    const activeSet   = new Set(); // codes of users who deposited during the cycle

    for (const u of allUsers) {
        // Only count members whose first deposit happened during this specific cycle
        if (!u.FirstDeposit && u.FirstDepositDate) {
            const depositDate = new Date(u.FirstDepositDate);
            if (depositDate >= cycleStart && depositDate < cycleEnd) {
                activeSet.add(u.InvitationCode);
            }
        }
        if (u.ParentInv) {
            if (!childrenMap.has(u.ParentInv)) childrenMap.set(u.ParentInv, []);
            childrenMap.get(u.ParentInv).push(u.InvitationCode);
        }
    }
    return { childrenMap, activeSet };
}

function countActiveDescendants(rootCode, childrenMap, activeSet, maxLevels = 6) {
    let count = 0;
    const queue = [[rootCode, 0]];
    while (queue.length) {
        const [code, depth] = queue.shift();
        if (depth >= maxLevels) continue;
        for (const child of (childrenMap.get(code) || [])) {
            if (activeSet.has(child)) count++;
            queue.push([child, depth + 1]);
        }
    }
    return count;
}

export async function POST(request) {
    // Verify cron secret
    const auth   = request.headers.get("authorization") || "";
    const secret = process.env.CRON_SECRET || "";
    if (!secret || auth !== `Bearer ${secret}`) {
        return NextResponse.json({ status: 401, message: "Unauthorized" }, { status: 401 });
    }

    await connect();

    const cycle = getCurrentCycle();
    if (!cycle) {
        return NextResponse.json({ status: 200, message: "Cycle has not started yet", paid: 0 });
    }

    // Settlement runs AFTER the full 7-day cycle completes (midnight IST end of day 7).
    // The cron settles the PREVIOUS completed cycle, not the in-progress one.
    if (cycle.cycleNumber === 0) {
        return NextResponse.json({
            status: 200,
            message: `First cycle in progress — day ${cycle.daysElapsed + 1} of 7. Payout after day 7 midnight.`,
            paid: 0,
        });
    }

    // Only settle within the first 24 hours of a new cycle to prevent
    // retroactive payouts for users who qualify after the settlement window.
    const hoursSinceCycleStart = (Date.now() - cycle.cycleStart.getTime()) / 3600000;
    if (hoursSinceCycleStart > 24) {
        return NextResponse.json({
            status: 200,
            message: `Settlement window closed (${Math.floor(hoursSinceCycleStart)}h into cycle ${cycle.cycleNumber + 1}). Payouts only within 24h of cycle end.`,
            paid: 0,
        });
    }

    // Previous cycle to settle — only members recruited during this cycle count
    const prevCycleStart = new Date(BASE_DATE.getTime() + (cycle.cycleNumber - 1) * CYCLE_MS);
    const prevCycleEnd = cycle.cycleStart;

    const today = getFormattedDate();
    let totalUsersPaid = 0;
    let totalAmountPaid = 0;

    let Session = null;
    let transactionStarted = false;

    try {
        // Load all users (lean = plain JS objects, faster)
        const allUsers = await USER.find({}).lean();

        const { childrenMap, activeSet } = buildTrees(allUsers, prevCycleStart, prevCycleEnd);

        // Find users who qualify for a band salary for the previous cycle.
        // Band salary: pay only the HIGHEST qualifying tier (not accumulated sum).
        // If user was already paid for that cycle, skip them.
        const toProcess = [];
        for (const user of allUsers) {
            const paidTiers   = getPaidTiers(user, prevCycleStart);
            if (paidTiers.length > 0) continue; // already paid this cycle

            const activeCount = countActiveDescendants(user.InvitationCode, childrenMap, activeSet);

            // Highest tier the user qualifies for
            const bandTier = [...TIERS].reverse().find((t) => activeCount >= t.members);
            if (!bandTier) continue;

            toProcess.push({
                user,
                bandTier,
                totalAmount:  bandTier.salary,
                newPaidTiers: [bandTier.members],
            });
        }

        if (toProcess.length === 0) {
            return NextResponse.json({ status: 200, message: "Nothing to pay out", paid: 0 });
        }

        // Build bulk operations
        const userBulkOps = toProcess.map(({ user, totalAmount, newPaidTiers }) => ({
            updateOne: {
                filter: { UserName: user.UserName },
                update: {
                    $inc: { Balance: totalAmount, Profit: totalAmount },
                    $set: {
                        WeeklySalaryCycleStart: prevCycleStart,
                        WeeklySalaryPaidTiers:  newPaidTiers,
                    },
                },
            },
        }));

        const txDocs = toProcess.map(({ user, bandTier, totalAmount }) => ({
            UserName:      user.UserName,
            TransactionId: randomBytes(15).toString("hex").slice(0, 15),
            Amount:        totalAmount,
            Type:          "weekly salary",
            Method:        "reward",
            Remark:        `Weekly salary band ${bandTier.members} members — ₹${totalAmount / 100}`,
            Status:        1,
            Date:          today,
            Parent:        user.Parent || "",
        }));

        Session = await mongoose.startSession();
        await Session.startTransaction();
        transactionStarted = true;

        await USER.bulkWrite(userBulkOps, { session: Session });
        await TRANSACTION.insertMany(txDocs, { session: Session });

        await Session.commitTransaction();

        totalUsersPaid  = toProcess.length;
        totalAmountPaid = toProcess.reduce((s, { totalAmount }) => s + totalAmount, 0);

        console.log(`[weekly-salary-cron] paid ${totalUsersPaid} users, ₹${totalAmountPaid / 100}`);

        return NextResponse.json({
            status: 200,
            message: `Paid ${totalUsersPaid} users, total ₹${(totalAmountPaid / 100).toLocaleString("en-IN")}`,
            paid:    totalUsersPaid,
            amount:  totalAmountPaid / 100,
        });
    } catch (error) {
        if (transactionStarted && Session) {
            try { await Session.abortTransaction(); } catch {}
        }
        ErrorReport(error);
        return NextResponse.json(
            { status: 500, message: error?.message || "Something went wrong" },
            { status: 500 }
        );
    } finally {
        if (Session) {
            try { await Session.endSession(); } catch {}
        }
    }
}

export const dynamic = "force-dynamic";
