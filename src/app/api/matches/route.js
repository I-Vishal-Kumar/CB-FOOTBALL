import { NextResponse } from "next/server";
import { isValidUser } from "@/app/helpers/auth";
import { MATCH } from "@/app/modals/modal";
import { connect } from "@/app/modals/dbConfig";
import { cookies } from "next/headers";
import ErrorReport from "@/app/helpers/ErrorReport";
import { getUpcomingMatches, getHardcodedMatches } from "@/app/helpers/fetchMatches";

const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID;
const ALL_MATCHES_LIMIT = 9999; // no practical limit — return all fixtures from the API
const MIN_FUTURE_MATCHES = 10;

let _allHourKey = -1;
let _allFetchPromise = null;

function filterStarted(matches) {
    const now = Date.now();
    return matches.filter((m) => m?.StartsAt && new Date(m.StartsAt).getTime() > now);
}

// Never cache a thin set of fixtures: if the API only returns a handful (or they all
// kick off within the hour) the cache empties out and, since the day key still matches,
// the route would serve an empty list for the rest of the UTC day. Topping up with
// generated fixtures keeps the cached set non-empty and bounds API refetches.
function ensureFuture(matches) {
    const future = filterStarted(Array.isArray(matches) ? matches : []);
    if (future.length >= MIN_FUTURE_MATCHES) return future;

    const seen = new Set(future.map((m) => String(m?.StakeId)));
    const filler = getHardcodedMatches(ALL_MATCHES_LIMIT).filter(
        (m) => !seen.has(String(m?.StakeId))
    );
    return [...future, ...filler].sort(
        (a, b) => new Date(a.StartsAt) - new Date(b.StartsAt)
    );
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

        // no-store: the fixture list changes as matches kick off, and a cached empty
        // response would otherwise stick in the browser for a full hour. Upstream API
        // load is already bounded by the allData cache in getAllMatches().
        return NextResponse.json(
            { status: 200, data: { matches } },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        if (error?.code === 500 || error?.status === 500 || !error?.status) ErrorReport(error);
        return NextResponse.json({ status: error?.status || 500, message: error?.message || "something went wrong" });
    }
}

async function getAllMatches() {
    // Daily cache key — sportapi.ai has a 2000 req/day limit, so we refresh once per day,
    // plus once more whenever the cached fixtures have all kicked off.
    // NOTE: uses the `allData` field on the MATCH doc — separate from `data` which scheduleMatches
    // writes as a plain array, so the two caches never overwrite each other.
    const currentDayKey = Math.floor(Date.now() / 86400000);

    // Fast path — check DB cache
    try {
        const cached = await MATCH.findOne({ _id: MATCH_ID });
        if (cached?.allData) {
            const parsed = JSON.parse(cached.allData);
            if (parsed?.allDayKey === currentDayKey && Array.isArray(parsed?.allMatches)) {
                // A cache whose fixtures have all kicked off is stale even on the right
                // day key — fall through to a refetch instead of serving an empty list.
                const future = filterStarted(parsed.allMatches);
                if (future.length > 0) return future;
            }
        }
        // One-time migration: old code stored allMatches inside the `data` field.
        // If allData is empty but data has allMatches for today, seed allData from it.
        if ((!cached?.allData) && cached?.data) {
            const old = JSON.parse(cached.data);
            if (old?.allDayKey === currentDayKey && Array.isArray(old?.allMatches) && old.allMatches.length > 0) {
                const future = filterStarted(old.allMatches);
                if (future.length > 0) {
                    await MATCH.findOneAndUpdate(
                        { _id: MATCH_ID },
                        { $set: { allData: JSON.stringify({ allDayKey: currentDayKey, allMatches: old.allMatches }) } }
                    );
                    return future;
                }
            }
        }
    } catch (_) {}

    // Cache miss — single fetch, all concurrent requests share the promise
    if (_allHourKey !== currentDayKey || !_allFetchPromise) {
        _allHourKey = currentDayKey;
        _allFetchPromise = (async () => {
            try {
                const freshMatches = ensureFuture(await getUpcomingMatches(ALL_MATCHES_LIMIT));
                await MATCH.findOneAndUpdate(
                    { _id: MATCH_ID },
                    { $set: { allData: JSON.stringify({ allDayKey: currentDayKey, allMatches: freshMatches }) } },
                    { upsert: true, new: true }
                );
                return freshMatches;
            } catch (error) {
                ErrorReport(error);
                return ensureFuture(await getUpcomingMatches(ALL_MATCHES_LIMIT));
            } finally {
                if (_allHourKey === currentDayKey) _allFetchPromise = null;
            }
        })();
    }

    return _allFetchPromise;
}
