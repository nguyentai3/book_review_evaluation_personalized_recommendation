import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import getBaseUrl from "../../../utils/baseURL";
import { getAdminToken } from "../../../utils/adminAuth";

const usersApi = createApi({
  reducerPath: "usersApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${getBaseUrl()}/api/admin/users`,
    prepareHeaders: (headers) => {
      const token = getAdminToken();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ["Users"],
  endpoints: (builder) => ({
    getAdminUsers: builder.query({
      query: (params = {}) => {
        const searchParams = new URLSearchParams(params);
        const queryString = searchParams.toString();
        return queryString ? `/?${queryString}` : "/";
      },
      providesTags: ["Users"],
    }),
    createAdminUser: builder.mutation({
      query: (body) => ({
        url: "/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Users"],
    }),
    updateAdminUser: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Users"],
    }),
    deleteAdminUser: builder.mutation({
      query: ({ id, reason }) => ({
        url: `/${id}`,
        method: "DELETE",
        body: { reason },
      }),
      invalidatesTags: ["Users"],
    }),
  }),
});

export const {
  useGetAdminUsersQuery,
  useCreateAdminUserMutation,
  useUpdateAdminUserMutation,
  useDeleteAdminUserMutation,
} = usersApi;

export default usersApi;
