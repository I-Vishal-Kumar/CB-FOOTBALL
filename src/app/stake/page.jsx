"use client";

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL;

import React, { useEffect, useState, useRef, useContext } from "react";
import { IoIosArrowBack } from "react-icons/io";
import StakeHistory from "../components/StakeHistory";
import { motion } from "framer-motion";
import Popup from "../components/Popup";
import Image from "next/image";
import Layout from "../components/Layout";
import { useRouter } from "next/navigation";
import Loading from "../components/Loading";
import { UserContext } from "../helpers/UserContext";

const variantOne = {
    visible: { opacity: 1 },
    hidden: { opacity: 0 },
    justifyCenter: { justifyContent: "end" },
    justifyCenterTwo: { justifyContent: "start" },
    showPopup: { scale: 1, opacity: 1 },
    hidePopup: { scale: 0, opacity: 0 },
};

const remarkColors = {
    win:      { bg_color: "#EBFFF3", remark_color: "green" },
    lose:     { bg_color: "#FFECEC", remark_color: "red" },
    canceled: { bg_color: "#FFECEC", remark_color: "red" },
};

function ShieldIcon({ logo, onError }) {
    return (
        <div className="relative flex items-center justify-center">
            <svg width="58" height="68" viewBox="0 0 58 68" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M29 2L4 12V34C4 48.5 15 61 29 66C43 61 54 48.5 54 34V12L29 2Z"
                    fill="url(#shieldGrad)" stroke="url(#shieldBorder)" strokeWidth="2" />
                <defs>
                    <linearGradient id="shieldGrad" x1="4" y1="2" x2="54" y2="66" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#1a3a8a" />
                        <stop offset="100%" stopColor="#0d1f5c" />
                    </linearGradient>
                    <linearGradient id="shieldBorder" x1="4" y1="2" x2="54" y2="66" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#f0c040" />
                        <stop offset="100%" stopColor="#c88000" />
                    </linearGradient>
                </defs>
            </svg>
            <div className="absolute inset-0 flex items-center justify-center pt-1">
                {logo ? (
                    <Image src={logo} onError={onError} alt="team" width={32} height={32} className="object-contain" />
                ) : (
                    <div className="w-7 h-7 rounded-full bg-blue-400/40 flex items-center justify-center">
                        <span className="text-white text-[10px] font-bold">?</span>
                    </div>
                )}
            </div>
        </div>
    );
}

function Page() {
    const [swipe, setSwipe] = useState(true);
    const [iShow, setShow] = useState(false);
    const [pendingMatches, updatePendingMatches] = useState([]);
    const [settledMatches, updateSettledMatches] = useState([]);
    const [fixedDeposit, updateFixedDeposit] = useState([]);
    const [isDltMatch, setDltMatch] = useState([]);
    const [amounts, setAmounts] = useState();
    const [loading, setLoading] = useState(true);
    const { getAlert, getBalance } = useContext(UserContext);
    const [disabled, setDisabled] = useState(false);

    let router = useRouter();

    const showPopup = async (match) => {
        setDltMatch(match);
        setShow(true);
    };

    const backBtn = async () => {
        setDisabled(true);
        try {
            let body = { StakeId: isDltMatch.StakeId, StartsAt: isDltMatch.StartsAt };
            let res = await fetch(`/api/stake`, {
                method: "POST",
                headers: { "content-type": "applicaiton/json" },
                body: JSON.stringify(body),
            });
            res = await res.json();
            setShow(false);
            await getStakeData();
        } catch (error) {
            console.log(error);
        } finally {
            setDisabled(false);
        }
    };

    function cancel() {
        setShow(false);
    }

    async function getStakeData() {
        try {
            let res = await fetch(`/api/stake`);
            res = await res.json();

            if (res?.status === 200) {
                await getBalance();
                setLoading(false);
                updatePendingMatches(res?.data?.pendingMatches);
                updateSettledMatches(res?.data?.settledMatches);
                updateFixedDeposit(res?.data?.fixedDeposits);
                const bettingAmounts = res?.data?.pendingMatches.map((item) => item.BetAmount);
                const totalBettingAmount = bettingAmounts.reduce((total, amount) => total + amount, 0);
                setAmounts(totalBettingAmount);
            }
            if (res?.status === 302) router.push("/access/login");
        } catch (error) {
            router.push("/access/login");
        }
    }

    useEffect(() => {
        getStakeData();
    }, []);

    return (
        <Layout>
            <div className="min-h-screen w-screen" style={{ background: "linear-gradient(180deg, #001040 0%, #002080 40%, #001040 100%)" }}>
                {loading && <Loading />}

                {/* Hero Header */}
                <div className="relative overflow-hidden" style={{ height: "200px" }}>
                    <Image
                        src="/homeBg.jpg"
                        alt="stadium"
                        fill
                        className="object-cover object-top"
                        priority
                    />
                    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,10,60,0.3) 0%, rgba(0,10,60,0.85) 100%)" }} />

                    {/* Back button */}
                    <button
                        onClick={() => router.back()}
                        className="absolute top-4 left-4 z-10 flex items-center gap-1 px-3 py-1.5 rounded-full"
                        style={{ background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.4)" }}
                    >
                        <IoIosArrowBack className="text-white text-sm" />
                        <span className="text-white text-xs font-semibold">Back</span>
                    </button>

                    {/* Chelsea Branding */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pb-2">
                        <div className="flex items-center gap-3 mb-1">
                            <Image src="/logo.png" alt="Chelsea" width={44} height={44} className="drop-shadow-lg" />
                            <div className="flex flex-col items-start">
                                <span className="text-white font-black text-xl leading-none tracking-wider" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
                                    CHELSEA
                                </span>
                                <div className="px-3 py-0.5 rounded-sm" style={{ background: "linear-gradient(90deg, #1a5fd6, #0d3ea8)" }}>
                                    <span className="text-white font-bold text-xs tracking-[0.2em]">FOOTBALL</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                            <svg width="28" height="20" viewBox="0 0 28 20"><path d="M2 10 Q5 2 10 4 Q14 6 14 10 Q14 6 18 4 Q23 2 26 10 Q23 18 18 16 Q14 14 14 10 Q14 14 10 16 Q5 18 2 10Z" fill="none" stroke="#00bfff" strokeWidth="1.5"/></svg>
                            <span className="font-bold text-xl italic" style={{ color: "#00e5ff", textShadow: "0 0 12px rgba(0,200,255,0.8), 0 2px 4px rgba(0,0,0,0.9)" }}>
                                Stake List
                            </span>
                            <svg width="28" height="20" viewBox="0 0 28 20"><path d="M2 10 Q5 2 10 4 Q14 6 14 10 Q14 6 18 4 Q23 2 26 10 Q23 18 18 16 Q14 14 14 10 Q14 14 10 16 Q5 18 2 10Z" fill="none" stroke="#00bfff" strokeWidth="1.5"/></svg>
                        </div>
                    </div>
                </div>

                {/* Tab Switcher */}
                <div className="px-4 py-3" style={{ background: "rgba(0,16,64,0.95)" }}>
                    <div className="relative h-[46px] rounded-full flex" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)" }}>
                        <motion.div
                            animate={swipe ? { left: "2px" } : { left: "50%" }}
                            transition={{ type: "spring", stiffness: 300, damping: 30 }}
                            className="absolute top-[2px] bottom-[2px] w-[calc(50%-4px)] rounded-full bg-white shadow-md"
                            style={{ position: "absolute" }}
                        />
                        <div
                            className="w-1/2 flex items-center justify-center z-10 text-sm font-bold cursor-pointer"
                            style={{ color: swipe ? "#1a3a8a" : "white" }}
                            onClick={() => setSwipe(true)}
                        >
                            My Stake
                        </div>
                        <div
                            className="w-1/2 flex items-center justify-center z-10 text-sm font-bold cursor-pointer"
                            style={{ color: !swipe ? "#1a3a8a" : "white" }}
                            onClick={() => setSwipe(false)}
                        >
                            History
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="h-[calc(100vh-310px)] overflow-y-auto pb-6">
                    {swipe ? (
                        <div className="w-full pb-[5rem]">
                            {pendingMatches?.map((match, idx) => (
                                <Stake key={match?.StakeId || idx} data={match} onClick={() => showPopup(match)} />
                            ))}
                            {fixedDeposit?.map((item, idx) => (
                                <div key={idx}>
                                    <FixedDeposit data={item} />
                                </div>
                            ))}
                            {pendingMatches?.length === 0 && fixedDeposit?.length === 0 && !loading && (
                                <p
                                    style={{ background: "url(./noData.svg) center no-repeat" }}
                                    className="h-[200px] w-full"
                                />
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col-reverse w-full pb-[5rem]">
                            {settledMatches.map((match, idx) => (
                                <StakeHistory
                                    data={match}
                                    key={match?.StakeId || idx}
                                    id={match?.StakeId}
                                    result={match?.Remark}
                                    bgColor={remarkColors[match?.Remark]?.bg_color}
                                    resultbg={remarkColors[match?.Remark]?.remark_color}
                                />
                            ))}
                            {settledMatches?.length <= 0 && (
                                <p
                                    style={{ background: "url(./noData.svg) center no-repeat" }}
                                    className="h-[200px] w-full"
                                />
                            )}
                        </div>
                    )}
                </div>

                {/* Cancel Popup */}
                <motion.div
                    variants={variantOne}
                    animate={iShow ? "showPopup" : "hidePopup"}
                    transition={{ duration: 0.5 }}
                    className="bg-white h-screen w-screen absolute top-0 left-0 opacity-0 scale-0 z-[6]"
                >
                    <Popup
                        image="/cancel.svg"
                        condtions="Cancelled Success!"
                        onClick={() => backBtn()}
                        cancel={() => cancel()}
                        disabled={disabled}
                        Style={{ backgroundColor: disabled ? "#5A5A5A" : "#1A5FD6" }}
                    />
                </motion.div>
            </div>
        </Layout>
    );
}

export default Page;

function Stake({ onClick, data }) {
    const [Team_a_logo, update_logo_a] = useState(null);
    const [Team_b_logo, update_logo_b] = useState(null);
    const [MatchStartTime, updateTime] = useState(new Date());
    const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());
    const [showCancelButton, setShowCancelButton] = useState(false);
    const [disabled, setDisabled] = useState(false);
    const [stakeTime, setStakeTime] = useState(null);
    const [stakeMin, setStakeMin] = useState(null);

    useEffect(() => {
        const MatchTime = new Date(data?.StartsAt);
        const betTime = new Date(data?.createdAt);

        if (!isNaN(betTime.getTime())) {
            setStakeTime(betTime.getHours());
            setStakeMin(betTime.getMinutes());
        }

        updateTime(MatchTime);
        update_logo_a(data?.Team_a_logo);
        update_logo_b(data?.Team_b_logo);
    }, []);

    function calculateTimeLeft() {
        const difference = +new Date(MatchStartTime) - +new Date();
        let timeLeft = {};
        if (difference > 0) {
            timeLeft = {
                days: Math.floor(difference / (1000 * 60 * 60 * 24)),
                hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
                minutes: Math.floor((difference / 1000 / 60) % 60),
                seconds: Math.floor((difference / 1000) % 60),
            };
        }
        return timeLeft;
    }

    useEffect(() => {
        const timer = setTimeout(() => {
            setTimeLeft(calculateTimeLeft());
            if (timeLeft.minutes > 5) {
                setShowCancelButton(true);
            } else {
                setShowCancelButton(false);
            }
        }, 1000);
        return () => clearTimeout(timer);
    }, [timeLeft]);

    const btnControl = () => {
        setDisabled(true);
        setTimeout(() => setDisabled(false), 60000);
        onClick();
    };

    const padded = (n) => String(n).padStart(2, "0");
    const matchTimeStr = `${padded(MatchStartTime.getHours())}:${padded(MatchStartTime.getMinutes())}`;
    const stakeTimeStr = stakeTime !== null ? `${padded(stakeTime)}:${padded(stakeMin)}` : "--:--";

    return (
        <div
            className="w-[90%] mx-auto mb-3 mt-3 rounded-2xl overflow-hidden"
            style={{
                background: "linear-gradient(135deg, #0d2060 0%, #1a3fa0 50%, #0d2060 100%)",
                border: "1px solid rgba(100,150,255,0.35)",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
        >
            {/* Pending badge */}
            <div className="flex justify-center pt-3 pb-2">
                <span
                    className="px-8 py-1 rounded-full text-white font-black text-sm tracking-wide"
                    style={{ background: "linear-gradient(90deg, #d4a000, #f0c000, #d4a000)", boxShadow: "0 2px 8px rgba(200,150,0,0.5)" }}
                >
                    Pending
                </span>
            </div>

            {/* League name */}
            {data?.LeagueName && (
                <p className="text-center text-[10px] text-blue-200 font-semibold mb-1 px-4">{data.LeagueName}</p>
            )}

            {/* Teams */}
            <div className="flex justify-between items-center px-4 py-2">
                <div className="flex flex-col items-center w-[38%]">
                    <ShieldIcon logo={Team_a_logo} onError={() => update_logo_a(null)} />
                    <p className="text-white text-[11px] font-bold text-center mt-1 leading-tight line-clamp-2">
                        {data?.Team_a || "Team A"}
                    </p>
                </div>

                <div className="flex flex-col items-center">
                    <span className="text-white font-black text-xl" style={{ textShadow: "0 0 10px rgba(255,255,255,0.5)" }}>VS</span>
                    <span className="text-blue-200 text-[10px] font-semibold mt-0.5">{matchTimeStr}</span>
                    <span className="text-blue-300 text-[9px]">
                        {MatchStartTime.getDate()}{MatchStartTime.toDateString().slice(3, 8)}
                    </span>
                </div>

                <div className="flex flex-col items-center w-[38%]">
                    <ShieldIcon logo={Team_b_logo} onError={() => update_logo_b(null)} />
                    <p className="text-white text-[11px] font-bold text-center mt-1 leading-tight line-clamp-2">
                        {data?.Team_b || "Team B"}
                    </p>
                </div>
            </div>

            {/* Divider */}
            <div className="mx-4 my-1" style={{ height: "1px", background: "rgba(255,255,255,0.15)" }} />

            {/* Stake ID and Time row */}
            <div className="flex justify-between items-center px-4 py-2">
                <div className="flex items-center gap-1.5">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                        <rect x="1" y="3" width="12" height="8" rx="1.5" stroke="#f0c000" strokeWidth="1.2"/>
                        <path d="M4 3V2M10 3V2" stroke="#f0c000" strokeWidth="1.2" strokeLinecap="round"/>
                        <path d="M5 7h4M7 6v2" stroke="#f0c000" strokeWidth="1" strokeLinecap="round"/>
                    </svg>
                    <span className="text-blue-200 text-[10px]">Stake ID :</span>
                    <span className="text-white text-[10px] font-bold">{data?.StakeId}</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                        <circle cx="6.5" cy="6.5" r="5.5" stroke="#f0c000" strokeWidth="1.2"/>
                        <path d="M6.5 3.5V6.5L8.5 8" stroke="#f0c000" strokeWidth="1.2" strokeLinecap="round"/>
                    </svg>
                    <span className="text-blue-200 text-[10px]">Time :</span>
                    <span className="text-white text-[10px] font-bold">{stakeTimeStr}</span>
                </div>
            </div>

            {/* Additional info */}
            <div className="px-4 pb-1 space-y-1">
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Stake Amount</span>
                    <span className="text-white font-semibold">₹{Number(data?.BetAmount) / 100 || 0}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Estimated Income</span>
                    <span className="font-semibold" style={{ color: "#00e676" }}>
                        ₹{(((Number(data?.BetAmount) / 100) * data?.Percentage) / 100 - ((((Number(data?.BetAmount) / 100) * data?.Percentage) / 100) * 5) / 100).toFixed(2) || 0}
                    </span>
                </div>
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Score FT</span>
                    <span className="font-bold" style={{ color: "#ff5252" }}>{data?.Score_a}-{data?.Score_b}</span>
                    <span className="text-blue-200">Odds</span>
                    <span className="font-semibold" style={{ color: "#00e676" }}>{data?.Percentage}%</span>
                </div>
            </div>

            {/* Cancel button */}
            {showCancelButton && (
                <div className="px-4 pb-4 pt-2">
                    <button
                        onClick={btnControl}
                        disabled={disabled}
                        className="w-full py-2.5 rounded-full font-black text-white text-sm tracking-wide"
                        style={{
                            background: disabled ? "#555" : "linear-gradient(90deg, #cc0000, #ff2222, #cc0000)",
                            boxShadow: disabled ? "none" : "0 3px 12px rgba(200,0,0,0.5)",
                        }}
                    >
                        Cancellation
                    </button>
                </div>
            )}
        </div>
    );
}

function FixedDeposit({ data }) {
    return (
        <div
            className="w-[90%] mx-auto mb-3 mt-3 rounded-2xl overflow-hidden"
            style={{
                background: "linear-gradient(135deg, #0d2060 0%, #1a3fa0 50%, #0d2060 100%)",
                border: "1px solid rgba(100,150,255,0.35)",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
        >
            {/* Pending badge */}
            <div className="flex justify-center pt-3 pb-2">
                <span
                    className="px-8 py-1 rounded-full text-white font-black text-sm tracking-wide"
                    style={{ background: "linear-gradient(90deg, #d4a000, #f0c000, #d4a000)", boxShadow: "0 2px 8px rgba(200,150,0,0.5)" }}
                >
                    Pending
                </span>
            </div>

            <p className="text-center text-blue-200 text-xs font-bold mb-3">Fixed Deposit</p>

            <div className="flex justify-between items-center px-6 py-2">
                <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.1)", border: "2px solid rgba(240,192,0,0.6)" }}>
                        <span className="text-yellow-300 font-black text-sm">FD</span>
                    </div>
                </div>
                <div className="flex flex-col items-center">
                    <span className="text-white font-black text-xl">VS</span>
                    <span className="text-blue-200 text-[10px] font-semibold">
                        {new Date(data.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <span className="text-blue-300 text-[9px]">{data.Duration} days</span>
                </div>
                <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.1)", border: "2px solid rgba(240,192,0,0.6)" }}>
                        <span className="text-yellow-300 font-black text-sm">FD</span>
                    </div>
                </div>
            </div>

            <div className="mx-4 my-1" style={{ height: "1px", background: "rgba(255,255,255,0.15)" }} />

            <div className="flex justify-between items-center px-4 py-2">
                <div className="flex items-center gap-1.5">
                    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                        <circle cx="6.5" cy="6.5" r="5.5" stroke="#f0c000" strokeWidth="1.2"/>
                        <path d="M6.5 3.5V6.5L8.5 8" stroke="#f0c000" strokeWidth="1.2" strokeLinecap="round"/>
                    </svg>
                    <span className="text-blue-200 text-[10px]">Time :</span>
                    <span className="text-white text-[10px] font-bold">
                        {new Date(data.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                </div>
            </div>

            <div className="px-4 pb-4 space-y-1">
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Stake Amount</span>
                    <span className="text-white font-semibold">₹{Number(data?.Amount).toFixed(2) / 100 || 0}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Estimated Income</span>
                    <span className="font-semibold" style={{ color: "#00e676" }}>
                        ₹{(data.Amount / 100) * Math.pow(1 + Number(data.Percent) / 100, Number(data.Duration)).toFixed(2) || 0}
                    </span>
                </div>
                <div className="flex justify-between text-[10px]">
                    <span className="text-blue-200">Odds</span>
                    <span className="font-semibold" style={{ color: "#00e676" }}>{data?.Percent}%</span>
                </div>
            </div>
        </div>
    );
}
