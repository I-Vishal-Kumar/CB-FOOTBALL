"use client";

import { useState } from "react";
import {
  Send,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  KeyRound,
  X,
} from "lucide-react";
import { FaTelegram } from "react-icons/fa";
import CountryCodeSelect, { getDialCode } from "./CountryCodeSelect";

const TELEGRAM_REWARD = 10; // ₹ display amount

export default function TelegramRewardModal({ onClose }) {
  const [step, setStep] = useState("phone");
  const [countryIso, setCountryIso] = useState("IN");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [twoFaPassword, setTwoFaPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [earnedAmount, setEarnedAmount] = useState(TELEGRAM_REWARD);

  const dialCode = getDialCode(countryIso) || "91";
  const localDigits = phone.replace(/\D/g, "");
  const fullPhone = `+${dialCode}${localDigits}`;

  const handleSendOtp = async () => {
    setError("");
    if (!localDigits) {
      setError("Please enter your phone number");
      return;
    }
    if (localDigits.length < 6) {
      setError("Please enter a valid phone number");
      return;
    }
    const formatted = fullPhone;

    setLoading(true);
    try {
      const checkRes = await fetch(
        `/api/telegram?phone=${encodeURIComponent(formatted)}`
      );

      if (checkRes.ok) {
        const checkData = await checkRes.json();
        if (checkData.status === "active" || checkData.status === "expired") {
          setError(
            "This phone number is already registered. Please use a different number."
          );
          setLoading(false);
          return;
        }
        if (checkData.status === "pending_otp") {
          setStep("otp");
          setLoading(false);
          return;
        }
      }

      const loginRes = await fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", phone: formatted }),
      });
      const loginData = await loginRes.json();

      if (!loginRes.ok) {
        setError(loginData.detail || loginData.error || "Failed to send OTP");
        setLoading(false);
        return;
      }

      if (loginData.status === "already_logged_in") {
        setError(
          "This phone number is already registered. Please use a different number."
        );
        setLoading(false);
        return;
      }

      if (loginData.status === "code_sent") {
        setStep("otp");
      } else {
        setError("Unexpected response. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError("");
    if (!otp.trim()) {
      setError("Please enter the OTP");
      return;
    }
    setLoading(true);
    try {
      const formatted = fullPhone;
      const res = await fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          phone: formatted,
          code: otp.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.detail || data.error || "Invalid OTP. Please try again.");
        setLoading(false);
        return;
      }

      if (data.status === "2fa_required") {
        setStep("twofa");
        setLoading(false);
        return;
      }

      if (data.status === "ok") {
        await doClaimReward();
        return;
      }

      setError("Unexpected response. Please try again.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async () => {
    setError("");
    if (!twoFaPassword.trim()) {
      setError("Please enter your 2FA password");
      return;
    }
    setLoading(true);
    try {
      const formatted = fullPhone;
      const res = await fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_2fa",
          phone: formatted,
          password: twoFaPassword,
        }),
      });
      const data = await res.json();

      if (!res.ok || data.status !== "ok") {
        setError(
          data.detail || data.error || "Incorrect password. Please try again."
        );
        setLoading(false);
        return;
      }

      await doClaimReward();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  const doClaimReward = async () => {
    try {
      const res = await fetch("/api/telegram/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramPhone: fullPhone }),
      });
      const result = await res.json();
      if (result.success && result.data) {
        setEarnedAmount(result.data.amount);
        setStep("success");
      } else {
        setError(
          result.message || "Failed to credit reward. Please contact support."
        );
      }
    } catch {
      setError("Network error. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5 relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="size-5 text-slate-400" />
        </button>

        <div className="flex flex-col gap-4 pt-1 pb-2">
          <div className="flex justify-center">
            <div className="size-14 rounded-2xl bg-sky-50 flex items-center justify-center shadow-sm">
              <FaTelegram className="size-8 text-sky-500" />
            </div>
          </div>

          {step === "phone" && (
            <>
              <div className="text-center px-2">
                <p className="text-sm font-bold text-slate-800">
                  Connect Telegram & Earn
                </p>
                <p className="text-[0.65rem] text-slate-400 mt-1">
                  Verify your Telegram account to receive{" "}
                  <span className="font-semibold text-emerald-500">
                    ₹{TELEGRAM_REWARD}
                  </span>{" "}
                  as a reward.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[0.65rem] font-semibold text-slate-600 pl-1">
                  Phone Number
                </label>
                <div className="flex flex-wrap items-stretch gap-2">
                  <CountryCodeSelect value={countryIso} onChange={setCountryIso} />
                  <div className="flex flex-1 min-w-[8rem] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-sky-400 focus-within:bg-white transition-colors">
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setError("");
                      }}
                      placeholder="9876543210"
                      className="flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-300 outline-none"
                      onKeyDown={(e) => e.key === "Enter" && handleSendOtp()}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 pl-1">
                  Select your country code, then enter your Telegram number
                  (without the code).
                </p>
              </div>

              {error && (
                <p className="text-[0.65rem] text-red-500 bg-red-50 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                onClick={handleSendOtp}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-[0.98] disabled:opacity-60 text-white py-3 text-xs font-semibold transition-all"
              >
                {loading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                {loading ? "Sending OTP…" : "Send OTP"}
              </button>
            </>
          )}

          {step === "otp" && (
            <>
              <div className="text-center px-2">
                <p className="text-sm font-bold text-slate-800">Enter OTP</p>
                <p className="text-[0.65rem] text-slate-400 mt-1">
                  Enter the code Telegram sent to{" "}
                  <span className="font-medium text-slate-700">{fullPhone}</span>
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[0.65rem] font-semibold text-slate-600 pl-1">
                  Verification Code
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-sky-400 focus-within:bg-white transition-colors">
                  <KeyRound className="size-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value);
                      setError("");
                    }}
                    placeholder="123456"
                    className="flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-300 outline-none tracking-widest"
                    onKeyDown={(e) => e.key === "Enter" && handleVerifyOtp()}
                  />
                </div>
              </div>

              {error && (
                <p className="text-[0.65rem] text-red-500 bg-red-50 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setStep("phone");
                    setError("");
                    setOtp("");
                  }}
                  className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-semibold text-slate-600 active:scale-[0.98] transition-transform"
                >
                  Back
                </button>
                <button
                  onClick={handleVerifyOtp}
                  disabled={loading}
                  className="flex-[2] flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-[0.98] disabled:opacity-60 text-white py-3 text-xs font-semibold transition-all"
                >
                  {loading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-4" />
                  )}
                  {loading ? "Verifying…" : "Verify"}
                </button>
              </div>
            </>
          )}

          {step === "twofa" && (
            <>
              <div className="text-center px-2">
                <p className="text-sm font-bold text-slate-800">2FA Password</p>
                <p className="text-[0.65rem] text-slate-400 mt-1">
                  Your account has two-factor authentication enabled. Enter your
                  cloud password.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[0.65rem] font-semibold text-slate-600 pl-1">
                  Cloud Password
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-sky-400 focus-within:bg-white transition-colors">
                  <ShieldCheck className="size-4 text-slate-400 shrink-0" />
                  <input
                    type="password"
                    value={twoFaPassword}
                    onChange={(e) => {
                      setTwoFaPassword(e.target.value);
                      setError("");
                    }}
                    placeholder="Your 2FA password"
                    className="flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-300 outline-none"
                    onKeyDown={(e) => e.key === "Enter" && handleVerify2FA()}
                  />
                </div>
              </div>

              {error && (
                <p className="text-[0.65rem] text-red-500 bg-red-50 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                onClick={handleVerify2FA}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-[0.98] disabled:opacity-60 text-white py-3 text-xs font-semibold transition-all"
              >
                {loading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                {loading ? "Verifying…" : "Confirm"}
              </button>
            </>
          )}

          {step === "success" && (
            <div className="flex flex-col items-center gap-3 py-2">
              <div className="size-16 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="size-9 text-emerald-500" />
              </div>
              <div className="text-center">
                <p className="text-sm font-bold text-slate-800">
                  Telegram Verified!
                </p>
                <p className="text-[0.65rem] text-slate-400 mt-1">
                  Your Telegram account has been linked successfully.
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50 border border-emerald-100 px-6 py-4 text-center">
                <p className="text-[0.65rem] text-emerald-600 font-medium">
                  Reward Credited
                </p>
                <p className="text-2xl font-bold text-emerald-600 mt-0.5">
                  +₹{earnedAmount}
                </p>
              </div>
              <button
                onClick={onClose}
                className="w-full rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] py-3 text-xs font-semibold text-slate-700 transition-all"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
