import React, { useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { Link } from "react-router-dom";
import Swal from "sweetalert2";
import { useGetMyOrdersQuery, useCancelMyOrderMutation, useSubmitEvaluationMutation, useGetOrderEvaluationQuery, useGetMyEvaluationsQuery } from "../../redux/features/orders/ordersApi";
import { useAuth } from "../../context/useAuth";
import { getImgThumb } from "../../utils/getImgUrl";
import { getBookPath } from "../../utils/bookRoutes";
import StatusBadge from "../../components/orders/StatusBadge";
import OrderTimeline from "../../components/orders/OrderTimeline";
import { createVnpayPayment } from "../../utils/vnpay";

const StarPicker = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-sm text-slate-600 min-w-[120px]">{label}</span>
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          className={`text-xl transition ${star <= value ? "text-amber-400" : "text-slate-300 hover:text-amber-300"}`}
        >
          ★
        </button>
      ))}
    </div>
  </div>
);

const EvaluationDisplay = ({ orderId }) => {
  const { data: evaluation } = useGetOrderEvaluationQuery(orderId);
  if (!evaluation) return null;

  const criteria = [
    { label: "Delivery", rating: evaluation.deliveryRating },
    { label: "Packaging", rating: evaluation.packagingRating },
    { label: "Service", rating: evaluation.serviceRating },
  ];

  return (
    <div className="border-t border-slate-100 px-5 py-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Your Service Evaluation</h3>
      <div className="space-y-2">
        {criteria.map(({ label, rating }) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-sm text-slate-600">{label}</span>
            <span className="text-amber-400 text-sm">{"★".repeat(rating)}{"☆".repeat(5 - rating)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between pt-1 border-t border-slate-50">
          <span className="text-sm font-medium text-slate-700">Would recommend?</span>
          <span className={`text-sm font-semibold ${evaluation.wouldRecommend ? "text-green-600" : "text-red-500"}`}>
            {evaluation.wouldRecommend ? "Yes" : "No"}
          </span>
        </div>
        {evaluation.comment && (
          <p className="text-sm text-slate-500 italic pt-1">"{evaluation.comment}"</p>
        )}
        {evaluation.adminReply && (
          <div className="mt-2 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
            <p className="text-xs font-semibold text-blue-600 mb-0.5">Store Reply</p>
            <p className="text-sm text-blue-800">{evaluation.adminReply}</p>
          </div>
        )}
      </div>
    </div>
  );
};

const EvaluationForm = ({ orderId, onSubmitted }) => {
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [packagingRating, setPackagingRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(5);
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [comment, setComment] = useState("");
  const [submitEvaluation, { isLoading }] = useSubmitEvaluationMutation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await submitEvaluation({ orderId, deliveryRating, packagingRating, serviceRating, wouldRecommend, comment: comment.trim() }).unwrap();
      Swal.fire({ icon: "success", title: "Thank you!", text: "Your evaluation has been submitted.", timer: 2000, showConfirmButton: false });
      if (onSubmitted) onSubmitted();
    } catch (err) {
      Swal.fire({ icon: "error", title: "Failed", text: err?.data?.message || "Could not submit evaluation" });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border-t border-slate-100 px-5 py-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Rate Your Experience</h3>
      <div className="space-y-3">
        <StarPicker label="Delivery Speed" value={deliveryRating} onChange={setDeliveryRating} />
        <StarPicker label="Packaging Quality" value={packagingRating} onChange={setPackagingRating} />
        <StarPicker label="Overall Service" value={serviceRating} onChange={setServiceRating} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-600">Would you recommend us?</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setWouldRecommend(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition ${wouldRecommend ? "bg-green-100 text-green-700 ring-1 ring-green-300" : "bg-slate-100 text-slate-500"}`}>
              Yes
            </button>
            <button type="button" onClick={() => setWouldRecommend(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition ${!wouldRecommend ? "bg-red-100 text-red-700 ring-1 ring-red-300" : "bg-slate-100 text-slate-500"}`}>
              No
            </button>
          </div>
        </div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Any additional feedback? (optional)"
          rows={2}
          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-blue-400"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {isLoading ? "Submitting..." : "Submit Evaluation"}
        </button>
      </div>
    </form>
  );
};

const NeedsEvaluationNudge = ({ orderId, onExpand }) => {
  const { data: evaluation, isLoading } = useGetOrderEvaluationQuery(orderId);
  if (isLoading || evaluation) return null;

  return (
    <div className="flex items-center justify-between gap-3 bg-indigo-50 border-b border-indigo-100 px-5 py-2.5">
      <p className="text-sm text-indigo-700">How was your experience? Rate your delivery and service.</p>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onExpand(); }}
        className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600 whitespace-nowrap"
      >
        Rate Now
      </button>
    </div>
  );
};

const MyEvaluationsList = () => {
  const { data: evaluations = [], isLoading } = useGetMyEvaluationsQuery();

  if (isLoading) return <p className="text-center text-slate-400 py-12">Loading evaluations...</p>;

  if (evaluations.length === 0)
    return (
      <div className="rounded-xl border border-slate-200 bg-white py-16 text-center shadow-sm">
        <div className="text-4xl mb-4">📝</div>
        <p className="text-lg font-medium text-slate-700">No evaluations yet</p>
        <p className="mt-1 text-sm text-slate-400">After your orders are delivered, you can rate your experience here.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      {evaluations.map((ev) => {
        const avg = ((ev.deliveryRating + ev.packagingRating + ev.serviceRating) / 3).toFixed(1);
        const criteria = [
          { label: "Delivery", rating: ev.deliveryRating },
          { label: "Packaging", rating: ev.packagingRating },
          { label: "Service", rating: ev.serviceRating },
        ];
        return (
          <div key={ev.id} className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-100">
              <span className="text-sm font-semibold text-slate-700">Order #{ev.orderId}</span>
              <span className="text-xs text-slate-400">
                {ev.createdAt ? new Date(ev.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : ""}
              </span>
            </div>
            <div className="px-5 py-4 space-y-2">
              {criteria.map(({ label, rating }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-sm text-slate-600">{label}</span>
                  <span className="text-amber-400 text-sm">{"★".repeat(rating)}{"☆".repeat(5 - rating)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 border-t border-slate-50">
                <span className="text-sm text-slate-500">Average</span>
                <span className="text-sm font-bold text-slate-700">{avg}/5</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-500">Would recommend?</span>
                <span className={`text-sm font-semibold ${ev.wouldRecommend ? "text-green-600" : "text-red-500"}`}>
                  {ev.wouldRecommend ? "Yes" : "No"}
                </span>
              </div>
              {ev.comment && (
                <p className="text-sm text-slate-500 italic pt-1">"{ev.comment}"</p>
              )}
              {ev.adminReply && (
                <div className="mt-2 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                  <p className="text-xs font-semibold text-blue-600 mb-0.5">Store Reply</p>
                  <p className="text-sm text-blue-800">{ev.adminReply}</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const OrderPage = () => {
  const { currentUser, loading } = useAuth();
  const [payingOrderId, setPayingOrderId] = useState(null);
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [activeTab, setActiveTab] = useState("orders");
  const [cancelMyOrder, { isLoading: isCancelling }] = useCancelMyOrderMutation();

  const { data: orders = [], isLoading, isError } = useGetMyOrdersQuery(
    currentUser ? undefined : skipToken
  );

  const formatCurrency = (value) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value) || 0);

  const formatDate = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  const formatAddress = (address) => {
    if (!address) return "—";
    if (typeof address === "string") return address;
    return [address.address, address.street, address.city, address.state, address.country, address.zipcode, address.zip].filter(Boolean).join(", ") || "—";
  };

  const getShippingLine = (order) => {
    const s = order.shippingAddress;
    if (s) {
      return [s.line1, s.city, s.region, s.postalCode, s.country].filter(Boolean).join(", ") || formatAddress(order.address);
    }
    return formatAddress(order.address);
  };

  const handleRetryPayment = async (orderId) => {
    try {
      setPayingOrderId(orderId);
      const payload = await createVnpayPayment(orderId);
      window.location.href = payload.paymentUrl;
    } catch (error) {
      console.error("Failed to continue VNPay payment", error);
      alert(error?.message || "Failed to continue VNPay payment");
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId) => {
    const { value: cancelReason } = await Swal.fire({
      title: "Cancel Order",
      text: "Please provide a reason for cancelling this order.",
      input: "textarea",
      inputPlaceholder: "E.g. Changed my mind, ordered wrong item...",
      inputValidator: (value) => !value?.trim() && "Please enter a reason",
      showCancelButton: true,
      confirmButtonText: "Cancel Order",
      confirmButtonColor: "#ef4444",
      cancelButtonText: "Keep Order",
    });
    if (!cancelReason) return;

    try {
      await cancelMyOrder({ orderId, cancelReason: cancelReason.trim() }).unwrap();
      Swal.fire({ icon: "success", title: "Order Cancelled", text: "Your order has been cancelled. Stock has been restored.", timer: 2500, showConfirmButton: false });
    } catch (err) {
      Swal.fire({ icon: "error", title: "Failed", text: err?.data?.message || "Could not cancel order" });
    }
  };

  if (loading || isLoading)
    return <div className="flex items-center justify-center min-h-[400px]"><p className="text-slate-400">Loading orders...</p></div>;
  if (!currentUser)
    return (
      <div className="mx-auto max-w-lg py-20 text-center">
        <p className="text-slate-500 mb-4">Please login to view your orders.</p>
        <Link to="/login" className="text-sm font-medium text-blue-600 hover:underline">Go to Login</Link>
      </div>
    );
  if (isError)
    return <div className="mx-auto max-w-lg py-20 text-center text-red-500">Failed to load orders. Please try again later.</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
          <p className="mt-1 text-sm text-slate-500">{orders.length} order{orders.length !== 1 ? "s" : ""}</p>
        </div>
        <Link to="/" className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
          Continue Shopping
        </Link>
      </div>

      {}
      <div className="flex gap-1 mb-6 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("orders")}
          className={`px-4 py-2.5 text-sm font-medium transition border-b-2 -mb-px ${activeTab === "orders" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}
        >
          All Orders
        </button>
        <button
          onClick={() => setActiveTab("evaluations")}
          className={`px-4 py-2.5 text-sm font-medium transition border-b-2 -mb-px ${activeTab === "evaluations" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}
        >
          My Evaluations
        </button>
      </div>

      {activeTab === "evaluations" ? (
        <MyEvaluationsList />
      ) : orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-16 text-center shadow-sm">
          <div className="text-4xl mb-4">📦</div>
          <p className="text-lg font-medium text-slate-700">No orders yet</p>
          <p className="mt-1 text-sm text-slate-400 mb-6">Your order history will appear here.</p>
          <Link to="/" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Browse Books</Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const orderId = order?.id ?? order?._id;
            const isExpanded = expandedOrder === orderId;
            const canRetryPayment =
              order.paymentMethod === "vnpay" &&
              order.paymentStatus === "pending" &&
              order.status !== "cancelled";
            const needsEvaluation =
              (order.delivery?.status === "delivered" || order.status === "completed") &&
              !order.status?.includes("cancelled");

            return (
              <div key={orderId} className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                {}
                {needsEvaluation && <NeedsEvaluationNudge orderId={orderId} onExpand={() => setExpandedOrder(orderId)} />}
                {}
                <div
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 cursor-pointer hover:bg-slate-50/50 transition"
                  onClick={() => setExpandedOrder(isExpanded ? null : orderId)}
                >
                  <div className="flex items-center gap-4">
                    {}
                    <div className="relative flex -space-x-2">
                      {(order.items || []).slice(0, 3).map((item, i) => (
                        <img
                          key={item.bookId}
                          src={getImgThumb(item.coverImage)}
                          alt=""
                          loading="lazy"
                          className="h-12 w-9 rounded border-2 border-white object-cover shadow-sm"
                          style={{ zIndex: 3 - i }}
                        />
                      ))}
                      {(order.items?.length || 0) > 3 && (
                        <div className="flex h-12 w-9 items-center justify-center rounded border-2 border-white bg-slate-100 text-xs font-medium text-slate-500 shadow-sm">
                          +{order.items.length - 3}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-slate-800">Order #{orderId}</p>
                      <p className="text-xs text-slate-400">{formatDate(order.createdAt)}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge type="order" value={order.status || "pending"} />
                    <StatusBadge type="payment" value={order.paymentStatus || "pending"} />
                    <span className="text-sm font-bold text-slate-900">{formatCurrency(order.totalPrice)}</span>
                    <svg
                      className={`h-5 w-5 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>

                {}
                {isExpanded && (
                  <div className="border-t border-slate-100">
                    {}
                    {canRetryPayment && (
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border-b border-amber-100 px-5 py-3">
                        <p className="text-sm text-amber-700">Payment pending — complete your VNPay payment to confirm this order.</p>
                        <button
                          type="button"
                          onClick={() => handleRetryPayment(orderId)}
                          disabled={payingOrderId === orderId}
                          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
                        >
                          {payingOrderId === orderId ? "Opening VNPay..." : "Continue Payment"}
                        </button>
                      </div>
                    )}

                    {}
                    {order.status === "pending" && (
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-red-50 border-b border-red-100 px-5 py-3">
                        <p className="text-sm text-red-700">You can cancel this order while it is still pending.</p>
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(orderId)}
                          disabled={isCancelling}
                          className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-60"
                        >
                          {isCancelling ? "Cancelling..." : "Cancel Order"}
                        </button>
                      </div>
                    )}

                    {}
                    {order.status === "cancelled" && order.cancelReason && (
                      <div className="bg-red-50 border-b border-red-100 px-5 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-red-400 mb-1">Cancellation Reason</p>
                        <p className="text-sm text-red-700">{order.cancelReason}</p>
                      </div>
                    )}

                    {}
                    {order.paymentStatus === "refunded" && (
                      <div className="bg-teal-50 border-b border-teal-100 px-5 py-3">
                        <p className="text-sm text-teal-700">
                          Your refund has been completed. If you have not received it, please contact support.
                        </p>
                      </div>
                    )}

                    {}
                    <div className="px-5 py-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Items</h3>
                      <div className="space-y-3">
                        {(order.items || []).map((item) => (
                          <div key={`${orderId}-${item.bookId}`} className="flex items-center gap-4">
                            <Link to={getBookPath({ id: item.bookId, title: item.title })} className="h-14 w-10 flex-shrink-0 overflow-hidden rounded border border-slate-200">
                              <img src={getImgThumb(item.coverImage)} alt="" loading="lazy" className="h-full w-full object-cover" />
                            </Link>
                            <div className="flex-1 min-w-0">
                              <Link to={getBookPath({ id: item.bookId, title: item.title })} className="text-sm font-medium text-slate-800 hover:text-blue-600 line-clamp-1">
                                {item.title || `Book #${item.bookId}`}
                              </Link>
                              <p className="text-xs text-slate-400">Qty: {item.quantity}</p>
                            </div>
                            <p className="text-sm font-semibold text-slate-800 whitespace-nowrap">{formatCurrency(item.price * (item.quantity || 1))}</p>
                          </div>
                        ))}
                      </div>
                      {}
                      <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
                        <div className="text-right">
                          <span className="text-xs text-slate-400">Total: </span>
                          <span className="text-sm font-bold text-slate-900">{formatCurrency(order.totalPrice)}</span>
                        </div>
                      </div>
                    </div>

                    {}
                    <div className="grid gap-px bg-slate-100 sm:grid-cols-2">
                      {}
                      <div className="bg-white px-5 py-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Shipping</h3>
                        <p className="text-sm font-medium text-slate-700">{order.name}</p>
                        <p className="text-sm text-slate-500 mt-0.5">{getShippingLine(order)}</p>
                        <p className="text-xs text-slate-400 mt-1">{order.phone || "—"}</p>
                      </div>

                      {}
                      <div className="bg-white px-5 py-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Payment & Delivery</h3>
                        <div className="space-y-1.5 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Method</span>
                            <span className="font-medium text-slate-700 uppercase text-xs">{order.paymentMethod || "COD"}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Delivery</span>
                            <StatusBadge type="delivery" value={order.delivery?.status || "pending"} />
                          </div>
                          {order.delivery?.trackingCode && (
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Tracking</span>
                              <span className="font-mono text-xs text-slate-700">{order.delivery.trackingCode}</span>
                            </div>
                          )}
                          {order.delivery?.estimatedDeliveryAt && (
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Est. delivery</span>
                              <span className="text-xs font-medium text-slate-700">{formatDate(order.delivery.estimatedDeliveryAt)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {}
                    <div className="border-t border-slate-100 px-5 py-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Delivery Timeline</h3>
                      <OrderTimeline orderCreatedAt={order.createdAt} delivery={order.delivery} />
                    </div>

                    {}
                    {(order.delivery?.status === "delivered" || order.status === "completed") && (
                      <OrderEvaluationSection orderId={orderId} />
                    )}

                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const OrderEvaluationSection = ({ orderId }) => {
  const { data: evaluation, isLoading } = useGetOrderEvaluationQuery(orderId);
  const [submitted, setSubmitted] = useState(false);

  if (isLoading) return null;
  if (evaluation || submitted) return <EvaluationDisplay orderId={orderId} />;
  return <EvaluationForm orderId={orderId} onSubmitted={() => setSubmitted(true)} />;
};

export default OrderPage;
