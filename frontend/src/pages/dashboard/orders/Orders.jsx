import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Swal from "sweetalert2";
import {
  useGetAdminOrdersQuery,
  useGetAdminOrderByIdQuery,
  useUpdateAdminOrderMutation,
} from "../../../redux/features/orders/adminOrdersApi";
import StatusBadge from "../../../components/orders/StatusBadge";
import OrderTimeline from "../../../components/orders/OrderTimeline";

const statusOptions = [
  "pending",
  "confirmed",
  "shipped",
  "completed",
  "cancelled",
];

const paymentOptions = ["pending", "paid", "failed", "refunded"];

const deliveryOptions = [
  "pending",
  "processing",
  "delivered",
  "cancelled",
];

const statusSelectClasses = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  confirmed: "border-blue-200 bg-blue-50 text-blue-700",
  shipped: "border-indigo-200 bg-indigo-50 text-indigo-700",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700",
};

const paymentSelectClasses = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
  refunded: "border-teal-200 bg-teal-50 text-teal-700",
};

const deliverySelectClasses = {
  pending: "border-slate-200 bg-slate-50 text-slate-700",
  processing: "border-blue-200 bg-blue-50 text-blue-700",
  delivered: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700",
};

const allowedOrderTransitions = {
  pending: ["pending", "confirmed", "cancelled"],
  confirmed: ["confirmed", "shipped", "cancelled"],
  shipped: ["shipped", "completed", "cancelled"],
  completed: ["completed"],
  cancelled: ["cancelled"],
};

const allowedPaymentTransitions = {
  pending: ["pending", "paid", "failed"],
  paid: ["paid", "refunded"],
  failed: ["failed", "pending"],
  refunded: ["refunded"],
};

const allowedDeliveryTransitions = {
  pending: ["pending", "processing", "cancelled"],
  processing: ["processing", "delivered", "cancelled"],
  delivered: ["delivered"],
  cancelled: ["cancelled"],
};

const getAvailableOptions = (currentStatus, allOptions, transitionsMap) => {
  const allowed = transitionsMap[currentStatus] || [currentStatus];
  return allOptions.filter((opt) => allowed.includes(opt));
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(value) || 0);

const formatStatusLabel = (value) =>
  value
    ? value
        .replaceAll("_", " ")
        .replace(/\b\w/g, (char) => char.toUpperCase())
    : "Pending";

const toInputDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const createDeliveryDraft = (delivery) => {
  const safeDelivery =
    delivery && typeof delivery === "object" ? delivery : {};

  return {
    deliveryStatus: safeDelivery.status || "pending",
    trackingCode: safeDelivery.trackingCode || "",
    carrier: safeDelivery.carrier || "",
    estimatedDeliveryAt: toInputDateTime(safeDelivery.estimatedDeliveryAt),
    note: safeDelivery.note || "",
  };
};

const Orders = () => {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const [expandedId, setExpandedId] = useState(null);
  const [deliveryDrafts, setDeliveryDrafts] = useState({});
  const [page, setPage] = useState(0);
  const pageSize = 20;

  const [filters, setFilters] = useState({
    status: "",
    paymentStatus: "",
    deliveryStatus: "",
    search: initialSearch,
  });

  const queryParams = useMemo(() => {
    const params = { limit: pageSize, offset: page * pageSize };
    if (filters.status) params.status = filters.status;
    if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus;
    if (filters.deliveryStatus) params.deliveryStatus = filters.deliveryStatus;
    if (filters.search) params.search = filters.search;
    return params;
  }, [filters, page]);

  const { data, isLoading, isError } = useGetAdminOrdersQuery(queryParams);
  const orders = data?.orders || [];
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / pageSize);
  const {
    data: selectedOrder,
    isFetching: isFetchingOrder,
  } = useGetAdminOrderByIdQuery(expandedId, { skip: !expandedId });
  const [updateOrder, { isLoading: isUpdating }] = useUpdateAdminOrderMutation();
  const selectedOrderId = selectedOrder?.id ?? selectedOrder?._id;
  const selectedDeliveryDraft =
    (selectedOrderId && deliveryDrafts[selectedOrderId]) ||
    createDeliveryDraft(selectedOrder?.delivery);

  const summary = useMemo(() => {
    const totalOrders = total;
    const totalRevenue = orders.reduce(
      (sum, order) => sum + Number(order.totalPrice || 0),
      0
    );
    const pendingOrders = orders.filter((order) => order.status === "pending").length;
    const paidOrders = orders.filter((order) => order.paymentStatus === "paid").length;
    const deliveringOrders = orders.filter(
      (order) => order.delivery?.status === "processing"
    ).length;
    return { totalOrders, totalRevenue, pendingOrders, paidOrders, deliveringOrders };
  }, [orders, total]);

  const handleUpdate = async (orderId, payload) => {
    try {
      await updateOrder({ id: orderId, ...payload }).unwrap();
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "Order updated",
        showConfirmButton: false,
        timer: 1500,
      });
    } catch (error) {
      console.error("Failed to update order", error);
      Swal.fire({
        icon: "error",
        title: "Update failed",
        text: error?.data?.message || "Failed to update order",
      });
    }
  };

  const handleStatusChange = async (orderId, field, newValue, currentValue) => {
    if (newValue === currentValue) return;
    const label = formatStatusLabel(newValue);

    if (field === "status" && newValue === "cancelled") {
      const result = await Swal.fire({
        title: "Cancel this order?",
        text: "This will cancel the order and restore stock. If payment was already made, the payment will be refunded.",
        icon: "warning",
        input: "textarea",
        inputLabel: "Cancellation reason",
        inputPlaceholder: "Enter the reason for cancelling this order...",
        inputValidator: (value) => {
          if (!value || !value.trim()) return "Please provide a reason for cancellation.";
        },
        showCancelButton: true,
        confirmButtonText: "Yes, cancel order",
        cancelButtonText: "Keep order",
      });
      if (!result.isConfirmed) return;
      await handleUpdate(orderId, { status: "cancelled", cancelReason: result.value.trim() });
      return;
    }

    const result = await Swal.fire({
      title: `Change ${field} to "${label}"?`,
      text: "Are you sure you want to update this status?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, update",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;
    const payload = {};
    if (field === "status") payload.status = newValue;
    else if (field === "paymentStatus") payload.paymentStatus = newValue;
    else if (field === "deliveryStatus") payload.deliveryStatus = newValue;
    await handleUpdate(orderId, payload);
  };

  const toggleExpanded = (orderId) => {
    setExpandedId((prev) => (prev === orderId ? null : orderId));
  };

  const formatAddress = (address) => {
    if (!address) return "—";
    if (typeof address === "string") return address;
    if (typeof address !== "object") return String(address);
    const parts = [
      address.address,
      address.street,
      address.city,
      address.state,
      address.zipcode,
      address.zip,
      address.country,
    ].filter(Boolean);
    return parts.length ? parts.join(", ") : "—";
  };

  const formatShippingAddress = (shippingAddress) => {
    if (!shippingAddress) return null;

    const summary = [
      shippingAddress.line1,
      shippingAddress.city,
      shippingAddress.region,
      shippingAddress.postalCode,
      shippingAddress.country,
    ]
      .filter(Boolean)
      .join(", ");

    return {
      summary: summary || "—",
      recipient: shippingAddress.recipientName || null,
      email: shippingAddress.recipientEmail || null,
      phone: shippingAddress.phone || null,
    };
  };

  const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  };

  const updateDraft = (orderId, field, value) => {
    setDeliveryDrafts((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || createDeliveryDraft()),
        [field]: value,
      },
    }));
  };

  const saveDeliveryDraft = async (orderId) => {
    const draft =
      deliveryDrafts[orderId] ||
      (orderId === selectedOrderId ? selectedDeliveryDraft : createDeliveryDraft());
    if (!draft) return;
    await handleUpdate(orderId, {
      deliveryStatus: draft.deliveryStatus,
      trackingCode: draft.trackingCode,
      carrier: draft.carrier,
      estimatedDeliveryAt: draft.estimatedDeliveryAt || null,
      note: draft.note,
    });
  };

  if (isLoading) return <div>Loading orders...</div>;
  if (isError) return <div className="text-red-600">Failed to load orders.</div>;

  return (
    <section className="rounded-2xl border border-slate-100 bg-white/90 p-6 shadow-sm space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-800">Orders</h2>
          <p className="text-sm text-slate-500">
            Track orders, update fulfillment, and manage payments.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={filters.search}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, search: event.target.value }))
            }
            onKeyDown={() => setPage(0)}
            placeholder="Search name or email"
            className="w-64 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          <select
            value={filters.status}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, status: event.target.value }));
              setPage(0);
            }}
            className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All Status</option>
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
          <select
            value={filters.paymentStatus}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, paymentStatus: event.target.value }));
              setPage(0);
            }}
            className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All Payments</option>
            {paymentOptions.map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
          <select
            value={filters.deliveryStatus}
            onChange={(event) => {
              setFilters((prev) => ({ ...prev, deliveryStatus: event.target.value }));
              setPage(0);
            }}
            className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">All Deliveries</option>
            {deliveryOptions.map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-400">Total Orders</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{summary.totalOrders}</p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-amber-500">Pending</p>
          <p className="mt-2 text-2xl font-semibold text-amber-700">{summary.pendingOrders}</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-emerald-500">Paid</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700">{summary.paidOrders}</p>
        </div>
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-indigo-500">Processing</p>
          <p className="mt-2 text-2xl font-semibold text-indigo-700">{summary.deliveringOrders}</p>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-blue-500">Revenue</p>
          <p className="mt-2 text-2xl font-semibold text-blue-700">
            {formatCurrency(summary.totalRevenue)}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr className="text-left">
              <th className="py-3 px-4">Order</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Total</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Payment</th>
              <th className="py-3 px-4">Delivery</th>
              <th className="py-3 px-4">Method</th>
              <th className="py-3 px-4">Items</th>
              <th className="py-3 px-4">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((order) => {
              const orderId = order?.id ?? order?._id;
              const isExpanded = expandedId === orderId;
              const hasDetails = selectedOrder && selectedOrderId === orderId;
              const delivery = order.delivery || {};
              const normalizedShipping = hasDetails
                ? formatShippingAddress(selectedOrder.shippingAddress)
                : null;
              return (
                <React.Fragment key={orderId}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-800">#{orderId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{order.name}</div>
                      <div className="text-xs text-slate-500">{order.email}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold">{formatCurrency(order.totalPrice)}</td>
                    <td className="py-3 px-4">
                      <select
                        value={order.status || "pending"}
                        className={`border rounded-full px-3 py-1 text-xs font-semibold ${statusSelectClasses[order.status] || "border-gray-200 bg-white text-gray-700"}`}
                        onChange={(event) =>
                          handleStatusChange(orderId, "status", event.target.value, order.status || "pending")
                        }
                        disabled={isUpdating}
                      >
                        {getAvailableOptions(order.status || "pending", statusOptions, allowedOrderTransitions).map((status) => (
                          <option key={status} value={status}>
                            {formatStatusLabel(status)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={order.paymentStatus || "pending"}
                        className={`border rounded-full px-3 py-1 text-xs font-semibold ${paymentSelectClasses[order.paymentStatus] || "border-gray-200 bg-white text-gray-700"}`}
                        onChange={(event) =>
                          handleStatusChange(orderId, "paymentStatus", event.target.value, order.paymentStatus || "pending")
                        }
                        disabled={isUpdating}
                      >
                        {getAvailableOptions(order.paymentStatus || "pending", paymentOptions, allowedPaymentTransitions).map((status) => (
                          <option key={status} value={status}>
                            {formatStatusLabel(status)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-1">
                        <select
                          value={delivery.status || "pending"}
                          className={`border rounded-full px-3 py-1 text-xs font-semibold ${deliverySelectClasses[delivery.status] || "border-gray-200 bg-white text-gray-700"}`}
                          onChange={(event) =>
                            handleStatusChange(orderId, "deliveryStatus", event.target.value, delivery.status || "pending")
                          }
                          disabled={isUpdating}
                        >
                          {getAvailableOptions(delivery.status || "pending", deliveryOptions, allowedDeliveryTransitions).map((status) => (
                            <option key={status} value={status}>
                              {formatStatusLabel(status)}
                            </option>
                          ))}
                        </select>
                        <span className="text-[11px] text-slate-500">
                          {delivery.trackingCode ? `Tracking: ${delivery.trackingCode}` : "No tracking"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {order.paymentMethod || "cod"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{order.itemsCount || 0}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(orderId)}
                        className="text-blue-600 hover:text-blue-800 text-sm font-semibold"
                      >
                        {isExpanded ? "Hide details" : "View details"}
                      </button>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-slate-50/80">
                      <td colSpan="9" className="px-4 py-6">
                        {isFetchingOrder && (
                          <div className="text-sm text-slate-500">Loading details...</div>
                        )}
                        {!isFetchingOrder && hasDetails && (
                          <div className="grid gap-4 lg:grid-cols-3">
                            <div className="rounded-xl border border-slate-100 bg-white p-4">
                              <p className="text-xs uppercase text-slate-400">Customer</p>
                              <p className="mt-2 font-semibold text-slate-800">{selectedOrder.name}</p>
                              <p className="text-sm text-slate-500">{selectedOrder.email}</p>
                              <p className="text-sm text-slate-500">{selectedOrder.phone || "—"}</p>
                            </div>

                            <div className="rounded-xl border border-slate-100 bg-white p-4">
                              <p className="text-xs uppercase text-slate-400">Shipping Address</p>
                              {normalizedShipping ? (
                                <div className="mt-2 space-y-1 text-sm text-slate-700">
                                  <p>{normalizedShipping.summary}</p>
                                  <p className="text-xs text-slate-500">
                                    Recipient: {normalizedShipping.recipient || selectedOrder.name || "—"}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    Contact: {normalizedShipping.phone || selectedOrder.phone || "—"}
                                    {normalizedShipping.email ? ` | ${normalizedShipping.email}` : ""}
                                  </p>
                                </div>
                              ) : (
                                <p className="mt-2 text-sm text-slate-700">
                                  {formatAddress(selectedOrder.address)}
                                </p>
                              )}
                              <p className="mt-3 text-xs uppercase text-slate-400">Created</p>
                              <p className="text-sm text-slate-700">{formatDate(selectedOrder.createdAt)}</p>
                            </div>

                            <div className="rounded-xl border border-slate-100 bg-white p-4">
                              <p className="text-xs uppercase text-slate-400">Payment</p>
                              <div className="mt-2 space-y-2 text-sm text-slate-700">
                                <p>
                                  Status: <StatusBadge type="payment" value={selectedOrder.paymentStatus} />
                                </p>
                                <p>
                                  Method: <span className="font-medium">{selectedOrder.paymentMethod}</span>
                                </p>
                                <p>
                                  Txn Ref: <span className="font-medium">{selectedOrder.txnRef || "—"}</span>
                                </p>
                                <p>
                                  Paid At: <span className="font-medium">{formatDate(selectedOrder.paidAt)}</span>
                                </p>
                              </div>
                            </div>

                            {selectedOrder.cancelReason && (
                              <div className="lg:col-span-3 rounded-xl border border-rose-100 bg-rose-50/60 p-4">
                                <p className="text-xs uppercase text-rose-400">Cancellation Reason</p>
                                <p className="mt-2 text-sm text-rose-700">{selectedOrder.cancelReason}</p>
                              </div>
                            )}

                            <div className="lg:col-span-3 rounded-xl border border-slate-100 bg-white p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs uppercase text-slate-400">Delivery Workflow</p>
                                <div className="flex gap-2">
                                  <StatusBadge type="order" value={selectedOrder.status} />
                                  <StatusBadge type="delivery" value={selectedOrder.delivery?.status || "pending"} />
                                </div>
                              </div>

                              <OrderTimeline
                                orderCreatedAt={selectedOrder.createdAt}
                                delivery={selectedOrder.delivery}
                              />

                              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                                <select
                                  value={selectedDeliveryDraft.deliveryStatus}
                                  onChange={(event) =>
                                    updateDraft(
                                      selectedOrderId,
                                      "deliveryStatus",
                                      event.target.value
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                >
                                  {getAvailableOptions(
                                    selectedOrder?.delivery?.status || "pending",
                                    deliveryOptions,
                                    allowedDeliveryTransitions
                                  ).map((status) => (
                                    <option key={status} value={status}>
                                      {formatStatusLabel(status)}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  value={selectedDeliveryDraft.carrier}
                                  onChange={(event) =>
                                    updateDraft(selectedOrderId, "carrier", event.target.value)
                                  }
                                  placeholder="Carrier"
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                />
                                <input
                                  value={selectedDeliveryDraft.trackingCode}
                                  onChange={(event) =>
                                    updateDraft(
                                      selectedOrderId,
                                      "trackingCode",
                                      event.target.value
                                    )
                                  }
                                  placeholder="Tracking code"
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                />
                                <input
                                  type="datetime-local"
                                  value={selectedDeliveryDraft.estimatedDeliveryAt}
                                  onChange={(event) =>
                                    updateDraft(
                                      selectedOrderId,
                                      "estimatedDeliveryAt",
                                      event.target.value
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => saveDeliveryDraft(selectedOrderId)}
                                  disabled={isUpdating}
                                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                                >
                                  Save delivery
                                </button>
                              </div>

                              <textarea
                                value={selectedDeliveryDraft.note}
                                onChange={(event) =>
                                  updateDraft(selectedOrderId, "note", event.target.value)
                                }
                                placeholder="Delivery note"
                                rows={2}
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              />
                            </div>

                            <div className="lg:col-span-3 rounded-xl border border-slate-100 bg-white p-4">
                              <p className="text-xs uppercase text-slate-400 mb-3">Items</p>
                              {selectedOrder.items?.length ? (
                                <div className="grid gap-2">
                                  {selectedOrder.items.map((item) => (
                                    <div
                                      key={`${selectedOrderId}-${item.bookId}`}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-sm"
                                    >
                                      <div>
                                        <p className="font-medium text-slate-800">{item.title}</p>
                                        <p className="text-xs text-slate-500">Qty: {item.quantity}</p>
                                      </div>
                                      <div className="font-semibold text-slate-700">
                                        {formatCurrency(item.price)}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-500">No items found.</p>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {orders.length === 0 && (
              <tr>
                <td colSpan="9" className="py-6 text-center text-gray-500">
                  No orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2">
          <p className="text-sm text-slate-500">
            Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total} orders
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="flex items-center px-3 text-sm text-slate-600">
              {page + 1} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default Orders;
