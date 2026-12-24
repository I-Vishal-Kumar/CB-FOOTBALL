"use client";
import Image from "next/image";
import { FaInfoCircle, FaLock, FaRupeeSign } from "react-icons/fa";
import { FaPlus } from "react-icons/fa6";
import { IoIosClose } from "react-icons/io";
import { useContext, useState, useEffect } from "react";
import Layout from "@/app/components/Layout";
import { UserContext } from "@/app/helpers/UserContext";
import { useRouter } from "next/navigation";
import { AlertContext } from "@/app/helpers/AlertContext";
import Loading from "@/app/components/Loading";
import Back from "@/app/components/LiveChats/Back";

const MIN_AMOUNT = 500;
const MAX_AMOUNT = 9000;
const FEE_PCT = 12;

function Page() {
    const { userBalance, userOtherData, getBalance } = useContext(UserContext);
    const { getAlert } = useContext(AlertContext);
    const [loading, setLoading] = useState(true);
    const [amount, setAmount] = useState("");
    const [withdrawPass, setWithdrawPass] = useState("");
    const [showAddUpi, setShowAddUpi] = useState(false);
    const [payoutGateway, setPayoutGateway] = useState(null);
    const [upiEnabled, setUpiEnabled] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const t = setTimeout(() => setLoading(false), 800);
        return () => clearTimeout(t);
    }, []);

    useEffect(() => {
        if (!userBalance && !userOtherData?.UserName) getBalance();
    }, [userBalance, userOtherData]);

    useEffect(() => {
        fetch("/api/payment/payout-gateway")
            .then((r) => r.json())
            .then((d) => {
                setPayoutGateway(d?.gateway || "jazpays");
                setUpiEnabled(d?.upiWithdrawal !== false);
            })
            .catch(() => setPayoutGateway("jazpays"));
    }, []);

    const afterFee = amount ? (Number(amount) * (1 - FEE_PCT / 100)).toFixed(2) : "";

    async function withdraw() {
        const amt = Number(amount);
        if (!amt || amt < MIN_AMOUNT) {
            getAlert("opps", `Minimum withdrawal is ₹${MIN_AMOUNT}`);
            return;
        }
        if (amt > MAX_AMOUNT) {
            getAlert("opps", `Maximum withdrawal is ₹${MAX_AMOUNT.toLocaleString()}`);
            return;
        }
        if (!withdrawPass) {
            getAlert("opps", "Withdrawal password is required");
            return;
        }
        if (amt > (userBalance || 0)) {
            getAlert("opps", "Insufficient balance");
            return;
        }
        try {
            getAlert();
            const res = await fetch("/api/payment/withdraw", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    Amount: amt,
                    isUpiBank: true,
                    WithdrawCode: withdrawPass,
                }),
            });
            const data = await res.json();
            if (data?.status === 200) {
                getAlert("success", data?.message || "Withdrawal submitted");
                await getBalance();
            } else if (data?.status === 302) {
                getAlert("redirect", data?.message || "Session expired");
            } else {
                getAlert("opps", data?.message || "Something went wrong");
            }
        } catch {
            getAlert("opps", "Something went wrong");
        }
    }

    const upiAdded = !!userOtherData?.UpiBankAdded;
    const upiId = userOtherData?.UpiBank?.UpiId || "";
    const upiHolder = userOtherData?.UpiBank?.AccountHolder || "";
    const rynpayActive = upiEnabled;

    return (
        <Layout>
            <section className="bg-[#F8FCFF] relative overflow-hidden w-full h-[100dvh]">
                {loading && <Loading />}
                <Back page={"UPI withdrawal"} />

                <main className="space-y-1 h-fit px-4">
                    {/* hero */}
                    <div
                        style={{ background: "url(/profileBg.jpg) center no-repeat", backgroundSize: "cover" }}
                        className="h-[65%] py-4 relative w-full rounded-xl"
                    >
                        <div className="flex flex-col w-full justify-center items-center py-3">
                            <span className="size-16 ring-[3px] relative ring-white overflow-hidden rounded-full">
                                <Image
                                    style={{ height: "100%", width: "100%" }}
                                    src={userOtherData?.Avatar ? `/avatar/${userOtherData?.Avatar}.png` : "/logo.png"}
                                    height={40} width={40} unoptimized alt="avatar"
                                />
                            </span>
                            <h2 className="capitalize text-sm mt-2 truncate font-extrabold text-white">
                                {userOtherData?.UserName || "User Name"}
                            </h2>
                        </div>

                        <div className="w-full mt-1 px-2">
                            <div className="rounded-full py-0.5 flex justify-between">
                                <div className="flex text-white rounded-full flex-row-reverse bg-gray-500/50 px-2 space-x-1 gap-x-2 items-center justify-end">
                                    <span className="aspect-square relative flex justify-center items-center text-gray-600 rounded-full bg-gray-200 p-0.5">
                                        {upiAdded ? (
                                            <Image src="/tick_mark.png" height={8} width={8} alt="added" />
                                        ) : (
                                            <Image src="/wrong.png" height={8} width={8} alt="not added" />
                                        )}
                                    </span>
                                    <p className="capitalize font-bold text-[0.65rem]">UPI ID</p>
                                </div>
                            </div>
                        </div>

                        {/* add / edit UPI button */}
                        <div
                            onClick={() => setShowAddUpi(true)}
                            className="absolute h-[30%] bg-[#333333] rounded-full text-white left-[50%] translate-x-[-50%] top-[100%] translate-y-[-50%] aspect-square flex text-[2rem] justify-center items-center"
                        >
                            <FaPlus />
                        </div>
                    </div>

                    {/* balance */}
                    <div className="pt-1 px-1">
                        <div className="py-2 mt-4 relative flex justify-between flex-row-reverse rounded-full p-1">
                            <div className="flex pl-1 bg-slate-50 ring-1 ring-gray-200 rounded-full p-0.5 justify-center items-center px-1 space-x-1">
                                <span className="h-full aspect-square rounded-full text-white bg-[#333333] flex text-[0.7rem] p-0.5 justify-center items-center">
                                    <FaRupeeSign />
                                </span>
                                <span className="text-sm font-bold pr-3">
                                    {new Intl.NumberFormat("en-US", { style: "decimal", maximumFractionDigits: 2 }).format(userBalance || 0)}
                                </span>
                                <span
                                    onClick={() => router.push("/profile/recharge")}
                                    className="h-full aspect-square rounded-full text-white bg-[#333333] flex text-[0.8rem] p-0.5 justify-center items-center"
                                >
                                    <FaPlus />
                                </span>
                            </div>
                            <div className="flex pl-1 justify-center flex-row-reverse items-center space-x-1">
                                <span className="text-[0.8rem] text-gray-800 font-extrabold capitalize pr-3">
                                    UPI withdrawal
                                </span>
                            </div>
                        </div>
                    </div>
                </main>

                <div className="h-[60%] pt-2">
                    <div className="h-full overflow-y-scroll pb-40 px-4">

                        {/* unavailability notice */}
                        {payoutGateway !== null && !rynpayActive && (
                            <div className="mx-1 mb-3 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
                                <p className="text-[0.65rem] text-orange-700 font-semibold">
                                    UPI withdrawal is currently unavailable. Please use bank transfer.
                                </p>
                            </div>
                        )}

                        {/* withdrawable balance */}
                        <div className="px-1 mb-3">
                            <div className="relative flex justify-between flex-row-reverse rounded-full p-1">
                                <div className="flex bg-slate-50 ring-1 ring-gray-200 rounded-full py-1 text-xs justify-center items-center px-2 space-x-2">
                                    <span className="h-full font-semibold capitalize rounded-full flex justify-center items-center">
                                        withdrawable balance
                                    </span>
                                    <span className="text-xs text-red-500 font-medium">
                                        {(userBalance || 0).toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex pl-1 justify-center flex-row-reverse items-center space-x-1">
                                    <span className="text-gray-800 font-bold text-[0.6rem] capitalize pr-3">
                                        UPI transfer
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* form */}
                        <div className="px-2 space-y-3">
                            {/* amount row */}
                            <div>
                                <div className="flex capitalize font-semibold text-[0.6rem] space-x-2 mb-1">
                                    <span className="w-[50%]">amount (₹)</span>
                                    <span className="w-[50%] pl-3">after {FEE_PCT}% fee</span>
                                </div>
                                <div className="ring-[1.5px] ring-[#034694] py-2 rounded-md">
                                    <div className="flex capitalize font-semibold text-[0.65rem] space-x-2">
                                        <div className="flex w-[50%] space-x-2 px-2 items-center">
                                            <span className="shrink-0 h-full aspect-square rounded-full text-white bg-[#333333] flex text-[0.7rem] p-1 justify-center items-center">
                                                <FaRupeeSign />
                                            </span>
                                            <input
                                                type="number"
                                                value={amount}
                                                onChange={(e) => setAmount(e.target.value)}
                                                placeholder="Enter amount"
                                                className="w-full h-full bg-transparent outline-none text-gray-600"
                                            />
                                        </div>
                                        <div className="flex w-[50%] space-x-2 px-2 items-center">
                                            <span className="shrink-0 h-full aspect-square rounded-full text-white bg-[#333333] flex text-[0.7rem] p-1 justify-center items-center">
                                                <FaRupeeSign />
                                            </span>
                                            <input
                                                type="number"
                                                disabled
                                                value={afterFee}
                                                placeholder="0"
                                                className="w-full h-full outline-none text-green-600"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* withdrawal password */}
                            <div className="ring-[1.5px] ring-[#034694] py-2 rounded-md">
                                <div className="flex capitalize font-semibold text-[0.65rem] space-x-2">
                                    <div className="flex w-full space-x-2 px-2 items-center">
                                        <span className="h-full aspect-square rounded-full text-white bg-[#333333] flex text-[0.7rem] p-1 justify-center items-center">
                                            <FaLock />
                                        </span>
                                        <input
                                            type="text"
                                            value={withdrawPass}
                                            onChange={(e) => setWithdrawPass(e.target.value)}
                                            placeholder="Enter withdrawal password"
                                            className="w-full h-full bg-transparent outline-none text-gray-600"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* saved UPI display */}
                            {upiAdded && (
                                <div className="bg-gray-100 rounded-md px-3 py-2 text-[0.65rem] text-gray-600">
                                    <div><span className="font-bold mr-1">UPI ID:</span>{upiId}</div>
                                    {upiHolder && <div><span className="font-bold mr-1">Name:</span>{upiHolder}</div>}
                                </div>
                            )}

                            <button
                                onClick={withdraw}
                                disabled={!rynpayActive || !upiAdded}
                                className="w-full capitalize rounded-md mt-2 shadow-md bg-[#034694] text-white font-bold py-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                withdraw to UPI
                            </button>
                        </div>

                        {/* instructions */}
                        <div className="px-2 py-1 space-y-2 mt-4">
                            <div className="flex pl-4 space-x-1">
                                <FaInfoCircle color="red" />
                                <p className="text-[0.65rem] font-bold">Withdrawal instructions</p>
                            </div>
                            <ol className="pl-8 text-[0.65rem] list-decimal space-y-1">
                                <li>Minimum withdrawal: ₹{MIN_AMOUNT.toLocaleString()} | Maximum: ₹{MAX_AMOUNT.toLocaleString()}.</li>
                                <li>Handling charge: {FEE_PCT}% of the withdrawal amount.</li>
                                <li>UPI withdrawal is processed via RynPay gateway.</li>
                                <li>Withdrawal timing: Monday to Friday only.</li>
                                <li>Only one withdrawal per day per account is allowed.</li>
                                <li>Please allow 24 to 48 hours for processing.</li>
                            </ol>
                        </div>
                    </div>
                </div>

                {showAddUpi && (
                    <AddUpiSheet
                        onClose={() => setShowAddUpi(false)}
                        existingUpiId={upiId}
                        existingHolder={upiHolder}
                        isUpdating={upiAdded}
                    />
                )}
            </section>
        </Layout>
    );
}

export default Page;

const UPI_SUFFIXES = [
    "phonepe","mbk","fam","omni","ptyes","ptm","paytm","ybl","ibl","axl","apl","yapl",
    "okhdfcbank","okicici","oksbi","okaxis","sbi","hdfcbank","icici","axisbank","kotak",
    "pnb","upi","freecharge","mobikwik","jio","airtel","citi","hsbc","aubank","bandhan",
];

function AddUpiSheet({ onClose, existingUpiId, existingHolder, isUpdating }) {
    const { getAlert } = useContext(AlertContext);

    // Split existing UPI ID into prefix + suffix for pre-fill
    const existingPrefix = existingUpiId?.includes("@") ? existingUpiId.split("@")[0] : (existingUpiId || "");
    const existingSuffix = existingUpiId?.includes("@") ? existingUpiId.split("@")[1] : "paytm";

    const [upiPrefix, setUpiPrefix] = useState(existingPrefix);
    const [upiSuffix, setUpiSuffix] = useState(UPI_SUFFIXES.includes(existingSuffix) ? existingSuffix : "paytm");
    const [accountHolder, setAccountHolder] = useState(existingHolder || "");
    const [withdrawCode, setWithdrawCode] = useState("");

    const fullUpiId = upiPrefix ? `${upiPrefix}@${upiSuffix}` : "";

    async function save() {
        if (!upiPrefix.trim() || !accountHolder || !withdrawCode) {
            getAlert("opps", "All fields are required");
            return;
        }
        try {
            getAlert();
            const res = await fetch("/api/profile/account", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ isUpiBank: true, UpiId: fullUpiId, AccountHolder: accountHolder, WithdrawCode: withdrawCode }),
            });
            const data = await res.json();
            if (data?.status === 200) {
                getAlert("success", data?.message || "UPI saved");
                setTimeout(() => window.location.reload(), 500);
            } else if (data?.status === 302) {
                getAlert("redirect", "Session expired");
            } else {
                getAlert("opps", data?.message || "Something went wrong");
            }
        } catch {
            getAlert("opps", "Something went wrong");
        }
    }

    return (
        <div className="absolute z-30 bottom-0 left-0 right-0 h-full flex items-end bg-black/60">
            <div className="w-full bg-slate-50 rounded-t-[2rem] px-6 pt-6 pb-10">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="font-extrabold text-sm capitalize">
                        {isUpdating ? "update UPI details" : "add UPI details"}
                    </h3>
                    <button onClick={onClose} className="text-2xl text-gray-600">
                        <IoIosClose />
                    </button>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-[0.6rem] capitalize font-semibold mb-1 text-black">
                            UPI ID
                        </label>
                        <div className="ring-[1.5px] ring-[#034694] rounded-md py-2 px-3 flex items-center gap-1">
                            <input
                                type="text"
                                value={upiPrefix}
                                onChange={(e) => setUpiPrefix(e.target.value.replace(/[@\s]/g, ""))}
                                placeholder="mobilenumber or name"
                                className="flex-1 min-w-0 bg-transparent outline-none text-sm text-gray-700"
                            />
                            <span className="text-sm text-gray-400 font-semibold shrink-0">@</span>
                            <select
                                value={upiSuffix}
                                onChange={(e) => setUpiSuffix(e.target.value)}
                                className="shrink-0 bg-transparent outline-none text-sm text-gray-700 font-semibold"
                            >
                                {UPI_SUFFIXES.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                        </div>
                        {fullUpiId && (
                            <p className="text-[0.6rem] text-gray-500 mt-1 px-1">
                                Full UPI ID: <span className="font-semibold text-gray-700">{fullUpiId}</span>
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-[0.6rem] capitalize font-semibold mb-1 text-black">
                            account holder name
                        </label>
                        <div className="ring-[1.5px] ring-[#034694] rounded-md py-2 px-3">
                            <input
                                type="text"
                                value={accountHolder}
                                onChange={(e) => setAccountHolder(e.target.value)}
                                placeholder="Full name as registered on UPI"
                                className="w-full bg-transparent outline-none text-sm text-gray-700"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-[0.6rem] capitalize font-semibold mb-1 text-black">
                            set withdrawal password
                        </label>
                        <div className="ring-[1.5px] ring-[#034694] rounded-md py-2 px-3 flex items-center space-x-2">
                            <FaLock className="text-gray-500 shrink-0" />
                            <input
                                type="text"
                                value={withdrawCode}
                                onChange={(e) => setWithdrawCode(e.target.value)}
                                placeholder="Choose a withdrawal password"
                                className="w-full bg-transparent outline-none text-sm text-gray-700"
                            />
                        </div>
                    </div>

                    <button
                        onClick={save}
                        className="w-full rounded-md text-white font-bold tracking-wider capitalize py-3 bg-blue-600 mt-2"
                    >
                        save UPI details
                    </button>
                </div>
            </div>
        </div>
    );
}
