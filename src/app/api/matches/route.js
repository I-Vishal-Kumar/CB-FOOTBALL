import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { MATCH } from "@/app/modals/modal";
import { connect } from "@/app/modals/dbConfig";
import { cookies } from "next/headers";
import ErrorReport from "@/app/helpers/ErrorReport";
import { getUpcomingMatches } from "@/app/helpers/fetchMatches";

const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID;
const ALL_MATCHES_LIMIT = 9999; // no practical limit — return all fixtures from the API

let _allHourKey = -1;
let _allFetchPromise = null;

function filterStarted(matches) {
    const now = Date.now();
    return matches.filter((m) => m?.StartsAt && new Date(m.StartsAt).getTime() > now);
}

export async function GET() {
    const token = cookies().get("token")?.value || "";
    const session = cookies().get("session")?.value || "";
    try {
        const UserName = await isValidUser(token, session);
        if (!UserName)
            return NextResponse.json({ status: 302, message: "Session Expired login again" });

        await connect();
        const matches = await getAllMatches();

        return NextResponse.json(
            { status: 200, data: { matches } },
            { headers: { "Cache-Control": "public, max-age=3600" } }
        );
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({ status: error?.status || 500, message: error?.message || "something went wrong" });
    }
}

async function getAllMatches() {
    // Daily cache key — sportapi.ai has a 2000 req/day limit, so we only refresh once per day.
    // filterStarted() at response time handles showing only future matches without re-fetching.
    // NOTE: uses the `allData` field on the MATCH doc — separate from `data` which scheduleMatches
    // writes as a plain array, so the two caches never overwrite each other.
    const currentDayKey = Math.floor(Date.now() / 86400000);

    // Fast path — check DB cache
    try {
        const cached = await MATCH.findOne({ _id: MATCH_ID });
        if (cached?.allData) {
            const parsed = JSON.parse(cached.allData);
            if (parsed?.allDayKey === currentDayKey && Array.isArray(parsed?.allMatches) && parsed.allMatches.length > 0) {
                return filterStarted(parsed.allMatches);
            }
        }
        // One-time migration: old code stored allMatches inside the `data` field.
        // If allData is empty but data has allMatches for today, seed allData from it.
        if ((!cached?.allData) && cached?.data) {
            const old = JSON.parse(cached.data);
            if (old?.allDayKey === currentDayKey && Array.isArray(old?.allMatches) && old.allMatches.length > 0) {
                await MATCH.findOneAndUpdate(
                    { _id: MATCH_ID },
                    { $set: { allData: JSON.stringify({ allDayKey: currentDayKey, allMatches: old.allMatches }) } }
                );
                return filterStarted(old.allMatches);
            }
        }
    } catch (_) {}

    // Cache miss — single fetch, all concurrent requests share the promise
    if (_allHourKey !== currentDayKey || !_allFetchPromise) {
        _allHourKey = currentDayKey;
        _allFetchPromise = (async () => {
            try {
                const freshMatches = await getUpcomingMatches(ALL_MATCHES_LIMIT);
                await MATCH.findOneAndUpdate(
                    { _id: MATCH_ID },
                    { $set: { allData: JSON.stringify({ allDayKey: currentDayKey, allMatches: freshMatches }) } },
                    { upsert: true, new: true }
                );
                return filterStarted(freshMatches);
            } catch (error) {
                ErrorReport(error);
                return filterStarted(await getUpcomingMatches(ALL_MATCHES_LIMIT));
            } finally {
                if (_allHourKey === currentDayKey) _allFetchPromise = null;
            }
        })();
    }

    return _allFetchPromise;
}
