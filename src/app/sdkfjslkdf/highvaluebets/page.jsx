import { connect } from "@/app/modals/dbConfig";
import { BET } from "@/app/modals/modal";
import HighValueBets from "../adminComponents/Bets/HighValueBets";

const Page = async () => {
    const highValueBets = (await getHighValueBets()) || [];

    return (
        <div className="bg-orange-100 pb-8 min-h-screen">
            <div className="text-center capitalize py-4">
                <h1>High Value Bets</h1>
            </div>
            <HighValueBets bets={JSON.parse(JSON.stringify(highValueBets))} />
        </div>
    );
};

export default Page;

async function getHighValueBets() {
    "use server";
    try {
        await connect();
        const bets = await BET.find({ BetAmount: { $gte: 500000 } })
            .sort({ createdAt: -1 })
            .lean();
        return bets;
    } catch (error) {
        console.log(error);
        return [];
    }
}

export const dynamic = "force-dynamic";
