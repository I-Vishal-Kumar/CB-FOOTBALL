"use client";
import React, { useState, useMemo } from "react";
import HighValueBetCard from "./HighValueBetCard";

const STATUSES = [
    { label: "Pending", value: 0 },
    { label: "Settled", value: 1 },
    { label: "Cancelled", value: 2 },
    { label: "All", value: -1 },
];

const HighValueBets = ({ bets }) => {
    const [status, setStatus] = useState(0);
    const [search, setSearch] = useState("");

    const filtered = useMemo(() => {
        let list = bets;
        if (status !== -1) list = list.filter((b) => b.Status === status);
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter(
                (b) =>
                    b.UserName?.toLowerCase().includes(q) ||
                    String(b.StakeId).includes(q) ||
                    b.Team_a?.toLowerCase().includes(q) ||
                    b.Team_b?.toLowerCase().includes(q)
            );
        }
        return list;
    }, [bets, status, search]);

    return (
        <div className="rounded-xl py-1 mx-auto w-[95%] mt-6 bg-white">
            <div className="py-2 px-3 flex items-center justify-between">
                <h1 className="font-bold text-sm">High Value Bets (≥ ₹5,000)</h1>
                <span className="text-xs bg-red-100 text-red-600 font-bold px-2 py-0.5 rounded-full">
                    {filtered.length}
                </span>
            </div>

            <div className="px-3 pb-2 flex flex-wrap items-center gap-2">
                <input
                    type="text"
                    placeholder="Search username, team, stake ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="border border-gray-300 rounded-md px-2 py-1.5 text-xs flex-1 min-w-[180px] focus:outline-none focus:border-blue-400"
                />
                <div className="flex gap-1">
                    {STATUSES.map((s) => (
                        <button
                            key={s.value}
                            type="button"
                            onClick={() => setStatus(s.value)}
                            className={`px-2.5 py-1.5 rounded-md text-[0.65rem] font-semibold transition-colors ${
                                status === s.value
                                    ? "bg-blue-600 text-white"
                                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="max-h-[500px] overflow-y-auto">
                {filtered.length === 0 ? (
                    <p className="text-center text-gray-400 text-sm py-6">No bets found</p>
                ) : (
                    filtered.map((bet) => (
                        <HighValueBetCard key={bet._id} bet={bet} />
                    ))
                )}
            </div>
        </div>
    );
};

export default HighValueBets;
