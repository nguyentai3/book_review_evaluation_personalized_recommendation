import getBaseUrl from "./baseURL";
import { fetchWithAuth } from "./authFetch";

export const createVnpayPayment = async (orderId) => {
  const response = await fetchWithAuth(`${getBaseUrl()}/api/payments/vnpay/create`, {
    method: "POST",
    body: JSON.stringify({ orderId }),
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || "Failed to create VNPay payment");
  }

  return payload;
};
