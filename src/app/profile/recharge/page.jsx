"use client";

import BackButton from "@/app/components/BackButton";
import { TbCoinRupeeFilled } from "react-icons/tb";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FaInfoCircle } from "react-icons/fa";
import Image from "next/image";
import Layout from "@/app/components/Layout";
import { useContext } from "react";
import { AlertContext } from "@/app/helpers/AlertContext";
import { UserContext } from "@/app/helpers/UserContext";

const JAZPAYS_MAX_DEPOSIT   = 50000;
const RYNPAY_MAX_DEPOSIT    = 50000;
const ASTROPAY_MAX_DEPOSIT  = 50000;
const OMNIPAY_MAX_DEPOSIT   = 50000;
const TOPPAY_MAX_DEPOSIT    = 50000;

function Page() {
  //--------------------------------- popup handler ------------------------------------//
  const { getAlert } = useContext(AlertContext);
  const { getExtraDetails } = useContext(UserContext);
  const [disabled, setDisabled] = useState(false);
  const router = useRouter();

  const [jazpaysEnabled,   setJazpaysEnabled]   = useState(false);
  const [rynpayEnabled,    setRynpayEnabled]    = useState(false);
  const [astropayEnabled,  setAstropayEnabled]  = useState(false);
  const [omnipayEnabled,   setOmnipayEnabled]   = useState(false);
  const [toppayEnabled,    setToppayEnabled]    = useState(false);
  const [manualEnabled,    setManualEnabled]    = useState(true);

  // set once a TopPay order exists, so the user can pick a UPI app to pay from
  const [upiSheet, setUpiSheet] = useState(null);

  // change the value of input box whenever user click any div
  const [inputValue, setInputValue] = useState("");

  const handleDivClick = (value) => {
    if (value) {
      setInputValue(value);
    }
  };

  const [selectedDiv, setSelectedDiv] = useState(null);
  const chnageBgColor = (divNumber) => {
    setSelectedDiv(divNumber);
  };

  useEffect(() => {
    getExtraDetails();
    fetch("/api/payment/gateway-status")
      .then((r) => r.json())
      .then((body) => {
        const rp = !!body?.data?.rynpayPayin;
        const jp = !!body?.data?.jazpaysPayin;
        const ap = !!body?.data?.astropayPayin;
        const op = !!body?.data?.omnipayPayin;
        const tp = !!body?.data?.toppayPayin;
        const md = body?.data?.manualDeposit !== false;
        setRynpayEnabled(rp);
        setJazpaysEnabled(jp);
        setAstropayEnabled(ap);
        setOmnipayEnabled(op);
        setToppayEnabled(tp);
        setManualEnabled(md);
        setSelectedOption(tp ? "option8" : op ? "option7" : ap ? "option6" : rp ? "option5" : jp ? "option1" : md ? "option2" : "option4");
      })
      .catch(() => {});
  }, []);

  // implementing condtion based redireacting
  const [selectedOption, setSelectedOption] = useState("option2");
  const handleOptionChange = (e) => {
    setSelectedOption(e.target.value);
  };

  // TopPay returns a hosted cashier URL plus ready-made UPI deep links, so
  // instead of redirecting we offer the payment apps directly. The balance is
  // credited by the signed callback, never by this page.
  const payWithToppay = async () => {
    try {
      const res = await fetch("/api/payment/toppay/payin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ Amount: inputValue }),
      });
      const resBody = await res.json();
      if (resBody?.status === 200 && resBody?.data?.pay_url) {
        setUpiSheet(resBody.data);
      } else if (resBody?.status === 302) {
        getAlert("redirect", resBody?.message || "session time out");
      } else {
        getAlert("opps", resBody?.message || "something went wrong");
      }
    } catch (error) {
      getAlert("opps", "something went wrong");
    }
  };

  const payWithOmnipay = async () => {
    try {
      const res = await fetch("/api/payment/omnipay/payin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ Amount: inputValue }),
      });
      const resBody = await res.json();
      if (resBody?.status === 200 && resBody?.data?.pay_url) {
        window.location.href = resBody.data.pay_url;
      } else if (resBody?.status === 302) {
        getAlert("redirect", resBody?.message || "session time out");
      } else {
        getAlert("opps", resBody?.message || "something went wrong");
      }
    } catch (error) {
      getAlert("opps", "something went wrong");
    }
  };

  const payWithAstropay = async () => {
    try {
      const res = await fetch("/api/payment/astropay/payin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ Amount: inputValue }),
      });
      const resBody = await res.json();
      if (resBody?.status === 200 && resBody?.data?.pay_url) {
        window.location.href = resBody.data.pay_url;
      } else if (resBody?.status === 302) {
        getAlert("redirect", resBody?.message || "session time out");
      } else {
        getAlert("opps", resBody?.message || "something went wrong");
      }
    } catch (error) {
      getAlert("opps", "something went wrong");
    }
  };

  const payWithRynpay = async () => {
    try {
      const res = await fetch("/api/payment/rynpay/payin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ Amount: inputValue }),
      });
      const resBody = await res.json();
      if (resBody?.status === 200 && resBody?.data?.pay_url) {
        window.location.href = resBody.data.pay_url;
      } else if (resBody?.status === 302) {
        getAlert("redirect", resBody?.message || "session time out");
      } else {
        getAlert("opps", resBody?.message || "something went wrong");
      }
    } catch (error) {
      getAlert("opps", "something went wrong");
    }
  };

  // creates a JazPays order on our server and sends the user to the UPI cashier page;
  // the balance is credited by the signed gateway callback, not by this page
  const payWithJazpays = async () => {
    try {
      const res = await fetch("/api/payment/jazpays/payin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ Amount: inputValue }),
      });
      const resBody = await res.json();
      if (resBody?.status === 200 && resBody?.data?.pay_url) {
        window.location.href = resBody.data.pay_url;
      } else if (resBody?.status === 302) {
        getAlert("redirect", resBody?.message || "session time out");
      } else {
        getAlert("opps", resBody?.message || "something went wrong");
      }
    } catch (error) {
      getAlert("opps", "something went wrong");
    }
  };
  const handleRedirect = () => {
    setDisabled(true);
    if (disabled == false) {
      if (!inputValue) {
        getAlert("opps", "please enter the deposit amount");
      } else if (inputValue < 200  ){
        getAlert("opps", "Minimum deposit amount 200");
      } else {
        if (selectedOption === "option8") {
          if (!toppayEnabled) {
            getAlert("opps", "This payment channel is currently unavailable");
          } else if (Number(inputValue) > TOPPAY_MAX_DEPOSIT) {
            getAlert("opps", `Maximum amount for Payment link 8 is ₹${TOPPAY_MAX_DEPOSIT}`);
          } else if (!Number.isInteger(Number(inputValue))) {
            getAlert("opps", "Payment link 8 accepts whole rupees only");
          } else {
            payWithToppay();
          }
        } else if (selectedOption === "option7") {
          if (!omnipayEnabled) {
            getAlert("opps", "This payment channel is currently unavailable");
          } else if (Number(inputValue) > OMNIPAY_MAX_DEPOSIT) {
            getAlert("opps", `Maximum amount for Payment link 7 is ₹${OMNIPAY_MAX_DEPOSIT}`);
          } else {
            payWithOmnipay();
          }
        } else if (selectedOption === "option6") {
          if (!astropayEnabled) {
            getAlert("opps", "This payment channel is currently unavailable");
          } else if (Number(inputValue) > ASTROPAY_MAX_DEPOSIT) {
            getAlert("opps", `Maximum amount for Payment link 6 is ₹${ASTROPAY_MAX_DEPOSIT}`);
          } else {
            payWithAstropay();
          }
        } else if (selectedOption === "option5") {
          if (!rynpayEnabled) {
            getAlert("opps", "This payment channel is currently unavailable");
          } else if (Number(inputValue) > RYNPAY_MAX_DEPOSIT) {
            getAlert("opps", `Maximum amount for Payment link 5 is ₹${RYNPAY_MAX_DEPOSIT}`);
          } else {
            payWithRynpay();
          }
        } else if (selectedOption === "option1") {
          if (!jazpaysEnabled) {
            getAlert("opps", "This payment channel is currently unavailable");
          } else if (Number(inputValue) > JAZPAYS_MAX_DEPOSIT) {
            getAlert("opps", `Maximum amount for Payment link 1 is ${JAZPAYS_MAX_DEPOSIT}`);
          } else {
            payWithJazpays();
          }
        } else if (selectedOption === "option2") {
          router.push(
            `/profile/recharge/paymentChannelTwo?data=${encodeURIComponent(
              inputValue
            )}`
          );
        } else if (selectedOption === "option3") {
          router.push(
            ` /profile/recharge/paymentChannelThree?data=${encodeURIComponent(
              inputValue
            )}`
          );
        } else if (selectedOption === "option4") {
          router.push(
            `/profile/recharge/usdt?data=${encodeURIComponent(inputValue)}`
          );
        } else if (selectedOption === "") {
          getAlert("opps", "please choose any one payment method");
        }
      }
    }
    setTimeout(() => {
      setDisabled(false);
    }, 4000);
  };

  return (
    <Layout>
      <div className="h-screen w-screen bg-[#F8FCFF]  ">
        <div className="h-screen w-screen pb-[10rem] overflow-y-scroll">
          <div onClick={() => router.back()} className="pt-2 ">
            <BackButton pageName="Recharge" />
          </div>

          <div className=" w-[90%] h-[30%] mr-auto ml-auto mt-4  ">
            <Image
              src={"/recharge.jpg"}
              alt="recharge"
              width={100}
              height={100}
              unoptimized
              className="w-full h-full "
            />
          </div>
          <div className="w-[90%]   mr-auto ml-auto my-3  ">
            <p className="text-[.7rem] ">
              Please Select Or Enter The Desired Amount{" "}
            </p>

            <div className=" my-1 flex justify-around place-items-center py-1 text-xs ">
              <div
                onClick={() =>
                  handleDivClick(document.getElementById("div1").innerText) ||
                  chnageBgColor(1)
                }
                style={{
                  boxShadow: "0 2px 4px rgb(0,0,0,0.05)",
                  backgroundColor: selectedDiv === 1 ? "#034694" : "white",
                  color: selectedDiv === 1 ? "white" : "black",
                }}
                className="h-[2.2rem] w-[23%] bg-[#034694] text-white text-center  grid place-items-center rounded-2xl "
                id="div1"
              >
                200
              </div>

              <div
                onClick={() =>
                  handleDivClick(document.getElementById("div2").innerText) ||
                  chnageBgColor(2)
                }
                style={{
                  boxShadow: "0 2px 4px rgb(0,0,0,0.05)",
                  backgroundColor: selectedDiv === 2 ? "#034694" : "white",
                  color: selectedDiv === 2 ? "white" : "black",
                }}
                className="h-[2.2rem] w-[23%] bg-[#ffffff] text-[#000000]  text-center grid place-items-center rounded-2xl "
                id="div2"
              >
                2000
              </div>

              <div
                onClick={() =>
                  handleDivClick(document.getElementById("div3").innerText) ||
                  chnageBgColor(3)
                }
                style={{
                  boxShadow: "0 2px 4px rgb(0,0,0,0.05)",
                  backgroundColor: selectedDiv === 3 ? "#034694" : "white",
                  color: selectedDiv === 3 ? "white" : "black",
                }}
                id="div3"
                className="h-[2.2rem] w-[23%] bg-[#ffffff] text-[#000000]  text-center grid place-items-center rounded-2xl "
              >
                10000
              </div>

              <div
                onClick={() =>
                  handleDivClick(document.getElementById("div4").innerText) ||
                  chnageBgColor(4)
                }
                style={{
                  boxShadow: "0 2px 4px rgb(0,0,0,0.05)",
                  backgroundColor: selectedDiv === 4 ? "#034694" : "white",
                  color: selectedDiv === 4 ? "white" : "black",
                }}
                className="h-[2.2rem] w-[23%] bg-[#ffffff] text-[#000000]   text-center grid place-items-center rounded-2xl "
                id="div4"
              >
                100000
              </div>
            </div>

            <div>
              <h3 className="text-[.75rem] ">Enter Amount</h3>
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,.06) " }}
                className="flex border-2 border-[#034694] w-[98%] pl-2 mr-auto ml-auto place-items-center my-1 rounded-lg "
              >
                <TbCoinRupeeFilled className="text-[1.5rem] text-[#333333] " />{" "}
                <input
                  placeholder="10000"
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  className=" py-2 w-[80%] ml-2 bg-transparent outline-none focus-within text-[.65rem] "
                />{" "}
              </div>
              {toppayEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Payment link 8 (UPI · instant)</p>
                <input
                  type="radio"
                  name="link"
                  value="option8"
                  checked={selectedOption === "option8"}
                  onChange={handleOptionChange}
                />
              </div>
              )}
              {toppayEnabled && selectedOption === "option8" && (
                <p className="text-gray-600 text-xs pl-3">Pay from Google Pay, PhonePe, Paytm or any UPI app. Your balance updates automatically once the payment succeeds.</p>
              )}

              {omnipayEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Payment link 7 (UPI · instant)</p>
                <input
                  type="radio"
                  name="link"
                  value="option7"
                  checked={selectedOption === "option7"}
                  onChange={handleOptionChange}
                />
              </div>
              )}
              {omnipayEnabled && selectedOption === "option7" && (
                <p className="text-gray-600 text-xs pl-3">You will be taken to a secure UPI payment page. Your balance updates automatically once the payment succeeds.</p>
              )}

              {astropayEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Payment link 6 (UPI · instant)</p>
                <input
                  type="radio"
                  name="link"
                  value="option6"
                  checked={selectedOption === "option6"}
                  onChange={handleOptionChange}
                />
              </div>
              )}
              {astropayEnabled && selectedOption === "option6" && (
                <p className="text-gray-600 text-xs pl-3">You will be taken to a secure UPI payment page. Your balance updates automatically once the payment succeeds.</p>
              )}

              {rynpayEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Payment link 5 (UPI · instant)</p>
                <input
                  type="radio"
                  name="link"
                  value="option5"
                  checked={selectedOption === "option5"}
                  onChange={handleOptionChange}
                />
              </div>
              )}
              {rynpayEnabled && selectedOption === "option5" && (
                <p className="text-gray-600 text-xs pl-3">You will be taken to a secure UPI payment page. Your balance updates automatically once the payment succeeds.</p>
              )}

              {jazpaysEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Payment link 1 (UPI · instant)</p>
                <input
                  type="radio"
                  name="link"
                  id=""
                  value="option1"
                  checked={selectedOption === "option1"}
                  onChange={handleOptionChange}
                />
            </div>
              )}
            {
              jazpaysEnabled && selectedOption === "option1" &&
              (
                <p className="text-gray-600 text-xs pl-3">You will be taken to a secure UPI payment page. Your balance updates automatically once the payment succeeds.</p>
              )
            }


              {manualEnabled && (
              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between  px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white "
              >
                <p className="text-[0.7rem] ">Payment link 2</p>
                <input
                  type="radio"
                  name="link"
                  id=""
                  value="option2"
                  checked={selectedOption === "option2"}
                  onChange={handleOptionChange}
                />
              </div>
              )}
              {manualEnabled && (
               <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between  px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white "
              >
                <p className="text-[0.7rem] ">Payment link 3</p>
                <input
                  type="radio"
                  name="link"
                  id=""
                  value="option3"
                  checked={selectedOption === "option3"}
                  onChange={handleOptionChange}
                />
              </div>
              )}

              <div
                style={{ boxShadow: "0 2px 5px rgb(0,0,0,0.06)" }}
                className="flex justify-between px-2 py-3 place-items-center mt-2 w-[98%] mr-auto ml-auto rounded-lg bg-white  "
              >
                <p className="text-[0.7rem] ">Usdt</p>
                <input
                  type="radio"
                  name="link"
                  id=""
                  value="option4"
                  checked={selectedOption === "option4"}
                  onChange={handleOptionChange}
                />
              </div>

              <div
                onClick={handleRedirect}
                disabled={disabled}
                style={{
                  backgroundColor: disabled ? "#5A5A5A" : "#034694",
                  boxShadow: "0 0 5px 0 #c0cad9",
                }}
                className="bg-[#034694] text-center p-3 mt-[2rem] rounded-lg flex justify-center place-items-center text-[#fff] "
              >
                Recharge
              </div>

              <div className="my-6 ">
                <span className="flex items-center mb-1 " >
                  <FaInfoCircle color="red" />
                  <h1 className="ml-1.5 font-[600] text-[.8rem] " >Recharge Instruction&apos;s</h1>
                </span>
                <p className="text-sm text-gray-600 ">
                  1. Kindly resubmit the deposit form upon expiration of
                  transfer time. <br />
                  2. The transfer amount must match the order you created,
                  otherwise the money cannot be credited successfully. <br />
                  3. If you transfer the wrong amount, our company will not be
                  responsible for the lost amount! <br /> 4. If you encounter
                  any issues, please don't hesitate to reach out to our customer
                  support team for assistance.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {upiSheet && (
        <UpiAppSheet data={upiSheet} onClose={() => setUpiSheet(null)} />
      )}
    </Layout>
  );
}

/**
 * Hands the order off to a UPI app. The deep links come from TopPay with the
 * payee, amount and order reference already in them, so there is nothing for
 * the user to type. Desktop browsers cannot open a upi:// link, hence the
 * hosted cashier page as the always-present fallback.
 */
function UpiAppSheet({ data, onClose }) {
  // TopPay omits some of these per order (gpay is often null), so only the
  // links that actually came back are offered.
  const apps = [
    { key: "gpay",    label: "Google Pay",  color: "#1a73e8", link: data?.gpay },
    { key: "phonepe", label: "PhonePe",     color: "#5f259f", link: data?.phonepe },
    { key: "paytm",   label: "Paytm",       color: "#00baf2", link: data?.paytm },
    { key: "upi",     label: "Any UPI app", color: "#034694", link: data?.upi_link },
  ].filter((a) => a.link);

  const copyVpa = async () => {
    if (!data?.upi_vpa) return;
    try {
      await navigator.clipboard.writeText(data.upi_vpa);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = data.upi_vpa;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed top-0 left-0 z-[9999] flex h-screen w-screen items-end bg-black/50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-2xl bg-white px-4 pb-6 pt-4"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />

        <h2 className="text-[0.95rem] font-[700] text-[#034694]">
          Pay ₹{data?.pay_amount || data?.amount}
        </h2>
        {data?.pay_amount && Number(data.pay_amount) !== Number(data.amount) && (
          <p className="mt-0.5 text-[0.62rem] text-gray-600">
            Pay this exact amount — ₹{data.amount} will be credited.
          </p>
        )}
        <p className="mt-0.5 text-[0.6rem] text-gray-500">
          Order {data?.order_no}
        </p>

        {apps.length > 0 && (
          <div className="mt-3 space-y-2">
            {apps.map((a) => (
              <a
                key={a.key}
                href={a.link}
                className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-3 active:bg-gray-50"
              >
                <span
                  style={{ backgroundColor: a.color }}
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[0.8rem] font-[700] text-white"
                >
                  {a.label.charAt(0)}
                </span>
                <span className="flex-1 text-[0.8rem] font-[600] text-[#333333]">
                  {a.label}
                </span>
                <span className="text-[0.9rem] text-gray-400">›</span>
              </a>
            ))}
          </div>
        )}

        {data?.upi_vpa && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.55rem] uppercase tracking-wider text-gray-500">
                Or pay this UPI ID
              </span>
              <span className="block truncate text-[0.78rem] font-[600] text-[#333333]">
                {data.upi_vpa}
              </span>
            </span>
            <button
              onClick={copyVpa}
              className="flex-shrink-0 rounded-md bg-[#034694] px-3 py-1.5 text-[0.65rem] font-[600] text-white"
            >
              Copy
            </button>
          </div>
        )}

        <a
          href={data?.pay_url}
          className="mt-3 block rounded-lg bg-[#034694] py-3 text-center text-[0.8rem] font-[600] text-white"
        >
          Open secure payment page
        </a>

        <p className="mt-3 text-center text-[0.6rem] leading-relaxed text-gray-500">
          Pay the exact amount shown. Your balance updates automatically once the
          payment succeeds — do not pay twice.
        </p>

        <button
          onClick={onClose}
          className="mt-2 w-full py-2 text-center text-[0.7rem] text-gray-500"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default Page;