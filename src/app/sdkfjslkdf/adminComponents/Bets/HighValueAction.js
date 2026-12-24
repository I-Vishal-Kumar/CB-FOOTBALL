"use server";

import { connect } from "@/app/modals/dbConfig";
import { BET } from "@/app/modals/modal";
import { revalidatePath } from "next/cache";

export async function updateHighValueBet(prevState, formData) {
    try {
        await connect();
        const betId = formData.get("betId");
        const Score_a = Number(formData.get("Score_a"));
        const Score_b = Number(formData.get("Score_b"));
        const Result_a = Number(formData.get("Result_a"));
        const Result_b = Number(formData.get("Result_b"));

        const updated = await BET.findByIdAndUpdate(betId, {
            $set: { Score_a, Score_b, Result_a, Result_b },
        });

        if (!updated) return { message: "Bet not found" };

        revalidatePath("/sdkfjslkdf/highvaluebets");
        return { message: "Scores updated successfully" };
    } catch (error) {
        return { message: error?.message || "Something went wrong" };
    }
}
