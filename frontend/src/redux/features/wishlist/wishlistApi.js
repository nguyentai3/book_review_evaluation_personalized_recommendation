import { createApi } from "@reduxjs/toolkit/query/react";
import getBaseUrl from "../../../utils/baseURL";

const wishlistBaseQuery = async ({ url, method = "GET" }) => {
  const token = localStorage.getItem("token");

  if (!token) {
    return {
      error: {
        status: 401,
        data: { message: "Authentication required" },
      },
    };
  }

  try {
    const response = await fetch(`${getBaseUrl()}${url}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      credentials: "include",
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
        status: "FETCH_ERROR",
        data: { message: error.message || "Network error" },
      },
    };
  }
};

const wishlistApi = createApi({
  reducerPath: "wishlistApi",
  baseQuery: wishlistBaseQuery,
  tagTypes: ["Wishlist"],
  endpoints: (builder) => ({
    getWishlist: builder.query({
      query: () => ({ url: "/api/users/wishlist" }),
      providesTags: ["Wishlist"],
      transformResponse: (response) =>
        Array.isArray(response) ? response : response?.items || [],
    }),
    addToWishlist: builder.mutation({
      query: (bookId) => ({
        url: `/api/users/wishlist/${bookId}`,
        method: "POST",
      }),
      invalidatesTags: ["Wishlist"],
    }),
    removeFromWishlist: builder.mutation({
      query: (bookId) => ({
        url: `/api/users/wishlist/${bookId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Wishlist"],
    }),
  }),
});

export const {
  useGetWishlistQuery,
  useAddToWishlistMutation,
  useRemoveFromWishlistMutation,
} = wishlistApi;

export default wishlistApi;
