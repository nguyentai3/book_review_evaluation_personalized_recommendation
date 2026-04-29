import React from "react";

const stepConfig = [
  { key: "placed", label: "Placed" },
  { key: "processing", label: "Processing" },
  { key: "delivered", label: "Delivered" },
];

const resolveCurrentStep = (deliveryStatus) => {
  switch (deliveryStatus) {
    case "processing":
      return 1;
    case "delivered":
      return 2;
    case "cancelled":
      return -1;
    default:
      return 0;
  }
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
};

const OrderTimeline = ({ orderCreatedAt, delivery }) => {
  const deliveryStatus = delivery?.status || "pending";
  const stepIndex = resolveCurrentStep(deliveryStatus);

  const timestamps = {
    placed: orderCreatedAt,
    processing:
      deliveryStatus === "processing" || stepIndex > 1 ? delivery?.updatedAt : null,
    delivered: delivery?.deliveredAt,
  };

  if (deliveryStatus === "cancelled") {
    return (
      <div className="rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700">
        Delivery has been cancelled.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {stepConfig.map((step, index) => {
          const reached = stepIndex >= index;
          return (
            <React.Fragment key={step.key}>
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold ${
                    reached
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  {index + 1}
                </span>
                <span className={`text-xs font-medium ${reached ? "text-slate-700" : "text-slate-400"}`}>
                  {step.label}
                </span>
              </div>
              {index < stepConfig.length - 1 && (
                <span className={`h-px w-8 ${stepIndex > index ? "bg-blue-500" : "bg-slate-200"}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <div className="grid gap-2 text-xs text-slate-500 md:grid-cols-2">
        {stepConfig.map((step) => (
          <p key={step.key}>
            <span className="font-semibold text-slate-600">{step.label}:</span>{" "}
            {formatDate(timestamps[step.key]) || "—"}
          </p>
        ))}
      </div>
    </div>
  );
};

export default OrderTimeline;
