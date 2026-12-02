"use client";
import { useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LiaAngleLeftSolid } from "react-icons/lia";
import Layout from "@/app/components/Layout";
import { AlertContext } from "@/app/helpers/AlertContext";

const TIERS = [
    { members: 15,  salary: 1500    },
    { members: 25,  salary: 2500    },
    { members: 50,  salary: 5000    },
    { members: 100, salary: 12000   },
    { members: 200, salary: 25000   },
    { members: 300, salary: 50000   },
    { members: 500, salary: 120000  },
];

function formatINR(n) {
    return new Intl.NumberFormat("en-IN").format(n);
}

function fmtDate(isoStr) {
    if (!isoStr) return "";
    return new Date(isoStr).toLocaleDateString("en-IN", {
        day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
    });
}

export default function WeeklySalaryPage() {
    const router = useRouter();
    const { getAlert } = useContext(AlertContext);

    const [loading, setLoading]   = useState(true);
    const [claiming, setClaiming] = useState(false);
    const [data, setData]         = useState(null);

    async function fetchStatus() {
        try {
            setLoading(true);
            const res  = await fetch("/api/salary/weekly");
            const body = await res.json();
            if (body.status === 200) {
                setData(body.data);
            } else if (body.status === 302) {
                getAlert("redirect", body.message);
            } else {
                getAlert("error", body.message || "Failed to load salary data");
            }
        } catch {
            getAlert("error", "Could not load salary data");
        } finally {
            setLoading(false);
        }
    }

    async function handleClaim() {
        try {
            setClaiming(true);
            const res  = await fetch("/api/salary/weekly", { method: "POST" });
            const body = await res.json();
            if (body.status === 200) {
                getAlert("success", body.message);
                await fetchStatus();
            } else {
                getAlert("error", body.message || "Claim failed");
            }
        } catch {
            getAlert("error", "Something went wrong");
        } finally {
            setClaiming(false);
        }
    }

    useEffect(() => { fetchStatus(); }, []);

    const hasClaim = data?.started && (data?.totalClaimable ?? 0) > 0;

    return (
        <Layout>
            <section className="bg-[#F8FCFF] min-h-[100dvh] pb-28">
                {/* header */}
                <div className="relative flex justify-center items-center py-4 px-4">
                    <span
                        onClick={() => router.back()}
                        className="absolute left-4 flex items-center space-x-1 text-sm font-semibold cursor-pointer"
                    >
                        <LiaAngleLeftSolid />
                        <span>Back</span>
                    </span>
                    <h2 className="text-sm font-bold capitalize">Weekly Salary</h2>
                </div>

                {loading ? (
                    <div className="flex justify-center items-center h-40">
                        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                ) : (
                    <div className="px-4 space-y-4">
                        {/* cycle status card */}
                        <div
                            style={{ background: "linear-gradient(135deg, #034694, #1A5FD6)" }}
                            className="rounded-2xl p-4 text-white shadow-md"
                        >
                            {!data?.started ? (
                                <div className="text-center py-2">
                                    <p className="text-xs opacity-80 mb-1">Cycle Opens On</p>
                                    <p className="text-2xl font-bold">{fmtDate(data?.cycleStart)}</p>
                                    <p className="text-xs opacity-60 mt-1">Start inviting members now to be ready</p>
                                </div>
                            ) : (
                                <>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="text-xs opacity-80">Active Members</p>
                                            <p className="text-3xl font-bold mt-0.5">{data?.activeCount ?? 0}</p>
                                            <p className="text-xs opacity-70 mt-1">across 6 downline levels</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs opacity-80">Days Left</p>
                                            <p className="text-3xl font-bold mt-0.5">
                                                {data?.daysLeft ?? 0}
                                                <span className="text-sm font-normal ml-1">days</span>
                                            </p>
                                            <p className="text-xs opacity-70 mt-1">Day {(data?.daysElapsed ?? 0) + 1} of 7</p>
                                        </div>
                                    </div>

                                    {/* progress bar */}
                                    <div className="mt-4">
                                        <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-white rounded-full transition-all"
                                                style={{ width: `${Math.min(100, ((data?.daysElapsed ?? 0) / 7) * 100)}%` }}
                                            />
                                        </div>
                                        <div className="flex justify-between text-xs opacity-60 mt-1">
                                            <span>{fmtDate(data?.cycleStart)}</span>
                                            <span>{fmtDate(data?.cycleEnd)}</span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* claimable banner */}
                        {hasClaim && (
                            <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex justify-between items-center">
                                <div>
                                    <p className="text-xs text-green-700 font-medium">Claimable Now</p>
                                    <p className="text-lg font-bold text-green-700">
                                        ₹{formatINR(data.totalClaimable)}
                                    </p>
                                </div>
                                <button
                                    onClick={handleClaim}
                                    disabled={claiming}
                                    className="bg-green-600 disabled:bg-green-400 text-white text-sm font-semibold px-5 py-2 rounded-full"
                                >
                                    {claiming ? "Claiming…" : "Claim"}
                                </button>
                            </div>
                        )}

                        {/* plan table */}
                        <div
                            style={{ boxShadow: "0px 2px 8px 1px rgb(0,0,0,0.08)" }}
                            className="bg-white rounded-2xl overflow-hidden"
                        >
                            <div className="px-4 py-3 border-b border-gray-100">
                                <h3 className="text-sm font-bold text-gray-700">Salary Plan — 7 Day Cycle</h3>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    Invite active members (made a deposit) across 6 downline levels
                                </p>
                            </div>

                            <div className="grid grid-cols-3 px-4 py-2 bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                                <span>Members</span>
                                <span className="text-center">Salary</span>
                                <span className="text-right">Status</span>
                            </div>

                            {(data?.tiers ?? TIERS.map((t) => ({ ...t, eligible: false, paid: false }))).map(
                                (tier, idx) => (
                                    <div
                                        key={idx}
                                        className={`grid grid-cols-3 px-4 py-3 border-t border-gray-50 ${
                                            tier.paid ? "bg-green-50" : tier.eligible ? "bg-blue-50" : ""
                                        }`}
                                    >
                                        <div className="flex items-center space-x-2">
                                            <span className="text-sm font-bold text-gray-700">{tier.members}</span>
                                            <span className="text-xs text-gray-400">members</span>
                                        </div>
                                        <div className="text-center">
                                            <span className="text-sm font-bold text-gray-800">
                                                ₹{formatINR(tier.salary)}
                                            </span>
                                        </div>
                                        <div className="text-right">
                                            {tier.paid ? (
                                                <span className="text-xs font-semibold text-green-600 bg-green-100 px-2 py-0.5 rounded-full">
                                                    Paid ✓
                                                </span>
                                            ) : tier.eligible ? (
                                                <span className="text-xs font-semibold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full">
                                                    Eligible
                                                </span>
                                            ) : (
                                                <span className="text-xs text-gray-400">
                                                    {data?.activeCount ?? 0}/{tier.members}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )
                            )}
                        </div>

                        {/* info box */}
                        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-700 space-y-1">
                            <p className="font-semibold">How it works</p>
                            <p>• Cycles run globally — everyone's cycle starts on 3 Dec 2026 and resets every 7 days.</p>
                            <p>• Invite members who make at least one deposit to count as "active".</p>
                            <p>• Count includes all 6 levels of your downline.</p>
                            <p>• Each tier is paid once per cycle. Claim any time within the 7 days.</p>
                        </div>
                    </div>
                )}
            </section>
        </Layout>
    );
}
