import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { fetchWithAuth } from "../../../utils/authFetch";
import { getAdminToken } from "../../../utils/adminAuth";
import getBaseUrl from "../../../utils/baseURL";

const buildBooksSearchQuery = (params = {}) => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    searchParams.set(key, String(value));
  });

  const queryString = searchParams.toString();
  return queryString ? `/search?${queryString}` : "/search";
};

const booksApi = createApi({
  reducerPath: "booksApi",
  baseQuery: fetchBaseQuery({ baseUrl: "/api/books" }),
  tagTypes: ["Books", "Reviews", "MyReviews"],
  endpoints: (builder) => ({
    getBooks: builder.query({
      query: () => "/",
      providesTags: ["Books"],
    }),
    getBookById: builder.query({
      query: (id) => `/${id}`,
      providesTags: (result, error, id) => [{ type: "Books", id }],
    }),
    getBookRecommendations: builder.query({
      async queryFn({ id, limit = 4 }) {
        try {
          const token = localStorage.getItem("token");
          const headers = {};
          if (token) {
            headers["Authorization"] = `Bearer ${token}`;
          }

          const response = await fetch(
            `${getBaseUrl()}/api/books/${id}/recommendations?limit=${limit}`,
            { headers }
          );
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to fetch recommendations" },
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
      },
    }),
    getUserRecommendations: builder.query({
      async queryFn({ limit = 10 }) {
        try {
          const { fetchWithAuth } = await import("../../../utils/authFetch");
          const response = await fetchWithAuth(
            `/api/users/recommendations?limit=${limit}`
          );
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to fetch user recommendations" },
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
      },
    }),
    getBookReviews: builder.query({
      async queryFn(id) {
        try {
          const token = localStorage.getItem("token");
          const headers = {};
          if (token) headers["Authorization"] = `Bearer ${token}`;

          const response = await fetch(`${getBaseUrl()}/api/books/${id}/reviews`, { headers });
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return { error: { status: response.status, data: data || { message: "Failed to fetch reviews" } } };
          }
          return { data };
        } catch (error) {
          return { error: { status: "FETCH_ERROR", data: { message: error.message || "Network error" } } };
        }
      },
      providesTags: (result, error, id) => [{ type: "Reviews", id }],
    }),
    getMyReviews: builder.query({
      async queryFn() {
        try {
          const response = await fetchWithAuth("/api/users/my-reviews");
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return { error: { status: response.status, data: data || { message: "Failed to fetch reviews" } } };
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
      },
      providesTags: ["MyReviews"],
    }),
    searchBooks: builder.query({
      query: (params = {}) => buildBooksSearchQuery(params),
    }),
    addBook: builder.mutation({
      query: (newBook) => ({
        url: "/create-book",
        method: "POST",
        body: newBook,
        headers: {
          Authorization: `Bearer ${getAdminToken() || ""}`,
        },
      }),
      invalidatesTags: ["Books"],
    }),
    uploadBookCover: builder.mutation({
      async queryFn(file) {
        try {
          const formData = new FormData();
          formData.append("image", file);

          const response = await fetch(`${getBaseUrl()}/api/upload/book-cover`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${getAdminToken() || ""}`,
            },
            body: formData,
          });

          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to upload book cover" },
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
      },
    }),
    addBookReview: builder.mutation({
      async queryFn({ id, ...review }) {
        try {
          const response = await fetchWithAuth(`/api/books/${id}/reviews`, {
            method: "POST",
            body: JSON.stringify(review),
          });
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to submit review" },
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
      },
      invalidatesTags: (result, error, { id }) => [{ type: "Reviews", id }, "MyReviews"],
    }),
    resubmitReview: builder.mutation({
      async queryFn({ id, reviewId, ...review }) {
        try {
          const response = await fetchWithAuth(`/api/books/${id}/reviews/${reviewId}/resubmit`, {
            method: "PATCH",
            body: JSON.stringify(review),
          });
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to resubmit review" },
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
      },
      invalidatesTags: (result, error, { id }) => [{ type: "Reviews", id }, "MyReviews"],
    }),
    editReview: builder.mutation({
      async queryFn({ id, reviewId, ...review }) {
        try {
          const response = await fetchWithAuth(`/api/books/${id}/reviews/${reviewId}/edit`, {
            method: "PATCH",
            body: JSON.stringify(review),
          });
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to edit review" },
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
      },
      invalidatesTags: (result, error, { id }) => [{ type: "Reviews", id }, "MyReviews"],
    }),
    deleteMyReview: builder.mutation({
      async queryFn({ bookId, reviewId }) {
        try {
          const response = await fetchWithAuth(`/api/books/${bookId}/reviews/${reviewId}`, {
            method: "DELETE",
          });
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to delete review" },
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
      },
      invalidatesTags: (result, error, { bookId }) => [{ type: "Reviews", id: bookId }, "MyReviews"],
    }),
    updateBook: builder.mutation({
      query: ({ id, ...rest }) => ({
        url: `/edit/${id}`,
        method: "PUT",
        body: rest,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getAdminToken() || ""}`,
        },
      }),
      invalidatesTags: ["Books"],
    }),
    deleteBook: builder.mutation({
      query: (id) => ({
        url: `/${id}`,
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${getAdminToken() || ""}`,
        },
      }),
      invalidatesTags: ["Books"],
    }),
    voteReview: builder.mutation({
      async queryFn({ bookId, reviewId, vote }) {
        try {
          const response = await fetchWithAuth(
            `/api/books/${bookId}/reviews/${reviewId}/vote`,
            {
              method: "POST",
              body: JSON.stringify({ vote }),
            }
          );
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to vote" },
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
      },
      invalidatesTags: (result, error, { bookId }) => [{ type: "Reviews", id: bookId }, "MyReviews"],
    }),
    reportReview: builder.mutation({
      async queryFn({ bookId, reviewId, reason, detail }) {
        try {
          const response = await fetchWithAuth(
            `/api/books/${bookId}/reviews/${reviewId}/report`,
            {
              method: "POST",
              body: JSON.stringify({ reason, detail }),
            }
          );
          const data = await response.json().catch(() => null);

          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: data || { message: "Failed to report review" },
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
      },
    }),
  }),
});

export const {
  useGetBooksQuery,
  useGetBookByIdQuery,
  useGetBookRecommendationsQuery,
  useGetUserRecommendationsQuery,
  useGetBookReviewsQuery,
  useSearchBooksQuery,
  useAddBookMutation,
  useUploadBookCoverMutation,
  useAddBookReviewMutation,
  useResubmitReviewMutation,
  useEditReviewMutation,
  useDeleteMyReviewMutation,
  useUpdateBookMutation,
  useDeleteBookMutation,
  useVoteReviewMutation,
  useGetMyReviewsQuery,
  useReportReviewMutation,
} = booksApi;
export default booksApi;
