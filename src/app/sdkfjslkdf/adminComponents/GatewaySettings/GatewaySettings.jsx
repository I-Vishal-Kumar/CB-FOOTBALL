"use client";
import React, { useState } from "react";
import { useFormState } from "react-dom";
import { updateGatewaySettings } from "./Action";
import { Listeners } from "../Bets/BetCard";

const initialState = { message: "" };

const Toggle = ({ label, name, defaultChecked }) => {
    const [on, setOn] = useState(defaultChecked);
    return (
        <div className="flex justify-between items-center py-2 border-b last:border-0">
            <span className="text-sm font-medium capitalize">{label}</span>
            <div className="flex items-center gap-3">
                <span className={`text-xs font-bold ${on ? "text-green-600" : "text-red-500"}`}>
                    {on ? "ON" : "OFF"}
                </span>
                {/* hidden field — always submitted with the current toggle state */}
                <input type="hidden" name={name} value={String(on)} />
                <button
                    type="button"
                    onClick={() => setOn((prev) => !prev)}
                    className={`w-11 h-6 rounded-full transition-colors duration-200 ${
                        on ? "bg-green-500" : "bg-gray-300"
                    }`}
                >
                    <span
                        className={`block w-5 h-5 mx-0.5 rounded-full bg-white shadow transition-transform duration-200 ${
                            on ? "translate-x-5" : "translate-x-0"
                        }`}
                    />
                </button>
            </div>
        </div>
    );
};

const PAYOUT_GATEWAYS = [
    { value: "jazpays",  label: "JazPays" },
    { value: "rynpay",   label: "RynPay" },
    { value: "astropay", label: "AstroPay" },
    { value: "omnipay",  label: "OmniPay" },
    { value: "manual",   label: "Manual (no auto-payout)" },
];

const GatewaySettings = ({ settings = {} }) => {
    const [state, formAction] = useFormState(updateGatewaySettings, initialState);
    const [payoutGateway, setPayoutGateway] = useState(settings?.PayoutGateway || "jazpays");
    const [telegramBotUrl, setTelegramBotUrl] = useState(settings?.TelegramBotUrl || "");

    return (
        <form action={formAction} className="px-3 py-2">
            <Toggle
                label="JazPays (Payment link 1)"
                name="JazpaysPayin"
                defaultChecked={settings?.JazpaysPayin !== false}
            />
            <Toggle
                label="RynPay (Payment link 5)"
                name="RynpayPayin"
                defaultChecked={settings?.RynpayPayin !== false}
            />
            <Toggle
                label="AstroPay (Payment link 6)"
                name="AstropayPayin"
                defaultChecked={settings?.AstropayPayin !== false}
            />
            <Toggle
                label="OmniPay (Payment link 7)"
                name="OmnipayPayin"
                defaultChecked={settings?.OmnipayPayin !== false}
            />
            <Toggle
                label="TopPay (Payment link 8)"
                name="ToppayPayin"
                defaultChecked={settings?.ToppayPayin !== false}
            />
            <Toggle
                label="Manual Deposit (Payment link 2 & 3)"
                name="ManualDeposit"
                defaultChecked={settings?.ManualDeposit !== false}
            />

            <Toggle
                label="UPI Withdrawal"
                name="UpiWithdrawal"
                defaultChecked={settings?.UpiWithdrawal !== false}
            />

            {/* ── Auto-payout gateway selector ── */}
            <div className="border-t pt-3 mt-1">
                <p className="text-xs font-bold text-gray-500 uppercase mb-2">Auto Withdrawal Gateway</p>
                <input type="hidden" name="PayoutGateway" value={payoutGateway} />
                <div className="grid grid-cols-1 gap-1">
                    {PAYOUT_GATEWAYS.map((gw) => (
                        <label
                            key={gw.value}
                            className={`flex items-center gap-2 px-3 py-2 rounded-md border cursor-pointer text-sm font-medium transition-colors ${
                                payoutGateway === gw.value
                                    ? "border-blue-500 bg-blue-50 text-blue-700"
                                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                            }`}
                        >
                            <input
                                type="radio"
                                name="_payoutGatewayRadio"
                                value={gw.value}
                                checked={payoutGateway === gw.value}
                                onChange={() => setPayoutGateway(gw.value)}
                                className="accent-blue-600"
                            />
                            {gw.label}
                            {payoutGateway === gw.value && (
                                <span className="ml-auto text-xs font-bold text-green-600">ACTIVE</span>
                            )}
                        </label>
                    ))}
                </div>
            </div>

            {/* ── Telegram Bot URL ── */}
            <div className="border-t pt-3 mt-1">
                <p className="text-xs font-bold text-gray-500 uppercase mb-2">Telegram Bot URL</p>
                <input type="hidden" name="TelegramBotUrl" value={telegramBotUrl} />
                <input
                    type="text"
                    value={telegramBotUrl}
                    onChange={(e) => setTelegramBotUrl(e.target.value)}
                    placeholder="https://your-telegram-bot.onrender.com"
                    className="w-full px-3 py-2 rounded-md border border-gray-200 text-sm focus:outline-none focus:border-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">Bot service URL for Telegram reward feature</p>
            </div>

            <button
                type="submit"
                className="mt-3 w-full py-1.5 rounded-md bg-blue-600 text-white text-sm font-semibold"
            >
                Save
            </button>
            <Listeners message={state?.message} />
        </form>
    );
};

export default GatewaySettings;
