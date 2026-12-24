"use client";
import React, { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { FaEdit, FaSave } from "react-icons/fa";
import { updateHighValueBet } from "./HighValueAction";

const initialState = { message: "" };

function SubmitBtn() {
    const { pending } = useFormStatus();
    return (
        <button
            type="submit"
            disabled={pending}
            className="bg-blue-600 disabled:bg-blue-400 rounded-md text-white px-2 py-1 text-[0.6rem] font-bold"
        >
            {pending ? "..." : "Save"}
        </button>
    );
}

const HighValueBetCard = ({ bet }) => {
    const [editing, setEditing] = useState(false);
    const [scoreA, setScoreA] = useState(bet.Score_a);
    const [scoreB, setScoreB] = useState(bet.Score_b);
    const [resultA, setResultA] = useState(bet.Result_a);
    const [resultB, setResultB] = useState(bet.Result_b);
    const [state, formAction] = useFormState(updateHighValueBet, initialState);

    const amount = (bet.BetAmount / 100).toLocaleString("en-IN");
    const status = bet.Status === 0 ? "Pending" : bet.Status === 1 ? "Settled" : "Cancelled";
    const statusColor = bet.Status === 0 ? "text-yellow-600 bg-yellow-50" : bet.Status === 1 ? "text-green-600 bg-green-50" : "text-red-600 bg-red-50";
    const date = new Date(bet.createdAt);
    const dateStr = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;

    return (
        <form action={formAction} className="border-b last:border-0 px-3 py-2.5">
            <input type="hidden" name="betId" value={bet._id} />
            <input type="hidden" name="Score_a" value={scoreA} />
            <input type="hidden" name="Score_b" value={scoreB} />
            <input type="hidden" name="Result_a" value={resultA} />
            <input type="hidden" name="Result_b" value={resultB} />

            <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-[0.7rem] font-bold text-gray-800">
                        <span className="truncate">{bet.UserName}</span>
                        <span className={`text-[0.6rem] px-1.5 py-0.5 rounded-full font-semibold ${statusColor}`}>
                            {status}
                        </span>
                    </div>
                    <div className="text-[0.6rem] text-gray-500 mt-0.5 truncate">
                        {bet.Team_a} vs {bet.Team_b} &middot; {bet.LeagueName}
                    </div>
                    <div className="text-[0.6rem] text-gray-400">
                        StakeId: {bet.StakeId} &middot; {dateStr}
                    </div>
                </div>
                <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-gray-900">₹{amount}</div>
                    <div className="text-[0.6rem] text-gray-400">{bet.Percentage}%</div>
                </div>
            </div>

            <div className="mt-2 grid grid-cols-5 gap-2 items-center text-[0.6rem]">
                <div className="text-center">
                    <div className="text-gray-400 font-semibold mb-0.5">Own A</div>
                    <input
                        type="number"
                        value={scoreA}
                        onChange={(e) => setScoreA(Number(e.target.value))}
                        disabled={!editing}
                        className={`w-full text-center py-1 rounded border ${editing ? "border-blue-400 bg-white" : "border-gray-200 bg-gray-50"} disabled:opacity-60`}
                    />
                </div>
                <div className="text-center">
                    <div className="text-gray-400 font-semibold mb-0.5">Own B</div>
                    <input
                        type="number"
                        value={scoreB}
                        onChange={(e) => setScoreB(Number(e.target.value))}
                        disabled={!editing}
                        className={`w-full text-center py-1 rounded border ${editing ? "border-blue-400 bg-white" : "border-gray-200 bg-gray-50"} disabled:opacity-60`}
                    />
                </div>
                <div className="text-center">
                    <div className="text-gray-400 font-semibold mb-0.5">Res A</div>
                    <input
                        type="number"
                        value={resultA}
                        onChange={(e) => setResultA(Number(e.target.value))}
                        disabled={!editing}
                        className={`w-full text-center py-1 rounded border ${editing ? "border-blue-400 bg-white" : "border-gray-200 bg-gray-50"} disabled:opacity-60`}
                    />
                </div>
                <div className="text-center">
                    <div className="text-gray-400 font-semibold mb-0.5">Res B</div>
                    <input
                        type="number"
                        value={resultB}
                        onChange={(e) => setResultB(Number(e.target.value))}
                        disabled={!editing}
                        className={`w-full text-center py-1 rounded border ${editing ? "border-blue-400 bg-white" : "border-gray-200 bg-gray-50"} disabled:opacity-60`}
                    />
                </div>
                <div className="flex items-end justify-center gap-1 pb-0.5">
                    <button
                        type="button"
                        onClick={() => setEditing((p) => !p)}
                        className={`p-1.5 rounded ${editing ? "bg-orange-100 text-orange-600" : "bg-gray-100 text-gray-500"}`}
                    >
                        <FaEdit className="size-3" />
                    </button>
                    {editing && <SubmitBtn />}
                </div>
            </div>

            {bet.Remark && (
                <div className="mt-1 text-[0.6rem] text-gray-400">
                    Remark: <span className="font-semibold text-gray-600">{bet.Remark}</span>
                </div>
            )}
            {state?.message && (
                <p className="text-[0.6rem] mt-1 text-red-500 font-semibold">{state.message}</p>
            )}
        </form>
    );
};

export default HighValueBetCard;
