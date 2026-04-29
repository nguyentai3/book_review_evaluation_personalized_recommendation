import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import getBaseUrl from "../../../utils/baseURL";
import { getAdminToken } from "../../../utils/adminAuth";

const adminOrdersApi = createApi({
  reducerPath: "adminOrdersApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${getBaseUrl()}/api/admin/orders`,
    prepareHeaders: (headers) => {
      const token = getAdminToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ["AdminOrders"],
  endpoints: (builder) => ({
    getAdminOrders: builder.query({
      query: (params = {}) => {
        const searchParams = new URLSearchParams(params);
        const queryString = searchParams.toString();
        return queryString ? `/?${queryString}` : "/";
      },
      providesTags: ["AdminOrders"],
    }),
    getAdminOrderById: builder.query({
      query: (id) => `/${id}`,
      providesTags: ["AdminOrders"],
    }),
    updateAdminOrder: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminOrders"],
    }),
  }),
});

export const {
  useGetAdminOrdersQuery,
  useGetAdminOrderByIdQuery,
  useUpdateAdminOrderMutation,
} = adminOrdersApi;

export default adminOrdersApi;
