import React, { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { clearCart } from "../../redux/features/cart/cartSlice";

const statusMap = {
  paid: {
    title: "Payment Successful",
    message: "Your VNPay payment was completed.",
    color: "text-green-600",
  },
  cancelled: {
    title: "Payment Failed",
    message: "You cancelled the payment on VNPay.",
    color: "text-yellow-600",
  },
  failed: {
    title: "Payment Failed",
    message: "Payment failed. Please try again.",
    color: "text-red-600",
  },
  invalid: {
    title: "Invalid Payment",
    message: "Payment verification failed.",
    color: "text-red-600",
  },
  not_found: {
    title: "Payment Not Found",
    message: "We could not find your payment record.",
    color: "text-red-600",
  },
  amount_mismatch: {
    title: "Payment Amount Mismatch",
    message: "The amount returned by VNPay did not match this order.",
    color: "text-red-600",
  },
  error: {
    title: "Payment Error",
    message: "Something went wrong while processing payment.",
    color: "text-red-600",
  },
};

const responseCodeMap = {
  "00": "Transaction completed successfully.",
  "24": "The payment was cancelled by the user.",
  "71": "This website or terminal has not been approved by VNPay sandbox yet.",
};

const PaymentResult = () => {
  const [params] = useSearchParams();
  const dispatch = useDispatch();
  const status = params.get("status") || "error";
  const orderId = params.get("orderId");
  const txnRef = params.get("txnRef");
  const code = params.get("code");
  const codeMessage = code ? responseCodeMap[code] : "";

  useEffect(() => {
    if (orderId) {
      dispatch(clearCart());
    }
  }, [orderId, dispatch]);

  const info = statusMap[status] || statusMap.error;

  return (
    <section className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white w-full max-w-lg rounded-lg shadow-md p-6">
        <h1 className={`text-2xl font-semibold ${info.color}`}>{info.title}</h1>
        <p className="text-gray-600 mt-2">{info.message}</p>

        <div className="mt-4 text-sm text-gray-700 space-y-1">
          {orderId && (
            <p>
              <span className="font-medium">Order ID:</span> {orderId}
            </p>
          )}
          {txnRef && (
            <p>
              <span className="font-medium">Txn Ref:</span> {txnRef}
            </p>
          )}
          {code && (
            <p>
              <span className="font-medium">Response Code:</span> {code}
            </p>
          )}
          {codeMessage ? <p className="text-gray-600">{codeMessage}</p> : null}
        </div>

        <div className="mt-6 flex gap-3">
          <Link
            to="/orders"
            className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
          >
            View Orders
          </Link>
          <Link
            to="/"
            className="px-4 py-2 rounded border border-gray-300 text-gray-700 hover:bg-gray-100"
          >
            Back Home
          </Link>
        </div>
      </div>
    </section>
  );
};

export default PaymentResult;
