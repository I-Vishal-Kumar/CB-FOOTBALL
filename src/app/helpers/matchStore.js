/*
 * Single source of truth for fixtures.
 *
 * A daily cron (/api/matches/cron) fetches the upcoming fixtures and stores them
 * on the MATCH document. Every read path — home, match, matches — reads that one
 * stored set, so the pages can no longer disagree about what is on today.
 */

import { MATCH } from "@/app/modals/modal";
import { connect } from "@/app/modals/dbConfig";
import { getUpcomingMatches, getHardcodedMatches } from "@/app/helpers/fetchMatches";

const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID;
const FETCH_LIMIT = 9999;
const MIN_FIXTURES = 10;

// Concurrent callers share one in-flight fetch, so a cold store can't fan out
// into several sportapi.ai calls (the free plan allows 2,000/day).
let _refreshing = null;

function futureOnly(matches) {
    const now = Date.now();
    return (Array.isArray(matches) ? matches : [])
        .filter((m) => m?.StartsAt && new Date(m.StartsAt).getTime() > now)
        .sort((a, b) => new Date(a.StartsAt) - new Date(b.StartsAt));
}

async function fetchAndStore() {
    await connect();

    let matches = futureOnly(await getUpcomingMatches(FETCH_LIMIT));

    // The API regularly returns only a handful of fixtures; generated ones keep
    // the list populated until the next cron run.
    if (matches.length < MIN_FIXTURES) {
        const seen = new Set(matches.map((m) => String(m?.StakeId)));
        matches = futureOnly([
            ...matches,
            ...getHardcodedMatches(FETCH_LIMIT).filter((m) => !seen.has(String(m?.StakeId))),
        ]);
    }

    await MATCH.findOneAndUpdate(
        { _id: MATCH_ID },
        { $set: { allData: JSON.stringify({ updatedAt: Date.now(), matches }) } },
        { upsert: true }
    );

    return matches;
}

export function refreshMatches() {
    if (!_refreshing) {
        _refreshing = fetchAndStore().finally(() => {
            _refreshing = null;
        });
    }
    return _refreshing;
}

export async function getStoredMatches(limit) {
    await connect();

    let stored = [];
    try {
        const doc = await MATCH.findOne({ _id: MATCH_ID });
        if (doc?.allData) stored = JSON.parse(doc.allData)?.matches;
    } catch (_) {}

    // Safety net for a missed cron run, or a day whose fixtures have all kicked off.
    let matches = futureOnly(stored);
    if (matches.length === 0) matches = await refreshMatches();

    return limit ? matches.slice(0, limit) : matches;
}
