"use client";

import React, { useEffect, useState, useContext } from "react";
import { IoIosArrowBack } from "react-icons/io";
import StakeHistory from "../components/StakeHistory";
import { motion } from "framer-motion";
import Popup from "../components/Popup";
import Image from "next/image";
import Layout from "../components/Layout";
import { useRouter } from "next/navigation";
import Loading from "../components/Loading";
import { UserContext } from "../helpers/UserContext";

const remarkColors = {
    win:      { bg_color: "#EBFFF3", remark_color: "green" },
    lose:     { bg_color: "#FFECEC", remark_color: "red" },
    canceled: { bg_color: "#FFECEC", remark_color: "red" },
};

/* ── small inline shield SVG ─────────────────────────────────── */
function Shield({ logo, onError }) {
    return (
        <div style={{ position: "relative", width: 48, height: 56, flexShrink: 0 }}>
            <svg width="48" height="56" viewBox="0 0 48 56" fill="none">
                <path d="M24 2L3 10V28C3 40 12 51 24 55C36 51 45 40 45 28V10L24 2Z"
                    fill="url(#sf)" stroke="url(#ss)" strokeWidth="1.5" />
                <defs>
                    <linearGradient id="sf" x1="3" y1="2" x2="45" y2="55" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#1535a0" />
                        <stop offset="100%" stopColor="#071060" />
                    </linearGradient>
                    <linearGradient id="ss" x1="3" y1="2" x2="45" y2="55" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#f5d060" />
                        <stop offset="100%" stopColor="#c88000" />
                    </linearGradient>
                </defs>
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingTop: 4 }}>
                {logo
                    ? <Image src={logo} onError={onError} alt="team" width={28} height={28} style={{ objectFit: "contain" }} />
                    : null
                }
            </div>
        </div>
    );
}

/* ── Page ──────────────────────────────────────────────────────── */
export default function Page() {
    const [swipe, setSwipe] = useState(true);
    const [iShow, setShow] = useState(false);
    const [pendingMatches, updatePendingMatches] = useState([]);
    const [settledMatches, updateSettledMatches] = useState([]);
    const [fixedDeposit, updateFixedDeposit] = useState([]);
    const [isDltMatch, setDltMatch] = useState({});
    const [loading, setLoading] = useState(true);
    const { getBalance } = useContext(UserContext);
    const [disabled, setDisabled] = useState(false);
    const router = useRouter();

    const showPopup = (match) => { setDltMatch(match); setShow(true); };
    const cancel = () => setShow(false);

    const backBtn = async () => {
        setDisabled(true);
        try {
            let res = await fetch("/api/stake", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ StakeId: isDltMatch.StakeId, StartsAt: isDltMatch.StartsAt }),
            });
            await res.json();
            setShow(false);
            getStakeData();
        } catch (e) { console.log(e); }
        finally { setDisabled(false); }
    };

    async function getStakeData() {
        try {
            let res = await fetch("/api/stake");
            res = await res.json();
            if (res?.status === 200) {
                await getBalance();
                setLoading(false);
                updatePendingMatches(res?.data?.pendingMatches);
                updateSettledMatches(res?.data?.settledMatches);
                updateFixedDeposit(res?.data?.fixedDeposits);
            }
            if (res?.status === 302) router.push("/access/login");
        } catch { router.push("/access/login"); }
    }

    useEffect(() => { getStakeData(); }, []);

    return (
        <Layout>
            <div style={{ minHeight: "100vh", width: "100vw", position: "relative" }}>
                {loading && <Loading />}

                {/* Fixed background — stretches to fill the full device screen */}
                <img
                    src="/stakeListBg.png"
                    alt=""
                    aria-hidden="true"
                    style={{
                        position: "fixed",
                        top: 0, left: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "fill",   /* stretch to match device width × height */
                        zIndex: 0,
                        pointerEvents: "none",
                    }}
                />

                {/* Everything above the background */}
                <div style={{ position: "relative", zIndex: 1, minHeight: "100vh" }}>

                {/* Back button — fixed top-left over the image */}
                <button
                    onClick={() => router.back()}
                    style={{
                        position: "fixed", top: 14, left: 14, zIndex: 20,
                        display: "flex", alignItems: "center", gap: 4,
                        padding: "5px 12px", borderRadius: 999,
                        background: "rgba(0,40,160,0.80)",
                        border: "1.5px solid rgba(255,255,255,0.5)",
                        cursor: "pointer",
                    }}
                >
                    <IoIosArrowBack style={{ color: "white", fontSize: 14 }} />
                    <span style={{ color: "white", fontSize: 12, fontWeight: 700 }}>Back</span>
                </button>

                {/* Spacer — skips past branding area (top ~36% of stretched image = 36vh) */}
                <div style={{ height: "36vh" }} />

                {/* ── Tab switcher ──────────────────────────────────── */}
                <div style={{ padding: "10px 14px 8px", background: "rgba(0,10,60,0.0)" }}>
                    <div style={{
                        position: "relative", height: 46, borderRadius: 999,
                        background: "rgba(0,20,80,0.7)",
                        border: "1.5px solid rgba(255,255,255,0.18)",
                        display: "flex",
                        overflow: "hidden",
                    }}>
                        <motion.div
                            animate={{ left: swipe ? 3 : "50%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            style={{
                                position: "absolute", top: 3, bottom: 3,
                                width: "calc(50% - 6px)", borderRadius: 999,
                                background: "white",
                                boxShadow: "0 1px 6px rgba(0,0,0,0.25)",
                            }}
                        />
                        <div
                            onClick={() => setSwipe(true)}
                            style={{
                                width: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                                zIndex: 1, fontSize: 13, fontWeight: 700, cursor: "pointer",
                                color: swipe ? "#0a1f7a" : "white",
                            }}
                        >My Stake</div>
                        <div
                            onClick={() => setSwipe(false)}
                            style={{
                                width: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                                zIndex: 1, fontSize: 13, fontWeight: 700, cursor: "pointer",
                                color: !swipe ? "#0a1f7a" : "white",
                            }}
                        >History</div>
                    </div>
                </div>

                {/* ── Cards area ────────────────────────────────────── */}
                <div style={{ overflowY: "auto", paddingBottom: "6rem" }}>
                    {swipe ? (
                        <>
                            {pendingMatches?.map((m, i) => (
                                <StakeCard key={m?.StakeId || i} data={m} onCancel={() => showPopup(m)} />
                            ))}
                            {fixedDeposit?.map((item, i) => (
                                <FixedDepositCard key={i} data={item} />
                            ))}
                            {!loading && pendingMatches?.length === 0 && fixedDeposit?.length === 0 && (
                                <div style={{ height: 220, background: "url('/noData.svg') center/contain no-repeat", marginTop: 20 }} />
                            )}
                        </>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column-reverse" }}>
                            {settledMatches.map((m, i) => (
                                <StakeHistory
                                    key={m?.StakeId || i} data={m} id={m?.StakeId}
                                    result={m?.Remark}
                                    bgColor={remarkColors[m?.Remark]?.bg_color}
                                    resultbg={remarkColors[m?.Remark]?.remark_color}
                                />
                            ))}
                            {!loading && settledMatches.length === 0 && (
                                <div style={{ height: 220, background: "url('/noData.svg') center/contain no-repeat", marginTop: 20 }} />
                            )}
                        </div>
                    )}
                </div>

                {/* ── Cancel popup ──────────────────────────────────── */}
                <motion.div
                    animate={iShow ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    style={{ position: "fixed", inset: 0, zIndex: 50, background: "white", transformOrigin: "center" }}
                >
                    <Popup
                        image="/cancel.svg" condtions="Cancelled Success!"
                        onClick={backBtn} cancel={cancel} disabled={disabled}
                        Style={{ backgroundColor: disabled ? "#5A5A5A" : "#1A5FD6" }}
                    />
                </motion.div>

                </div>{/* end zIndex wrapper */}
            </div>
        </Layout>
    );
}

/* ── Stake Card ───────────────────────────────────────────────── */
function StakeCard({ data, onCancel }) {
    const [logoA, setLogoA] = useState(null);
    const [logoB, setLogoB] = useState(null);
    const [matchTime, setMatchTime] = useState(new Date());
    const [timeLeft, setTimeLeft] = useState({});
    const [showCancel, setShowCancel] = useState(false);
    const [disabled, setDisabled] = useState(false);
    const [stakeH, setStakeH] = useState(null);
    const [stakeM, setStakeM] = useState(null);

    useEffect(() => {
        setMatchTime(new Date(data?.StartsAt));
        setLogoA(data?.Team_a_logo);
        setLogoB(data?.Team_b_logo);
        const bt = new Date(data?.createdAt);
        if (!isNaN(bt.getTime())) { setStakeH(bt.getHours()); setStakeM(bt.getMinutes()); }
    }, []);

    useEffect(() => {
        const t = setTimeout(() => {
            const diff = +new Date(matchTime) - Date.now();
            if (diff > 0) {
                const mins = Math.floor((diff / 60000) % 60);
                setTimeLeft({ mins });
                setShowCancel(mins > 5);
            } else {
                setTimeLeft({});
                setShowCancel(false);
            }
        }, 1000);
        return () => clearTimeout(t);
    }, [timeLeft, matchTime]);

    const p = (n) => String(n ?? 0).padStart(2, "0");
    const stakeTimeStr = stakeH !== null ? `${p(stakeH)}:${p(stakeM)}` : "";

    return (
        <div style={{
            margin: "0 12px 14px",
            borderRadius: 16,
            overflow: "hidden",
            background: "linear-gradient(160deg, #1540b0 0%, #0d2878 60%, #0a1f60 100%)",
            border: "1.5px solid rgba(80,130,255,0.35)",
            boxShadow: "0 6px 28px rgba(0,0,0,0.55)",
        }}>
            {/* Pending badge */}
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 6px" }}>
                <div style={{
                    background: "linear-gradient(90deg, #c88000, #f5d060, #c88000)",
                    padding: "5px 36px", borderRadius: 999,
                    boxShadow: "0 2px 12px rgba(200,130,0,0.5)",
                }}>
                    <span style={{ color: "white", fontWeight: 900, fontSize: 17, fontStyle: "italic", textShadow: "0 1px 4px rgba(0,0,0,0.4)" }}>
                        Pending
                    </span>
                </div>
            </div>

            {/* Teams row: Shield · TeamBadge · VS · TeamBadge · Shield */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 12px 10px", gap: 4 }}>
                <Shield logo={logoA} onError={() => setLogoA(null)} />

                <div style={{
                    flex: 1, background: "rgba(10,30,100,0.7)", border: "1px solid rgba(100,150,255,0.4)",
                    borderRadius: 10, padding: "6px 4px", textAlign: "center", minWidth: 0,
                }}>
                    <span style={{ color: "white", fontSize: 11, fontWeight: 700, wordBreak: "break-word", lineHeight: 1.2 }}>
                        {data?.Team_a || "Team A"}
                    </span>
                </div>

                <span style={{ color: "#f5d060", fontWeight: 900, fontSize: 18, flexShrink: 0, padding: "0 4px", textShadow: "0 0 10px rgba(240,180,0,0.6)" }}>
                    VS
                </span>

                <div style={{
                    flex: 1, background: "rgba(10,30,100,0.7)", border: "1px solid rgba(100,150,255,0.4)",
                    borderRadius: 10, padding: "6px 4px", textAlign: "center", minWidth: 0,
                }}>
                    <span style={{ color: "white", fontSize: 11, fontWeight: 700, wordBreak: "break-word", lineHeight: 1.2 }}>
                        {data?.Team_b || "Team B"}
                    </span>
                </div>

                <Shield logo={logoB} onError={() => setLogoB(null)} />
            </div>

            {/* Info section */}
            <div style={{ background: "rgba(255,255,255,0.07)", margin: "0 10px 10px", borderRadius: 10, padding: "8px 10px" }}>
                {/* Stake ID | Time */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                    {/* Stake ID */}
                    <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1, minWidth: 0 }}>
                        <svg width="14" height="12" viewBox="0 0 14 12" fill="none" style={{ flexShrink: 0 }}>
                            <rect x="0.5" y="1.5" width="13" height="9" rx="1.5" stroke="#f5c000" strokeWidth="1.1"/>
                            <path d="M3.5 1.5V0.5M10.5 1.5V0.5" stroke="#f5c000" strokeWidth="1.1" strokeLinecap="round"/>
                            <path d="M4 6h6" stroke="#f5c000" strokeWidth="0.9" strokeLinecap="round"/>
                        </svg>
                        <span style={{ color: "white", fontSize: 10, fontWeight: 600, flexShrink: 0 }}>Stake ID :</span>
                        <div style={{ background: "white", borderRadius: 6, padding: "2px 6px", flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: 10, color: "#333", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {data?.StakeId || ""}
                            </span>
                        </div>
                    </div>

                    <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 14, flexShrink: 0 }}>|</span>

                    {/* Time */}
                    <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1 }}>
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
                            <circle cx="6" cy="6" r="5.2" stroke="#f5c000" strokeWidth="1.1"/>
                            <path d="M6 3V6L8 7.5" stroke="#f5c000" strokeWidth="1.1" strokeLinecap="round"/>
                        </svg>
                        <span style={{ color: "white", fontSize: 10, fontWeight: 600, flexShrink: 0 }}>Time :</span>
                        <div style={{ background: "white", borderRadius: 6, padding: "2px 6px", flex: 1 }}>
                            <span style={{ fontSize: 10, color: "#333" }}>{stakeTimeStr}</span>
                        </div>
                    </div>
                </div>

                {/* Extra info */}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginBottom: 2 }}>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Amount: <span style={{ color: "white", fontWeight: 600 }}>₹{Number(data?.BetAmount) / 100 || 0}</span></span>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Odds: <span style={{ color: "#00e676", fontWeight: 600 }}>{data?.Percentage}%</span></span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Score FT: <span style={{ color: "#ff5252", fontWeight: 700 }}>{data?.Score_a}-{data?.Score_b}</span></span>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Est. Income: <span style={{ color: "#00e676", fontWeight: 600 }}>
                        ₹{(() => { const b = Number(data?.BetAmount)/100; const g = b*data?.Percentage/100; return (g - g*0.05).toFixed(2); })()}
                    </span></span>
                </div>
            </div>

            {/* Cancellation button — always visible like in reference */}
            {showCancel && (
                <div style={{ padding: "0 10px 12px" }}>
                    <button
                        onClick={() => { setDisabled(true); setTimeout(() => setDisabled(false), 60000); onCancel(); }}
                        disabled={disabled}
                        style={{
                            width: "100%", padding: "10px 0", borderRadius: 999,
                            background: disabled ? "#666" : "linear-gradient(90deg, #aa0000, #ee1111, #aa0000)",
                            boxShadow: disabled ? "none" : "0 3px 14px rgba(180,0,0,0.5)",
                            color: "white", fontWeight: 900, fontSize: 15,
                            border: "none", cursor: disabled ? "not-allowed" : "pointer",
                            letterSpacing: "0.03em",
                        }}
                    >
                        Cancellation
                    </button>
                </div>
            )}
        </div>
    );
}

/* ── Fixed Deposit Card ───────────────────────────────────────── */
function FixedDepositCard({ data }) {
    const timeStr = new Date(data.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    return (
        <div style={{
            margin: "0 12px 14px", borderRadius: 16, overflow: "hidden",
            background: "linear-gradient(160deg, #1540b0 0%, #0d2878 60%, #0a1f60 100%)",
            border: "1.5px solid rgba(80,130,255,0.35)",
            boxShadow: "0 6px 28px rgba(0,0,0,0.55)",
        }}>
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 6px" }}>
                <div style={{ background: "linear-gradient(90deg, #c88000, #f5d060, #c88000)", padding: "5px 36px", borderRadius: 999 }}>
                    <span style={{ color: "white", fontWeight: 900, fontSize: 17, fontStyle: "italic" }}>Pending</span>
                </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 12px 10px", gap: 4 }}>
                <div style={{ width: 48, height: 56, borderRadius: "50%", border: "2px solid rgba(240,192,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.08)" }}>
                    <span style={{ color: "#f5d060", fontWeight: 900, fontSize: 13 }}>FD</span>
                </div>
                <div style={{ flex: 1, background: "rgba(10,30,100,0.7)", border: "1px solid rgba(100,150,255,0.4)", borderRadius: 10, padding: "6px 4px", textAlign: "center" }}>
                    <span style={{ color: "white", fontSize: 11, fontWeight: 700 }}>Fixed Deposit</span>
                </div>
                <span style={{ color: "#f5d060", fontWeight: 900, fontSize: 18, padding: "0 4px" }}>·</span>
                <div style={{ flex: 1, background: "rgba(10,30,100,0.7)", border: "1px solid rgba(100,150,255,0.4)", borderRadius: 10, padding: "6px 4px", textAlign: "center" }}>
                    <span style={{ color: "white", fontSize: 11, fontWeight: 700 }}>{data.Duration} days</span>
                </div>
                <div style={{ width: 48, height: 56, borderRadius: "50%", border: "2px solid rgba(240,192,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.08)" }}>
                    <span style={{ color: "#f5d060", fontWeight: 900, fontSize: 13 }}>FD</span>
                </div>
            </div>

            <div style={{ background: "rgba(255,255,255,0.07)", margin: "0 10px 12px", borderRadius: 10, padding: "8px 10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5.2" stroke="#f5c000" strokeWidth="1.1"/><path d="M6 3V6L8 7.5" stroke="#f5c000" strokeWidth="1.1" strokeLinecap="round"/></svg>
                    <span style={{ color: "white", fontSize: 10, fontWeight: 600 }}>Time :</span>
                    <div style={{ background: "white", borderRadius: 6, padding: "2px 8px" }}>
                        <span style={{ fontSize: 10, color: "#333" }}>{timeStr}</span>
                    </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginTop: 6 }}>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Amount: <span style={{ color: "white", fontWeight: 600 }}>₹{(Number(data?.Amount)/100).toFixed(2)}</span></span>
                    <span style={{ color: "rgba(200,220,255,0.7)" }}>Odds: <span style={{ color: "#00e676", fontWeight: 600 }}>{data?.Percent}%</span></span>
                </div>
            </div>
        </div>
    );
}
