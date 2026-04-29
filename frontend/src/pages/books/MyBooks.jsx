import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { Link } from "react-router-dom";
import { HiHandThumbUp } from "react-icons/hi2";
import Swal from "sweetalert2";
import { useAuth } from "../../context/useAuth";
import { useGetMyOrdersQuery } from "../../redux/features/orders/ordersApi";
import {
  useGetWishlistQuery,
  useRemoveFromWishlistMutation,
} from "../../redux/features/wishlist/wishlistApi";
import {
  useGetMyReviewsQuery,
  useResubmitReviewMutation,
  useEditReviewMutation,
  useDeleteMyReviewMutation,
} from "../../redux/features/books/booksApi";
import { getImgPlaceholder, getImgThumb } from "../../utils/getImgUrl";
import { getBookPath } from "../../utils/bookRoutes";

const formatDate = (value) => {
  if (!value) return "Recently";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Recently";
  return parsed.toLocaleDateString("en-GB");
};

const MyBooks = () => {
  const { currentUser } = useAuth();
  const [feedback, setFeedback] = useState("");
  const {
    data: wishlist = [],
    isLoading: isWishlistLoading,
    isError: isWishlistError,
  } = useGetWishlistQuery(currentUser ? undefined : skipToken);
  const {
    data: orders = [],
    isLoading: isOrdersLoading,
    isError: isOrdersError,
  } = useGetMyOrdersQuery(currentUser ? undefined : skipToken);
  const [removeFromWishlist, { isLoading: isRemoving }] =
    useRemoveFromWishlistMutation();
  const {
    data: myReviews = [],
    isLoading: isReviewsLoading,
    isError: isReviewsError,
  } = useGetMyReviewsQuery(currentUser ? undefined : skipToken);
  const [resubmitReview, { isLoading: isResubmittingReview }] =
    useResubmitReviewMutation();
  const [editReview, { isLoading: isEditingReview }] =
    useEditReviewMutation();
  const [deleteMyReview, { isLoading: isDeletingReview }] =
    useDeleteMyReviewMutation();
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [reviewDraft, setReviewDraft] = useState({
    title: "",
    body: "",
    rating: 5,
  });
  const [reviewFeedback, setReviewFeedback] = useState("");
  const wishlistItems = currentUser && Array.isArray(wishlist) ? wishlist : [];
  const userOrders = useMemo(
    () => (currentUser && Array.isArray(orders) ? orders : []),
    [currentUser, orders]
  );

  const purchasedBooks = useMemo(() => {
    const byBookId = new Map();

    userOrders
      .filter((order) => {
        if (!order) return false;
        if (order.status === "cancelled") return false;
        return order.paymentStatus === "paid" || order.status === "completed";
      })
      .forEach((order) => {
      (order.items || []).forEach((item) => {
        const key = String(item.bookId);
        const existing = byBookId.get(key);
        const orderDate = order.createdAt || order.updatedAt;

        if (existing) {
          existing.quantity += Number(item.quantity || 1);
          if (
            orderDate &&
            (!existing.lastOrderedAt ||
              new Date(orderDate) > new Date(existing.lastOrderedAt))
          ) {
            existing.lastOrderedAt = orderDate;
          }
          return;
        }

        byBookId.set(key, {
          id: item.bookId,
          title: item.title,
          coverImage: item.coverImage,
          quantity: Number(item.quantity || 1),
          price: Number(item.price || 0),
          lastOrderedAt: orderDate,
        });
      });
    });

    return Array.from(byBookId.values()).sort((a, b) => {
      const aTime = a.lastOrderedAt ? new Date(a.lastOrderedAt).getTime() : 0;
      const bTime = b.lastOrderedAt ? new Date(b.lastOrderedAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [userOrders]);

  const handleRemove = async (bookId) => {
    setFeedback("");
    try {
      await removeFromWishlist(bookId).unwrap();
      setFeedback("Removed from Want to Read.");
    } catch (error) {
      setFeedback(error?.data?.message || "Failed to update wishlist.");
    }
  };

  const handleOpenResubmit = (review) => {
    setReviewFeedback("");
    setEditingReviewId(review.id);
    setReviewDraft({
      title: review.title || "",
      body: review.body || "",
      rating: Number(review.rating || 5),
    });
  };

  const handleCancelResubmit = () => {
    setEditingReviewId(null);
    setReviewFeedback("");
  };

  const handleSubmitResubmission = async (review) => {
    setReviewFeedback("");

    if (!reviewDraft.body.trim()) {
      setReviewFeedback("Please enter your updated review before resubmitting.");
      return;
    }

    try {
      const payload = {
        id: review.bookId,
        reviewId: review.id,
        userName: currentUser?.name || currentUser?.email?.split("@")[0] || "User",
        userEmail: currentUser?.email || "",
        rating: Number(reviewDraft.rating || 5),
        title: reviewDraft.title.trim(),
        body: reviewDraft.body.trim(),
      };

      const mutationFn = review.status === "published" ? editReview : resubmitReview;
      const result = await mutationFn(payload).unwrap();
      setEditingReviewId(null);
      setReviewFeedback(result?.message || "Review updated and sent back to admin moderation.");
    } catch (error) {
      setReviewFeedback(
        error?.data?.message || "Failed to update your review. Please try again."
      );
    }
  };

  const handleDeleteReview = async (review) => {
    const result = await Swal.fire({
      title: "Delete this review?",
      text: "This action cannot be undone. Any reputation points earned from this review will be revoked.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      confirmButtonText: "Delete",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;
    try {
      await deleteMyReview({ bookId: review.bookId, reviewId: review.id }).unwrap();
      setReviewFeedback("Review deleted successfully.");
    } catch (error) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: error?.data?.message || "Failed to delete review.",
      });
    }
  };

  if (!currentUser) {
    return (
      <section className="py-10">
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">My Books</h1>
          <p className="mt-2 text-gray-600">
            Please{" "}
            <Link to="/login" className="font-medium text-blue-600">
              log in
            </Link>{" "}
            to manage your wishlist and purchased books.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-8 py-10">
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
          Library
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-900">My Books</h1>
        <p className="mt-2 text-gray-600">
          Keep track of the books you want to read and the titles you already
          purchased.
        </p>
        {feedback ? (
          <p className="mt-3 text-sm font-medium text-blue-600">{feedback}</p>
        ) : null}
        {reviewFeedback ? (
          <p className="mt-2 text-sm font-medium text-blue-600">{reviewFeedback}</p>
        ) : null}
      </div>

      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Want to Read</h2>
            <p className="text-sm text-gray-500">
              Your saved wishlist books.
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-600">
            {wishlistItems.length}
          </span>
        </div>

        {isWishlistLoading ? (
          <p className="text-gray-500">Loading wishlist...</p>
        ) : isWishlistError ? (
          <p className="text-red-500">Unable to load wishlist.</p>
        ) : wishlistItems.length ? (
          <div className="space-y-4">
            {wishlistItems.map((book) => (
              <div
                key={book.id || book._id}
                className="flex flex-col gap-4 rounded-xl border border-gray-100 p-4 sm:flex-row sm:items-center"
              >
                <Link to={getBookPath(book)} className="shrink-0">
                  <img
                    src={getImgThumb(book.coverImage)}
                    alt={book.title}
                    className="h-32 w-24 rounded-lg border object-cover"
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = getImgPlaceholder();
                    }}
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={getBookPath(book)}
                    className="text-xl font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {book.title}
                  </Link>
                  <p className="mt-2 text-sm text-gray-600 line-clamp-2">
                    {book.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                    <span className="font-semibold text-blue-600">
                      ${Number(book.newPrice || 0).toFixed(2)}
                    </span>
                    <span>Saved on {formatDate(book.savedAt)}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                      {book.category}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(book.id || book._id)}
                  disabled={isRemoving}
                  className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-500 transition hover:bg-red-50 disabled:opacity-70"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">
            Your wishlist is empty. Save books with the heart icon or the Want to
            Read button.
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">My Reviews</h2>
            <p className="text-sm text-gray-500">Reviews you have written.</p>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-600">
            {myReviews.length}
          </span>
        </div>

        {isReviewsLoading ? (
          <p className="text-gray-500">Loading reviews...</p>
        ) : isReviewsError ? (
          <p className="text-red-500">Unable to load your reviews.</p>
        ) : myReviews.length ? (
          <div className="space-y-4">
            {myReviews.map((review) => (
              <div
                key={review.id}
                className="flex flex-col gap-4 rounded-xl border border-gray-100 p-4 sm:flex-row"
              >
                <Link to={getBookPath({ id: review.bookId, title: review.bookTitle })} className="shrink-0">
                  <img
                    src={getImgThumb(review.bookCoverImage)}
                    alt={review.bookTitle}
                    className="h-32 w-24 rounded-lg border object-cover"
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = getImgPlaceholder();
                    }}
                  />
                </Link>
                <div className="min-w-0 flex-1 space-y-2">
                  <Link
                    to={getBookPath({ id: review.bookId, title: review.bookTitle })}
                    className="text-lg font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {review.bookTitle}
                  </Link>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-amber-500">
                      {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
                    </span>
                    <span className="text-slate-500">
                      {formatDate(review.createdAt)}
                    </span>
                    {(() => {
                      const isWarning = review.status === "rejected"
                        && typeof review.moderationNote === "string"
                        && review.moderationNote.startsWith("[Warning]");
                      const badgeClass = review.status === "published"
                        ? "bg-green-50 text-green-700"
                        : isWarning
                        ? "bg-orange-50 text-orange-700"
                        : review.status === "rejected"
                        ? "bg-red-50 text-red-700"
                        : "bg-yellow-50 text-yellow-700";
                      const badgeLabel = review.status === "published"
                        ? "Published"
                        : isWarning
                        ? "Warned by Admin"
                        : review.status === "rejected"
                        ? "Rejected by Admin"
                        : "Pending Approval";
                      return (
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                      );
                    })()}
                  </div>
                  {review.title && (
                    <p className="font-medium text-slate-800">{review.title}</p>
                  )}
                  <p className="text-sm leading-6 text-slate-600 line-clamp-2">{review.body}</p>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
                    {review.helpfulCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <HiHandThumbUp className="h-3.5 w-3.5" />
                        {review.helpfulCount} found helpful
                      </span>
                    )}
                    {review.adminReply && (
                      <span className="text-blue-600">Admin replied</span>
                    )}
                  </div>
                  {review.status === "rejected" && review.moderationNote && (() => {
                    const isWarning = review.moderationNote.startsWith("[Warning]");
                    const displayNote = isWarning
                      ? review.moderationNote.replace(/^\[Warning\]\s*/, "")
                      : review.moderationNote;
                    return (
                      <div className={`rounded-lg border px-3 py-2 text-sm ${
                        isWarning
                          ? "border-orange-200 bg-orange-50 text-orange-700"
                          : "border-red-200 bg-red-50 text-red-700"
                      }`}>
                        <p className="font-medium">
                          {isWarning ? "Admin warning" : "Moderation note"}
                        </p>
                        <p>{displayNote}</p>
                        {isWarning && (
                          <p className="mt-1 text-xs opacity-80">
                            You can revise this review and resubmit it for moderation.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                  {(review.status === "rejected" || review.status === "published") && editingReviewId === review.id ? (
                    <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {review.status === "published" ? "Edit Review" : "Revise and Resubmit"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {review.status === "published"
                            ? "Your edited review will be sent back to admin moderation before being published again."
                            : "Update your review based on the moderation note, then send it back to the admin queue."}
                        </p>
                      </div>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          Rating
                        </span>
                        <select
                          value={reviewDraft.rating}
                          onChange={(event) =>
                            setReviewDraft((prev) => ({
                              ...prev,
                              rating: Number(event.target.value),
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2"
                        >
                          {[5, 4, 3, 2, 1].map((value) => (
                            <option key={value} value={value}>
                              {value} star{value > 1 ? "s" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          Title
                        </span>
                        <input
                          type="text"
                          value={reviewDraft.title}
                          onChange={(event) =>
                            setReviewDraft((prev) => ({
                              ...prev,
                              title: event.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 px-3 py-2"
                          placeholder="Short review title"
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block font-medium text-slate-700">
                          Review
                        </span>
                        <textarea
                          value={reviewDraft.body}
                          onChange={(event) =>
                            setReviewDraft((prev) => ({
                              ...prev,
                              body: event.target.value,
                            }))
                          }
                          rows={5}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2"
                          placeholder={review.status === "published"
                            ? "Edit your review. It will go through moderation again."
                            : "Revise your review and submit it again for moderation."}
                        />
                      </label>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => handleSubmitResubmission(review)}
                          disabled={isResubmittingReview || isEditingReview}
                          className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-70"
                        >
                          {(isResubmittingReview || isEditingReview) ? "Sending..." : "Send Back to Admin"}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelResubmit}
                          className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {(review.status === "rejected" || review.status === "published") && editingReviewId !== review.id ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenResubmit(review)}
                        className="rounded-full border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
                      >
                        {review.status === "published" ? "Edit Review" : "Revise and Resubmit"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(review)}
                        disabled={isDeletingReview}
                        className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-500 transition hover:bg-red-50 disabled:opacity-70"
                      >
                        Delete
                      </button>
                      {review.status === "published" && (
                        <p className="text-xs text-slate-500">
                          Edited reviews go through admin moderation again.
                        </p>
                      )}
                      {review.status === "rejected" && (
                        <p className="text-xs text-slate-500">
                          This will replace the rejected version and send it back to
                          admin moderation.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {review.status === "pending" && (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleDeleteReview(review)}
                        disabled={isDeletingReview}
                        className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-500 transition hover:bg-red-50 disabled:opacity-70"
                      >
                        Delete
                      </button>
                      <p className="text-xs text-slate-500">
                        Your review is waiting for admin approval.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">
            You haven&apos;t written any reviews yet. Share your thoughts on books you&apos;ve read!
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">
              Purchased Books
            </h2>
            <p className="text-sm text-gray-500">
              Titles from your completed orders.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">
            {purchasedBooks.length}
          </span>
        </div>

        {isOrdersLoading ? (
          <p className="text-gray-500">Loading orders...</p>
        ) : isOrdersError ? (
          <p className="text-red-500">Unable to load purchased books.</p>
        ) : purchasedBooks.length ? (
          <div className="space-y-4">
            {purchasedBooks.map((book) => (
              <div
                key={book.id}
                className="flex flex-col gap-4 rounded-xl border border-gray-100 p-4 sm:flex-row sm:items-center"
              >
                <Link to={getBookPath(book)} className="shrink-0">
                  <img
                    src={getImgThumb(book.coverImage)}
                    alt={book.title}
                    className="h-32 w-24 rounded-lg border object-cover"
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = getImgPlaceholder();
                    }}
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={getBookPath(book)}
                    className="text-xl font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {book.title}
                  </Link>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                    <span className="font-semibold text-blue-600">
                      ${Number(book.price || 0).toFixed(2)}
                    </span>
                    <span>Qty: {book.quantity}</span>
                    <span>Last ordered: {formatDate(book.lastOrderedAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">
            You have not purchased any books yet.
          </p>
        )}
      </div>
    </section>
  );
};

export default MyBooks;
