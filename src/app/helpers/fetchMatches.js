/*
 * Helper function to fetch matches from API-Football using /fixtures/rounds endpoint
 * Fetches rounds for specified leagues, then gets fixtures for those rounds with status=NS (Not Started)
 */

import ErrorReport from "@/app/helpers/ErrorReport";

const scores = [
    "0-0",
    "0-1",
    "0-2",
    "0-3",
    "1-0",
    "1-1",
    "1-2",
    "1-3",
    "2-0",
    "2-1",
    "2-2",
    "2-3",
    "3-0",
    "3-1",
    "3-2",
    "3-3",
    "4-4",
];

/**
 * Fetches upcoming (Scheduled) matches from sportapi.ai for today and tomorrow.
 * Free plan: 2,000 requests/day. We call 2 requests per cache cycle (one per date).
 * @param {number} limit - Maximum number of matches to return
 * @returns {Promise<Array>} Array of matches in application schema format
 */
async function fetchUpcomingMatchesFromSportAPI(limit = 20) {
    const API_KEY = process.env.SPORTAPI_KEY;
    const API_BASE = "https://sportapi.ai/api";

    if (!API_KEY) {
        console.error("sportapi.ai key not configured (SPORTAPI_KEY)");
        return [];
    }

    try {
        const today = new Date();
        const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
        const dates = [today, tomorrow].map((d) => d.toISOString().slice(0, 10));

        const fixtures = [];
        for (const date of dates) {
            const response = await fetch(`${API_BASE}/fixtures/date/${date}`, {
                method: "GET",
                headers: { "X-Api-Key": API_KEY },
                cache: "no-store",
            });

            if (!response.ok) {
                if (response.status === 429) {
                    console.error("sportapi.ai rate limit reached");
                } else {
                    console.error(`sportapi.ai fixtures failed for ${date}: ${response.status}`);
                }
                continue;
            }

            const data = await response.json();
            if (!data?.success) {
                console.error("sportapi.ai error:", data?.error);
                continue;
            }
            fixtures.push(...(Array.isArray(data?.data) ? data.data : []));
        }

        return mapSportAPIResponse(fixtures, limit);
    } catch (error) {
        console.error("Error in fetchUpcomingMatchesFromSportAPI:", error);
        if (error?.code === 500 || error?.status === 500 || !error?.status) {
            ErrorReport(error);
        }
        return [];
    }
}

/**
 * Maps sportapi.ai fixtures to application schema
 */
function mapSportAPIResponse(fixtures, limit) {
    const now = new Date();

    const upcoming = fixtures.filter(
        (f) =>
            f?.status === "Scheduled" &&
            f?.kickoff_utc &&
            new Date(f.kickoff_utc) > now &&
            f?.home_team &&
            f?.away_team
    );

    upcoming.sort((a, b) => new Date(a.kickoff_utc) - new Date(b.kickoff_utc));

    return upcoming.slice(0, limit).map((f) => {
        const random = seededRandom(Number(f?.id) || 1);
        let SCORE = scores[Math.floor(random() * scores.length)];

        const fixedPercent = SCORE === "3-3"
            ? "1.50"
            : (random() * 6 + 1.5).toFixed(2);

        const match = {
            Team_a: f.home_team,
            Team_b: f.away_team,
            StakeId: f.id,
            LeagueName: f.league_name || "",
            // logos are proxied through our own route so the API key stays server-side
            Team_a_logo: f.home_id ? `/api/team-logo/${f.home_id}` : "",
            Team_b_logo: f.away_id ? `/api/team-logo/${f.away_id}` : "",
            StartsAt: new Date(f.kickoff_utc).toISOString(),
            Percents: [],
            Score_a: parseInt(SCORE.split("-")[0]) || 0,
            Score_b: parseInt(SCORE.split("-")[1]) || 0,
            FixedPercent: fixedPercent,
        };

        for (let i = 0; i < 17; i++) {
            match.Percents.push(i === 15 ? "1.50" : (random() * (2.5 - 3) + 3).toFixed(2));
        }

        return match;
    });
}

/**
 * Upcoming matches from API-Football, falling back to the generated matches when the API
 * returns nothing (key missing, daily request limit reached, API down)
 * @param {number} limit - Maximum number of matches to return
 * @returns {Promise<Array>} Array of matches in application schema format
 */
export async function getUpcomingMatches(limit = 20) {
    const apiMatches = await fetchUpcomingMatchesFromSportAPI(limit);
    if (apiMatches.length === 0) {
        console.log("sportapi.ai returned no matches, using hardcoded matches");
        return getHardcodedMatches(limit);
    }

    // Real API matches typically start in the afternoon/evening (IST).
    // Fill morning/early-afternoon gaps with hardcoded matches so users
    // always see matches throughout the day.
    const now = Date.now();
    const futureApi = apiMatches.filter(m => m?.StartsAt && new Date(m.StartsAt).getTime() > now);
    if (futureApi.length === 0) return getHardcodedMatches(limit);

    const earliestApiMs = Math.min(...futureApi.map(m => new Date(m.StartsAt).getTime()));
    const hoursUntilFirst = (earliestApiMs - now) / 3600000;

    if (hoursUntilFirst > 2) {
        const filler = getHardcodedMatches(limit);
        const fillerBeforeApi = filler.filter(m =>
            m?.StartsAt && new Date(m.StartsAt).getTime() < earliestApiMs - 1800000
        );
        if (fillerBeforeApi.length > 0) {
            const combined = [...fillerBeforeApi, ...apiMatches];
            combined.sort((a, b) => new Date(a.StartsAt) - new Date(b.StartsAt));
            return combined.slice(0, limit);
        }
    }

    return apiMatches;
}

/**
 * Simple seeded random number generator for deterministic results
 * @param {number} seed - Seed value
 * @returns {Function} Seeded random function
 */
function seededRandom(seed) {
    let value = seed;
    return function() {
        value = (value * 9301 + 49297) % 233280;
        return value / 233280;
    };
}

/**
 * Get hardcoded matches for current day (singleton - same for all users)
 * Uses seeded random based on day of week to ensure all users get same matches
 * @param {number} limit - Maximum number of matches to return
 * @returns {Array} Array of matches for current day
 */
export function getHardcodedMatches(limit = 20) {
    const scores = [
        "0-0", "0-1", "0-2", "0-3", "1-0", "1-1", "1-2", "1-3",
        "2-0", "2-1", "2-2", "2-3", "3-0", "3-1", "3-2", "3-3", "4-4",
    ];

    const teamNames = [
        { name: "Manchester United", logo: "https://upload.wikimedia.org/wikipedia/en/7/7a/Manchester_United_FC_crest.svg" },
        { name: "Liverpool", logo: "https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg" },
        { name: "Barcelona", logo: "https://upload.wikimedia.org/wikipedia/en/4/47/FC_Barcelona_%28crest%29.svg" },
        { name: "Real Madrid", logo: "https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg" },
        { name: "Bayern Munich", logo: "https://upload.wikimedia.org/wikipedia/commons/1/1b/FC_Bayern_M%C3%BCnchen_logo_%282017%29.svg" },
        { name: "Borussia Dortmund", logo: "https://upload.wikimedia.org/wikipedia/commons/6/67/Borussia_Dortmund_logo.svg" },
        { name: "Paris Saint-Germain", logo: "https://upload.wikimedia.org/wikipedia/en/a/a7/Paris_Saint-Germain_F.C..svg" },
        { name: "Marseille", logo: "https://upload.wikimedia.org/wikipedia/commons/d/d8/Olympique_Marseille_logo.svg" },
        { name: "Juventus", logo: "https://upload.wikimedia.org/wikipedia/commons/a/a8/Juventus_FC_-_pictogram_black_%28Italy%2C_2017%29.svg" },
        { name: "AC Milan", logo: "https://upload.wikimedia.org/wikipedia/commons/d/d0/Logo_of_AC_Milan.svg" },
        { name: "Chelsea", logo: "https://upload.wikimedia.org/wikipedia/en/c/cc/Chelsea_FC.svg" },
        { name: "Arsenal", logo: "https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg" },
        { name: "Atletico Madrid", logo: "https://upload.wikimedia.org/wikipedia/en/f/f4/Atletico_Madrid_2017_logo.svg" },
        { name: "Sevilla", logo: "https://upload.wikimedia.org/wikipedia/en/3/3b/Sevilla_FC_logo.svg" },
        { name: "Inter Milan", logo: "https://upload.wikimedia.org/wikipedia/commons/0/05/FC_Internazionale_Milano_2021.svg" },
        { name: "Napoli", logo: "https://upload.wikimedia.org/wikipedia/commons/2/2d/SSC_Neapel.svg" },
        { name: "Manchester City", logo: "https://upload.wikimedia.org/wikipedia/en/e/eb/Manchester_City_FC_badge.svg" },
        { name: "Tottenham", logo: "https://upload.wikimedia.org/wikipedia/en/b/b4/Tottenham_Hotspur.svg" },
        { name: "RB Leipzig", logo: "https://upload.wikimedia.org/wikipedia/en/0/04/RB_Leipzig_2014_logo.svg" },
        { name: "Bayer Leverkusen", logo: "https://upload.wikimedia.org/wikipedia/en/5/59/Bayer_04_Leverkusen_logo.svg" },
        { name: "AS Roma", logo: "https://upload.wikimedia.org/wikipedia/en/f/f7/AS_Roma_logo_%282020%29.svg" },
        { name: "Lazio", logo: "https://upload.wikimedia.org/wikipedia/en/5/5c/S.S._Lazio_logo.svg" },
        { name: "Valencia", logo: "https://upload.wikimedia.org/wikipedia/en/c/ce/Valencia_CF_logo.svg" },
        { name: "Villarreal", logo: "https://upload.wikimedia.org/wikipedia/en/4/47/Villarreal_CF_logo.svg" },
        { name: "Lyon", logo: "https://upload.wikimedia.org/wikipedia/en/5/5a/Olympique_Lyonnais_logo.svg" },
        { name: "Monaco", logo: "https://upload.wikimedia.org/wikipedia/en/4/4c/AS_Monaco_FC_logo.svg" },
        { name: "Ajax", logo: "https://upload.wikimedia.org/wikipedia/en/7/79/Ajax_Amsterdam.svg" },
        { name: "PSV Eindhoven", logo: "https://upload.wikimedia.org/wikipedia/en/0/02/PSV_Eindhoven.svg" },
        { name: "Porto", logo: "https://upload.wikimedia.org/wikipedia/en/9/96/FC_Porto.svg" },
        { name: "Benfica", logo: "https://upload.wikimedia.org/wikipedia/en/4/4a/SL_Benfica_logo.svg" },
        { name: "Celtic", logo: "https://upload.wikimedia.org/wikipedia/en/1/12/Celtic_FC_logo.svg" },
        { name: "Rangers", logo: "https://upload.wikimedia.org/wikipedia/en/4/41/Rangers_FC_logo.svg" },
    ];

    const leagues = [
        "Premier League",
        "La Liga",
        "Serie A",
        "Bundesliga",
        "Ligue 1",
        "Champions League",
        "Europa League",
        "Eredivisie",
        "Primeira Liga",
        "Scottish Premiership",
    ];

    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    
    // Use actual date (year, month, day) as seed to ensure same matches for all users on same day
    // This makes matches change daily instead of weekly
    const year = today.getFullYear();
    const month = today.getMonth() + 1; // 1-12
    const day = today.getDate(); // 1-31
    const seed = year * 10000 + month * 100 + day;
    const random = seededRandom(seed);
    
    // Calculate the date for today
    const targetDate = new Date(today);
    targetDate.setHours(0, 0, 0, 0);
    
    const matches = [];
    const numberOfMatches = 50;
    
    // Prioritize matches in the 5 PM to 11 PM IST range (11:30-17:30 UTC)
    const priorityStartHour = 12; // ~5:30 PM IST
    const priorityEndHour = 17; // ~11:30 PM IST
    const priorityHours = priorityEndHour - priorityStartHour + 1;
    const priorityMatches = 35;

    // Fill earlier hours (8:30 AM IST ≈ 3 UTC  to  4:30 PM IST ≈ 11 UTC)
    const earlyStartHour = 3;
    const earlyEndHour = 11;
    const earlyMatches = numberOfMatches - priorityMatches;
    const earlyHours = earlyEndHour - earlyStartHour + 1;
    
    let matchIndex = 0;
    
    // First, generate matches for priority hours (5 PM to 11 PM)
    const priorityMatchesPerHour = Math.ceil(priorityMatches / priorityHours);
    for (let hour = priorityStartHour; hour <= priorityEndHour && matchIndex < priorityMatches; hour++) {
        const matchesThisHour = Math.min(priorityMatchesPerHour, priorityMatches - matchIndex);
        
        for (let i = 0; i < matchesThisHour && matchIndex < priorityMatches; i++) {
            // Distribute minutes within the hour (0, 15, 30, 45)
            const minute = (i % 4) * 15;
            
            const matchDate = new Date(targetDate);
            matchDate.setHours(hour, minute, 0, 0);
            
            // Ensure match is in the future
            if (matchDate <= today) {
                matchDate.setDate(matchDate.getDate() + 1); // Move to tomorrow
            }
            
            // Use seeded random to select teams (deterministic)
            let teamAIndex = Math.floor(random() * teamNames.length);
            let teamBIndex = Math.floor(random() * teamNames.length);
            while (teamBIndex === teamAIndex) {
                teamBIndex = Math.floor(random() * teamNames.length);
            }
            
            const teamA = teamNames[teamAIndex];
            const teamB = teamNames[teamBIndex];
            const SCORE = scores[Math.floor(random() * scores.length)];
            const league = leagues[Math.floor(random() * leagues.length)];
            
            // For score 3-3, always use 1.5%, otherwise random
            const isScore33 = SCORE === "3-3";
            const fixedPercent = isScore33 
                ? "1.50" 
                : (random() * 6 + 1.5).toFixed(2);
            
            // Generate numeric StakeId: YYYYMMDD + matchIndex (ensures uniqueness and determinism)
            const numericStakeId = parseInt(`${year}${month.toString().padStart(2, '0')}${day.toString().padStart(2, '0')}${(matchIndex + 1).toString().padStart(3, '0')}`);
            
            const match = {
                StakeId: numericStakeId,
                Team_a: teamA.name,
                Team_b: teamB.name,
                Team_a_logo: teamA.logo,
                Team_b_logo: teamB.logo,
                LeagueName: league,
                StartsAt: matchDate.toISOString(),
                Score_a: parseInt(SCORE.split("-")[0]) || 0,
                Score_b: parseInt(SCORE.split("-")[1]) || 0,
                Percents: [],
                FixedPercent: fixedPercent,
            };
            
            // Generate Percents array (17 values) using seeded random
            // Index 15 corresponds to score "3-3" which should always be 1.5%
            for (let j = 0; j < 17; j++) {
                if (j === 15) {
                    // Index 15 is for score "3-3" - always use 1.5%
                    match.Percents.push("1.50");
                } else {
                    match.Percents.push(
                        (random() * (3 - 2.5) + 2.5).toFixed(2)
                    );
                }
            }
            
            matches.push(match);
            matchIndex++;
        }
    }
    
    // Then, generate matches for earlier hours (6 AM to 4 PM)
    const earlyMatchesPerHour = Math.ceil(earlyMatches / earlyHours);
    for (let hour = earlyStartHour; hour <= earlyEndHour && matchIndex < numberOfMatches; hour++) {
        const matchesThisHour = Math.min(earlyMatchesPerHour, numberOfMatches - matchIndex);
        
        for (let i = 0; i < matchesThisHour && matchIndex < numberOfMatches; i++) {
            // Distribute minutes within the hour (0, 15, 30, 45)
            const minute = (i % 4) * 15;
            
            const matchDate = new Date(targetDate);
            matchDate.setHours(hour, minute, 0, 0);
            
            // Ensure match is in the future
            if (matchDate <= today) {
                matchDate.setDate(matchDate.getDate() + 1); // Move to tomorrow
            }
            
            // Use seeded random to select teams (deterministic)
            let teamAIndex = Math.floor(random() * teamNames.length);
            let teamBIndex = Math.floor(random() * teamNames.length);
            while (teamBIndex === teamAIndex) {
                teamBIndex = Math.floor(random() * teamNames.length);
            }
            
            const teamA = teamNames[teamAIndex];
            const teamB = teamNames[teamBIndex];
            const SCORE = scores[Math.floor(random() * scores.length)];
            const league = leagues[Math.floor(random() * leagues.length)];
            
            // For score 3-3, always use 1.5%, otherwise random
            const isScore33 = SCORE === "3-3";
            const fixedPercent = isScore33 
                ? "1.50" 
                : (random() * 6 + 1.5).toFixed(2);
            
            // Generate numeric StakeId: YYYYMMDD + matchIndex (ensures uniqueness and determinism)
            const numericStakeId = parseInt(`${year}${month.toString().padStart(2, '0')}${day.toString().padStart(2, '0')}${(matchIndex + 1).toString().padStart(3, '0')}`);
            
            const match = {
                StakeId: numericStakeId,
                Team_a: teamA.name,
                Team_b: teamB.name,
                Team_a_logo: teamA.logo,
                Team_b_logo: teamB.logo,
                LeagueName: league,
                StartsAt: matchDate.toISOString(),
                Score_a: parseInt(SCORE.split("-")[0]) || 0,
                Score_b: parseInt(SCORE.split("-")[1]) || 0,
                Percents: [],
                FixedPercent: fixedPercent,
            };
            
            // Generate Percents array (17 values) using seeded random
            // Index 15 corresponds to score "3-3" which should always be 1.5%
            for (let j = 0; j < 17; j++) {
                if (j === 15) {
                    // Index 15 is for score "3-3" - always use 1.5%
                    match.Percents.push("1.50");
                } else {
                    match.Percents.push(
                        (random() * (3 - 2.5) + 2.5).toFixed(2)
                    );
                }
            }
            
            matches.push(match);
            matchIndex++;
        }
    }
    
    // Sort by start time and filter future matches only
    const now = new Date();
    const futureMatches = matches
        .filter(match => new Date(match.StartsAt) > now)
        .sort((a, b) => new Date(a.StartsAt) - new Date(b.StartsAt));

    // Spread across hours: pick 2-3 matches per hour so the list covers the full day
    const byHour = {};
    for (const match of futureMatches) {
        const h = new Date(match.StartsAt).getHours();
        if (!byHour[h]) byHour[h] = [];
        byHour[h].push(match);
    }
    const hours = Object.keys(byHour).sort((a, b) => Number(a) - Number(b));
    const perHour = Math.max(2, Math.ceil(limit / hours.length));
    const spread = [];
    for (const h of hours) {
        spread.push(...byHour[h].slice(0, perHour));
    }
    spread.sort((a, b) => new Date(a.StartsAt) - new Date(b.StartsAt));
    return spread.slice(0, limit);
}
