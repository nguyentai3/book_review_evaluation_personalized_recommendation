import React from "react";

const palette = {
  order: {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    confirmed: "bg-blue-50 text-blue-700 border-blue-200",
    shipped: "bg-indigo-50 text-indigo-700 border-indigo-200",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    cancelled: "bg-rose-50 text-rose-700 border-rose-200",
  },
  payment: {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    failed: "bg-rose-50 text-rose-700 border-rose-200",
    refunded: "bg-teal-50 text-teal-700 border-teal-200",
  },
  delivery: {
    pending: "bg-slate-50 text-slate-700 border-slate-200",
    processing: "bg-blue-50 text-blue-700 border-blue-200",
    delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
    cancelled: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

const toLabel = (value) => {
  if (!value) return "Pending";
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const StatusBadge = ({ value, type = "order", className = "" }) => {
  const key = value || "pending";
  const variant = palette[type]?.[key] || "bg-slate-50 text-slate-700 border-slate-200";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${variant} ${className}`}
    >
      {toLabel(key)}
    </span>
  );
};

export default StatusBadge;
