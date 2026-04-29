

import { createApi } from "@reduxjs/toolkit/query/react";
import { fetchWithAuth } from "../../../utils/authFetch";

const ordersBaseQuery = async ({ url, method = "GET", body }) => {
  try {
    const response = await fetchWithAuth(`/api/orders${url}`, {
      method,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        error: {
          status: response.status,
          data: data || { message: "Request failed" },
        },
      };
    }

    return { data };
  } catch (error) {
    return {
      error: {
        status: error.message === "Authentication required" ? 401 : "FETCH_ERROR",
        data: { message: error.message || "Network error" },
      },
    };
  }
};

const ordersApi = createApi({
  reducerPath: "ordersApi",
  baseQuery: ordersBaseQuery,
  tagTypes: ["Orders", "Evaluations"],
  endpoints: (builder) => ({
    createOrder: builder.mutation({
      query: (newOrder) => ({
        url: "/",
        method: "POST",
        body: newOrder,
      }),
      invalidatesTags: ["Orders"],
    }),
    getMyOrders: builder.query({
      query: () => ({
        url: `/mine`,
      }),
      providesTags: ["Orders"],
    }),
    cancelMyOrder: builder.mutation({
      query: ({ orderId, cancelReason }) => ({
        url: `/${orderId}/cancel`,
        method: "PATCH",
        body: { cancelReason },
      }),
      invalidatesTags: ["Orders"],
    }),
    submitEvaluation: builder.mutation({
      query: ({ orderId, ...body }) => ({
        url: `/${orderId}/evaluate`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Orders", "Evaluations"],
    }),
    getOrderEvaluation: builder.query({
      query: (orderId) => ({
        url: `/${orderId}/evaluation`,
      }),
      providesTags: (_result, _err, orderId) => [{ type: "Evaluations", id: orderId }],
    }),
    getMyEvaluations: builder.query({
      query: () => ({
        url: `/evaluations/mine`,
      }),
      providesTags: ["Evaluations"],
    }),

  }),
});

export const {
  useCreateOrderMutation,
  useGetMyOrdersQuery,
  useCancelMyOrderMutation,
  useSubmitEvaluationMutation,
  useGetOrderEvaluationQuery,
  useGetMyEvaluationsQuery,
} = ordersApi;

export default ordersApi;
