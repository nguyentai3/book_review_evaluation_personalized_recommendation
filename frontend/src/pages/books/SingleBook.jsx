import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { skipToken } from "@reduxjs/toolkit/query";
import { useNavigate, useParams } from "react-router-dom";
import { FiChevronLeft, FiChevronRight, FiSearch, FiX, FiBook } from "react-icons/fi";
import { HiOutlineHandThumbUp, HiHandThumbUp, HiOutlineHandThumbDown, HiHandThumbDown } from "react-icons/hi2";
import { addToCart } from "../../redux/features/cart/cartSlice";
import { getImgPlaceholder, getImgUrl } from "../../utils/getImgUrl";
import { parseBookIdFromRoute } from "../../utils/bookRoutes";
import BookCard from "./BookCard";
import { useAuth } from "../../context/useAuth";
import {
  useGetBookByIdQuery,
  useGetBookRecommendationsQuery,
  useGetBookReviewsQuery,
  useGetMyReviewsQuery,
  useAddBookReviewMutation,
  useVoteReviewMutation,
  useReportReviewMutation,
} from "../../redux/features/books/booksApi";
import { useAddToWishlistMutation } from "../../redux/features/wishlist/wishlistApi";

const buildDescriptionTeaser = (value, maxLength = 260) => {
  const text = String(value || "").trim();
  if (!text || text.length <= maxLength) return text;

  const slice = text.slice(0, maxLength);
  const sentenceBreak = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? ")
  );

  if (sentenceBreak >= Math.floor(maxLength * 0.55)) {
    return `${slice.slice(0, sentenceBreak + 1).trim()}...`;
  }

  const wordBreak = slice.lastIndexOf(" ");
  return `${slice.slice(0, wordBreak > 0 ? wordBreak : maxLength).trim()}...`;
};

const PREVIEW_PAGE_TARGET_CHARS = 2400;

const normalizePreviewBlock = (block) =>
  block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();

const isLikelyMetadataBlock = (block) => {
  const text = String(block || "").trim();
  if (!text) return true;

  const compact = text.replace(/\n/g, " ").trim();
  return (
    /^\[illustration\]$/i.test(compact) ||
    /^note:/i.test(compact) ||
    /html version/i.test(compact) ||
    /includes the original illustrations/i.test(compact) ||
    /distributed proofreading/i.test(compact) ||
    /project gutenberg/i.test(compact) ||
    /^list of illustrations$/i.test(compact) ||
    /^illustrated by\b/i.test(compact) ||
    /produced by/i.test(compact) ||
    /transcribed by/i.test(compact) ||
    /^[\d\s.,-]{4,}$/.test(compact) ||
    (/^[A-Z\s.,'’:-]{3,}$/.test(compact) && compact.length < 90 && !/\bchapter\b/i.test(compact))
  );
};

const isTocEntryLine = (line) => {
  const value = String(line || "").trim();
  if (!value) return false;

  return (
    /^chapter$/i.test(value) ||
    /^(foreword|prefatory notice|introduction|prologue|epilogue)$/i.test(value) ||
    /^(chapter\s+[ivxlcdm\d]+)/i.test(value) ||
    /^[ivxlcdm\d]+\.\s+/i.test(value) ||
    /^[ivxlcdm\d]+\s{2,}/i.test(value) ||
    /^[A-Z][A-Z\s'’:-]{3,}$/.test(value)
  );
};

const isReadingHeading = (text) => {
  const value = String(text || "").trim();
  if (!value) return false;
  if (value.startsWith("[H]")) return true;

  const compact = value.replace(/\n/g, " ").trim();
  return (
    /^(chapter|book|part)\s+[ivxlcdm\d]+/i.test(compact) ||
    /^(foreword|prefatory notice|introduction|prologue|epilogue)$/i.test(compact) ||
    /^[A-Z][A-Z\s'’:-]{3,}$/.test(compact)
  );
};

const isPrimaryNarrativeHeading = (text) => {
  const value = String(text || "").trim();
  if (!value) return false;
  const compact = value.replace(/^\[H\]/, "").replace(/\n/g, " ").trim();

  return (
    /^(chapter|part|book|volume|vol\.)\s+[ivxlcdm\d]+/i.test(compact) ||
    /^(chapter|part|book|volume|vol\.)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(compact) ||
    /^[ivxlcdm]{1,8}$/i.test(compact) ||
    /^\d{1,3}\.$/.test(compact) ||
    /^\d{1,3}\.\s+/.test(compact)
  );
};

const isProseBlock = (text) => {
  const value = String(text || "").replace(/\n/g, " ").trim();
  return /[a-z]{4,}/.test(value) && value.length >= 120;
};

const chunkPreviewPages = (items) => {
  const pages = [];
  let currentPage = [];
  let currentLength = 0;

  const pushPage = () => {
    if (!currentPage.length) return;
    pages.push(currentPage);
    currentPage = [];
    currentLength = 0;
  };

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const nextItem = items[index + 1];
    const itemLength = item.text.length;
    const isHeading = item.kind === "heading";

    if (
      isHeading &&
      currentPage.length > 0 &&
      currentLength >= PREVIEW_PAGE_TARGET_CHARS * 0.65
    ) {
      pushPage();
    }

    currentPage.push(item);
    currentLength += itemLength;

    if (
      !isHeading &&
      currentLength >= PREVIEW_PAGE_TARGET_CHARS &&
      nextItem &&
      nextItem.kind !== "paragraph"
    ) {
      pushPage();
    } else if (!isHeading && currentLength >= PREVIEW_PAGE_TARGET_CHARS * 1.15) {
      pushPage();
    }
  }

  pushPage();
  return pages;
};

const buildPreviewDocument = (value) => {
  const raw = String(value || "").trim();
  if (!raw) {
    return { tocLines: [], pages: [] };
  }

  const normalized = raw
    .replace(/^\[Gutenberg\]\s*/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const blocks = normalized
    .split(/\n{2,}/)
    .map(normalizePreviewBlock)
    .filter((block) => block.length > 0);

  let tocLines = [];
  let readingStartIndex = 0;

  const contentsIndex = blocks.findIndex((block) => /^contents$/i.test(block.replace(/\n/g, " ").trim()));
  if (contentsIndex >= 0) {
    const extractedTocLines = [];
    let cursor = contentsIndex + 1;

    while (cursor < blocks.length) {
      const candidate = blocks[cursor];
      const lines = candidate
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const tocEntries = lines.filter(isTocEntryLine);

      if (tocEntries.length > 0) {
        extractedTocLines.push(...tocEntries.filter((line) => !/^chapter$/i.test(line)));
        cursor += 1;
        continue;
      }

      if (isLikelyMetadataBlock(candidate)) {
        cursor += 1;
        continue;
      }

      break;
    }

    tocLines = extractedTocLines;
    readingStartIndex = cursor;
  }

  const readingBlocks = blocks.slice(readingStartIndex);
  const primaryNarrativeIndex = readingBlocks.findIndex((block) => isPrimaryNarrativeHeading(block));
  const firstReadableIndex =
    primaryNarrativeIndex >= 0
      ? primaryNarrativeIndex
      : readingBlocks.findIndex((block) => isReadingHeading(block) || isProseBlock(block));
  const trimmedBlocks =
    firstReadableIndex >= 0 ? readingBlocks.slice(firstReadableIndex) : readingBlocks.filter((block) => !isLikelyMetadataBlock(block));

  const items = trimmedBlocks.reduce((accumulator, block) => {
    const normalizedBlock = block.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
    if (!normalizedBlock) return accumulator;

    if (isReadingHeading(block)) {
      accumulator.push({ kind: "heading", text: normalizedBlock.replace(/^\[H\]/, "").trim() });
      return accumulator;
    }

    accumulator.push({ kind: "paragraph", text: normalizedBlock });
    return accumulator;
  }, []);

  return {
    tocLines,
    pages: chunkPreviewPages(items),
  };
};

const resolveDefaultPreviewMode = (book) => {
  if (String(book?.previewContent || "").trim()) return "text";
  if (String(book?.googleBooksId || "").trim()) return "google";
  return "text";
};

const SingleBook = () => {
  const { bookRef } = useParams();
  const id = parseBookIdFromRoute(bookRef);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const {
    data: book,
    isLoading,
    isError,
  } = useGetBookByIdQuery(id ?? skipToken);
  const {
    data: recommended = [],
    isLoading: isRecLoading,
    isError: isRecError,
  } = useGetBookRecommendationsQuery(
    id ? { id, limit: 12 } : skipToken
  );
  const {
    data: reviews = [],
    isLoading: isReviewsLoading,
    isError: isReviewsError,
  } = useGetBookReviewsQuery(id ?? skipToken);
  const { data: myReviews = [] } = useGetMyReviewsQuery(currentUser ? undefined : skipToken);
  const [addBookReview, { isLoading: isReviewSubmitting }] = useAddBookReviewMutation();
  const [voteReview] = useVoteReviewMutation();
  const [reportReview] = useReportReviewMutation();
  const [voteFeedback, setVoteFeedback] = useState(null);
  const [reportingReviewId, setReportingReviewId] = useState(null);
  const [reportFeedback, setReportFeedback] = useState(null);
  const [reviewNotice, setReviewNotice] = useState("");
  const [addToWishlist, { isLoading: isSavingWishlist }] = useAddToWishlistMutation();

  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewMode, setPreviewMode] = useState("text"); 
  const [showPreviewContents, setShowPreviewContents] = useState(false);
  const [currentPreviewPage, setCurrentPreviewPage] = useState(0);

  const safeRecommendations = Array.isArray(recommended) ? recommended : [];
  const safeReviews = Array.isArray(reviews) ? reviews : [];
  const error = !isLoading && !book ? "Book not found." : "";
  const [formData, setFormData] = useState({
    name: currentUser?.name || "",
    title: "",
    body: "",
    rating: 5,
  });
  const [formMessage, setFormMessage] = useState({ bookId: null, text: "" });
  const [actionMessage, setActionMessage] = useState("");
  const [submittedReview, setSubmittedReview] = useState(null);
  const [reviewQuery, setReviewQuery] = useState("");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [reviewSort, setReviewSort] = useState("newest");
  const recommendationsRef = useRef(null);
  const [canScrollRecommendationsLeft, setCanScrollRecommendationsLeft] = useState(false);
  const [canScrollRecommendationsRight, setCanScrollRecommendationsRight] = useState(false);

  const handleVote = async (reviewId, vote, currentUserVote) => {
    try {
      await voteReview({ bookId: id, reviewId, vote }).unwrap();
      const isUnvote = currentUserVote === vote;
      setVoteFeedback({
        reviewId,
        text: isUnvote ? "Vote removed" : vote === 1 ? "Marked as helpful" : "Marked as not helpful",
      });
      setTimeout(() => setVoteFeedback((prev) => prev?.reviewId === reviewId ? null : prev), 2000);
    } catch {
      setVoteFeedback({ reviewId, text: "Failed to vote" });
      setTimeout(() => setVoteFeedback((prev) => prev?.reviewId === reviewId ? null : prev), 2000);
    }
  };

  const handleReport = async (reviewId, reason) => {
    try {
      const result = await reportReview({ bookId: id, reviewId, reason }).unwrap();
      setReportFeedback({ reviewId, text: result?.autoHidden ? "Reported and auto-hidden" : "Report submitted" });
      setReviewNotice(result?.message || "Report submitted. Admin will review this content shortly.");
      setReportingReviewId(null);
      setTimeout(() => setReportFeedback((prev) => prev?.reviewId === reviewId ? null : prev), 3000);
      setTimeout(() => setReviewNotice(""), 4000);
    } catch {
      setReportFeedback({ reviewId, text: "Failed to report" });
      setReviewNotice("Failed to report this review. Please try again.");
      setTimeout(() => setReportFeedback((prev) => prev?.reviewId === reviewId ? null : prev), 3000);
      setTimeout(() => setReviewNotice(""), 4000);
    }
  };

  useEffect(() => {
    const viewedBookId = book?._id ?? book?.id;
    if (!viewedBookId || typeof window === "undefined") return;
    const recommendationStorageKey = `recommender:lastViewedBookId:${currentUser?.id || "guest"}`;
    window.localStorage.setItem(
      recommendationStorageKey,
      String(viewedBookId)
    );
    window.localStorage.removeItem("recommender:lastViewedBookId");
  }, [book, currentUser?.id]);

  useEffect(() => {
    if (!book) return;
    setPreviewMode(resolveDefaultPreviewMode(book));
  }, [book?._id, book?.previewContent, book?.googleBooksId]);

  useEffect(() => {
    if (!showPreviewModal) {
      setShowPreviewContents(false);
      setCurrentPreviewPage(0);
    }
  }, [showPreviewModal]);

  useEffect(() => {
    if (previewMode === "text") {
      setCurrentPreviewPage(0);
    }
  }, [previewMode, book?._id]);

  useEffect(() => {
    const container = recommendationsRef.current;
    if (!container) return undefined;

    const updateScrollState = () => {
      const maxScrollLeft = container.scrollWidth - container.clientWidth;
      setCanScrollRecommendationsLeft(container.scrollLeft > 8);
      setCanScrollRecommendationsRight(maxScrollLeft - container.scrollLeft > 8);
    };

    updateScrollState();
    container.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      container.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [safeRecommendations.length]);

  useEffect(() => {
    const container = recommendationsRef.current;
    if (!container) return;

    container.scrollTo({
      left: 0,
      top: 0,
      behavior: "auto",
    });
  }, [id]);

  const handleAddToCart = () => {
    if (book) dispatch(addToCart(book));
  };

  const scrollRecommendations = (direction) => {
    const container = recommendationsRef.current;
    if (!container) return;

    const scrollAmount = Math.max(container.clientWidth * 0.82, 280);
    container.scrollBy({
      left: direction * scrollAmount,
      behavior: "smooth",
    });
  };

  const handleAddToWishlist = async () => {
    setActionMessage("");

    if (!currentUser) {
      navigate("/login");
      return;
    }

    try {
      await addToWishlist(id).unwrap();
      setActionMessage("Saved to Want to Read.");
    } catch (error) {
      console.error("Failed to save wishlist item", error);
      setActionMessage(
        error?.data?.message || "Failed to save this book. Please try again."
      );
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setFormMessage({ bookId: String(id), text: "" });
    if (!currentUser) {
      setFormMessage({ bookId: String(id), text: "Please login to submit a review." });
      return;
    }
    if (!formData.body.trim()) {
      setFormMessage({ bookId: String(id), text: "Please enter your review." });
      return;
    }

    const userName =
      formData.name ||
      currentUser.name ||
      currentUser.email?.split("@")[0] ||
      "User";

    try {
      const result = await addBookReview({
        id,
        userName,
        userEmail: currentUser.email,
        rating: Number(formData.rating),
        title: formData.title.trim(),
        body: formData.body.trim(),
      }).unwrap();
      setSubmittedReview(result?.review || null);
      setFormData({ name: userName, title: "", body: "", rating: 5 });
      setFormMessage({ bookId: String(id), text: result?.message || "Review submitted! It will appear once an admin approves it." });
    } catch (err) {
      console.error("Failed to submit review", err);
      const code = err?.data?.code;
      let msg = err?.data?.message || "Failed to submit review. Please try again.";
      if (code === "REVIEW_BANNED") {
        msg = err.data.message;
      } else if (code === "REVIEW_RATE_LIMIT") {
        msg = err.data.message;
      }
      setFormMessage({ bookId: String(id), text: msg });
    }
  };

  if (isLoading) return <div className="py-10">Loading...</div>;
  if (isError) return <div className="py-10 text-red-600">Unable to load book data.</div>;
  if (error) return <div className="py-10 text-red-600">{error}</div>;
  if (!book) return null;

  const descriptionTeaser = buildDescriptionTeaser(book.description);
  const previewDocument = buildPreviewDocument(book.previewContent);
  const previewPages = previewDocument.pages;
  const previewContents = previewDocument.tocLines;
  const currentPreviewPageItems = previewPages[currentPreviewPage] || [];
  const hasLocalPreview = previewPages.length > 0;
  const hasGooglePreview = Boolean(book.googleBooksId);
  const hasBothPreviewSources = hasLocalPreview && hasGooglePreview;
  const activeFormMessage = formMessage.bookId === String(id) ? formMessage.text : "";
  const activeSubmittedReview =
    submittedReview && String(submittedReview.bookId) === String(id)
      ? submittedReview
      : null;
  const pendingReviewMap = new Map();
  myReviews
    .filter((review) => String(review.bookId) === String(id) && review.status === "pending")
    .forEach((review) => pendingReviewMap.set(String(review.id), review));
  if (activeSubmittedReview && activeSubmittedReview.status === "pending") {
    pendingReviewMap.set(String(activeSubmittedReview.id), activeSubmittedReview);
  }
  const ownerPendingReviews = [...pendingReviewMap.values()].sort((a, b) => {
    const aTime = new Date(a.createdAt || 0).getTime();
    const bTime = new Date(b.createdAt || 0).getTime();
    return bTime - aTime;
  });
  const reviewMap = new Map();
  [activeSubmittedReview, ...safeReviews].forEach((review) => {
    if (!review || review.status !== "published") return;
    if (String(review.bookId) !== String(id)) return;
    reviewMap.set(String(review.id), review);
  });
  const visibleReviews = [...reviewMap.values()];
  const averageRatingValue =
    visibleReviews.length > 0
      ? visibleReviews.reduce((acc, review) => acc + Number(review.rating || 0), 0) /
        visibleReviews.length
      : 0;
  const rating = averageRatingValue.toFixed(1);
  const reviewDistribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = visibleReviews.filter((review) => Number(review.rating) === stars).length;
    return {
      stars,
      count,
      percent: visibleReviews.length ? Math.round((count / visibleReviews.length) * 100) : 0,
    };
  });
  const normalizedReviewQuery = reviewQuery.trim().toLowerCase();
  const filteredReviews = [...visibleReviews]
    .filter((review) =>
      reviewFilter === "all" ? true : Number(review.rating) === Number(reviewFilter)
    )
    .filter((review) => {
      if (!normalizedReviewQuery) return true;
      return [review.userName, review.title, review.body].some((value) =>
        String(value || "").toLowerCase().includes(normalizedReviewQuery)
      );
    })
    .sort((left, right) => {
      const leftTime = left.createdAt ? new Date(left.createdAt).getTime() : 0;
      const rightTime = right.createdAt ? new Date(right.createdAt).getTime() : 0;

      switch (reviewSort) {
        case "oldest":
          return leftTime - rightTime;
        case "highest":
          return Number(right.rating || 0) - Number(left.rating || 0) || rightTime - leftTime;
        case "lowest":
          return Number(left.rating || 0) - Number(right.rating || 0) || rightTime - leftTime;
        case "helpful":
          return Number(right.helpfulCount || 0) - Number(left.helpfulCount || 0) || rightTime - leftTime;
        case "newest":
        default:
          return rightTime - leftTime;
      }
    });
  const mostHelpfulReview =
    reviewFilter === "all" && !normalizedReviewQuery
      ? [...visibleReviews]
          .filter((review) => Number(review.helpfulCount || 0) > 0)
          .sort((left, right) => {
            const helpfulDelta = Number(right.helpfulCount || 0) - Number(left.helpfulCount || 0);
            if (helpfulDelta) return helpfulDelta;
            const leftTime = left.createdAt ? new Date(left.createdAt).getTime() : 0;
            const rightTime = right.createdAt ? new Date(right.createdAt).getTime() : 0;
            return rightTime - leftTime;
          })[0] || null
      : null;
  const reviewsToRender = filteredReviews;
  const reviewSortLabel =
    REVIEW_SORT_OPTIONS.find((option) => option.value === reviewSort)?.label || "Newest first";
  return (
    <section className="py-10 space-y-10">
      <div className="grid lg:grid-cols-2 gap-10">
        <div className="flex justify-center">
          <img
            src={getImgUrl(book.coverImage)}
            alt={book.title}
            className="w-72 rounded-md border"
            decoding="async"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = getImgPlaceholder();
            }}
          />
        </div>

        <div className="space-y-3">
          <p className="text-sm uppercase text-gray-500">{book.category}</p>
          <h1 className="text-3xl font-semibold">{book.title}</h1>
          {book.author && (
            <p className="text-base text-gray-500 italic">by {book.author}</p>
          )}
          <div className="flex items-center gap-2 text-yellow-500">
            <StarRow value={averageRatingValue} />
            <span className="text-sm text-gray-600">{rating}/5</span>
          </div>
          <p className="max-w-2xl text-lg text-gray-700 leading-relaxed line-clamp-5">
            {descriptionTeaser}
          </p>

          <div className="flex items-center gap-4 text-lg font-semibold">
            <span className="text-blue-600">
              ${Number(book.newPrice || 0).toFixed(2)}
            </span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              onClick={handleAddToCart}
              disabled={book.stock <= 0}
              className={`px-6 py-3 text-white rounded-md transition ${book.stock > 0 ? "bg-blue-600 hover:bg-blue-700" : "bg-gray-400 cursor-not-allowed"}`}
            >
              Add to cart
            </button>
            <button
              type="button"
              onClick={handleAddToWishlist}
              disabled={isSavingWishlist}
              className="rounded-md border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSavingWishlist ? "Saving..." : "Want to Read"}
            </button>
            {(hasLocalPreview || hasGooglePreview) && (
              <button
                type="button"
                onClick={() => {
                  setPreviewMode(hasLocalPreview ? "text" : "google");
                  setCurrentPreviewPage(0);
                  setShowPreviewContents(false);
                  setShowPreviewModal(true);
                }}
                className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-6 py-3 font-semibold text-amber-700 transition hover:bg-amber-100 hover:border-amber-400"
              >
                <FiBook className="text-base" />
                Look Inside
              </button>
            )}
          </div>
          {actionMessage ? (
            <p className="text-sm font-medium text-blue-600">{actionMessage}</p>
          ) : null}
        </div>
      </div>

      <div className="bg-gray-50 p-6 rounded-md space-y-3">
        <h2 className="text-xl font-semibold">Product description</h2>
        <p className="text-gray-700 leading-relaxed">
          {book.description}
        </p>
      </div>

      {}
      {showPreviewModal && (hasGooglePreview || hasLocalPreview) && (() => {
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={(e) => { if (e.target === e.currentTarget) setShowPreviewModal(false); }}
          >
            <div className={`relative bg-white rounded-xl shadow-2xl flex flex-col w-full ${
              previewMode === 'google' ? 'max-w-4xl h-[90vh]' : 'max-w-3xl max-h-[90vh]'
            }`}>

              {}
              <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
                <div className="flex items-center gap-3">
                  <img
                    src={getImgUrl(book.coverImage)} alt={book.title}
                    className="w-9 h-12 object-cover rounded shadow"
                    onError={(e) => { e.currentTarget.src = getImgPlaceholder(); }}
                  />
                  <div>
                    <p className="font-semibold text-gray-900 text-sm leading-tight">{book.title}</p>
                    {book.author && <p className="text-xs text-gray-500">{book.author}</p>}
                    <p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-slate-400">
                      {hasLocalPreview ? "Primary source: local sample reading" : "Primary source: external fallback preview"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {}
                  {hasBothPreviewSources && (
                    <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold">
                      <button
                        onClick={() => setPreviewMode("text")}
                        className={`px-3 py-1.5 transition ${
                          previewMode === "text"
                            ? "bg-amber-500 text-white"
                            : "bg-white text-gray-500 hover:bg-gray-50"
                        }`}
                      >
                        📖 Local Sample
                      </button>
                      <button
                        onClick={() => setPreviewMode("google")}
                        className={`px-3 py-1.5 transition border-l border-gray-200 ${
                          previewMode === "google"
                            ? "bg-blue-600 text-white"
                            : "bg-white text-gray-500 hover:bg-gray-50"
                        }`}
                      >
                        📚 Google Fallback
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => setShowPreviewModal(false)}
                    className="text-gray-400 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100 transition ml-1"
                  >
                    <FiX className="text-xl" />
                  </button>
                </div>
              </div>

              {}
              {previewMode === "google" && hasGooglePreview && (
                <div className="flex-1 flex flex-col overflow-hidden rounded-b-xl">
                  <div className="flex-1 overflow-hidden">
                    <iframe
                      title={`Preview: ${book.title}`}
                      src={`https://books.google.com/books?id=${book.googleBooksId}&printsec=frontcover&output=embed`}
                      className="w-full h-full border-0"
                      allow="fullscreen"
                    />
                  </div>
                  <div className="shrink-0 border-t px-6 py-2.5 flex items-center justify-between text-xs text-gray-400 bg-gray-50 rounded-b-xl">
                    <span>
                      {hasBothPreviewSources
                        ? "External fallback from Google Books. The local sample remains the primary preview source."
                        : "External fallback preview from Google Books because no local sample is stored for this title yet."}
                    </span>
                    <a
                      href={`https://books.google.com/books?id=${book.googleBooksId}`}
                      target="_blank" rel="noopener noreferrer"
                      className="text-blue-500 hover:underline font-medium"
                    >
                      Open in Google Books ↗
                    </a>
                  </div>
                </div>
              )}

              {}
              {previewMode === "text" && hasLocalPreview && (
                <>
                  <div className="border-b bg-white px-6 py-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3 text-sm">
                        {previewContents.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPreviewContents((current) => !current)}
                            className="rounded-full border border-slate-200 px-3 py-1.5 font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                          >
                            {showPreviewContents ? "Hide Contents" : "Show Contents"}
                          </button>
                        )}
                        <span className="text-slate-500">
                          Sample page {currentPreviewPage + 1} of {previewPages.length}
                        </span>
                      </div>
                      {previewPages.length > 1 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCurrentPreviewPage((page) => Math.max(page - 1, 0))}
                            disabled={currentPreviewPage === 0}
                            className="rounded-full border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Previous sample page"
                          >
                            <FiChevronLeft />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCurrentPreviewPage((page) => Math.min(page + 1, previewPages.length - 1))
                            }
                            disabled={currentPreviewPage >= previewPages.length - 1}
                            className="rounded-full border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Next sample page"
                          >
                            <FiChevronRight />
                          </button>
                        </div>
                      )}
                    </div>
                    {showPreviewContents && previewContents.length > 0 && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                          Contents
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {previewContents.map((entry, index) => (
                            <p key={`${entry}-${index}`} className="text-sm leading-6 text-slate-700">
                              {entry}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="overflow-y-auto flex-1 bg-[#faf8f5] px-6 py-8">
                    <div className="max-w-[620px] mx-auto">
                      {currentPreviewPageItems.map((item, i) => {
                        const isHeading = item.kind === "heading";
                        const prevWasHeading =
                          i > 0 && currentPreviewPageItems[i - 1]?.kind === "heading";
                        if (isHeading) {
                          return (
                            <h3 key={i} className="text-center font-bold text-[13px] tracking-[0.18em] uppercase text-gray-700 mt-10 mb-5 first:mt-0">
                              {item.text}
                            </h3>
                          );
                        }
                        return (
                          <p
                            key={i}
                            className={`font-serif text-[16px] leading-[1.75] text-gray-900 ${
                              prevWasHeading || i === 0 ? '' : 'indent-7'
                            }`}
                          >
                            {item.text}
                          </p>
                        );
                      })}
                      <div className="mt-10 text-center text-gray-400">
                        <span className="text-lg tracking-[0.5em]">· · ·</span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 border-t px-6 py-3 flex justify-between items-center text-xs text-gray-400 bg-white">
                    <span>
                      {hasBothPreviewSources
                        ? <>Primary sample from <em>{book.title}</em> — stored in the local system database</>
                        : <>Sample from <em>{book.title}</em> — stored in the local system database</>}
                    </span>
                    <div className="flex items-center gap-4">
                      {previewPages.length > 1 && (
                        <span className="text-slate-500">
                          Page {currentPreviewPage + 1}/{previewPages.length}
                        </span>
                      )}
                      <button onClick={() => setShowPreviewModal(false)} className="text-blue-500 hover:underline">Close</button>
                    </div>
                  </div>
                </>
              )}

            </div>
          </div>
        );
      })()}

      <div className="space-y-8">
        <div className="space-y-6 border-t border-slate-200 pt-8">
          <div className="flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                  Community reviews
                </p>
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                  <div className="space-y-2">
                    <div className="flex items-end gap-4">
                      <span className="text-5xl font-semibold text-slate-900">{rating}</span>
                      <div className="space-y-1 pb-1">
                        <div className="text-amber-500">
                          <StarRow value={averageRatingValue} sizeClass="text-xl" />
                        </div>
                        <p className="text-sm text-slate-500">
                          Based on {visibleReviews.length} reader review
                          {visibleReviews.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <p className="max-w-2xl text-sm leading-6 text-slate-600">
                      Ratings stay simple here: live reader feedback, a clean score breakdown,
                      and quick filters so people can scan sentiment before buying.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-y border-slate-200 py-5">
                {reviewDistribution.map((row) => (
                  <ReviewDistributionRow
                    key={row.stars}
                    stars={row.stars}
                    count={row.count}
                    percent={row.percent}
                    isActive={reviewFilter === String(row.stars)}
                    onClick={() =>
                      setReviewFilter((current) =>
                        current === String(row.stars) ? "all" : String(row.stars)
                      )
                    }
                  />
                ))}
              </div>
            </div>

            {currentUser ? (
              <form
                onSubmit={handleSubmitReview}
                className="space-y-4 border border-slate-200 bg-slate-50/70 p-5"
              >
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                    Write a review
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900">
                    Share your reading experience
                  </h3>
                  <p className="text-sm text-slate-500">
                    Your review is submitted for moderation first. It becomes public after admin approval.
                    <span className="block mt-1 text-xs text-slate-400">Limit: {3} reviews per day.</span>
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Your rating</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 text-3xl text-amber-500">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFormData({ ...formData, rating: star })}
                          className="transition hover:scale-105"
                          aria-label={`Rate ${star} stars`}
                        >
                          {star <= Number(formData.rating) ? "★" : "☆"}
                        </button>
                      ))}
                    </div>
                    <span className="text-sm font-medium text-slate-600">
                      {formData.rating} out of 5
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700">Name</label>
                    <input
                      className="w-full border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-blue-500"
                      placeholder="Your name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700">Review title</label>
                    <input
                      className="w-full border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-blue-500"
                      placeholder="What stood out?"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700">Comment</label>
                  <textarea
                    className="w-full border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-blue-500"
                    rows={5}
                    placeholder="Share what you liked, what felt weak, or who this book suits best..."
                    value={formData.body}
                    onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                  />
                </div>

                {activeFormMessage ? (
                  <p className="text-sm font-medium text-blue-600">{activeFormMessage}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={isReviewSubmitting}
                  className="inline-flex items-center justify-center bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-70"
                >
                  {isReviewSubmitting ? "Submitting..." : "Submit review"}
                </button>
              </form>
            ) : (
              <div className="space-y-4 border border-slate-200 bg-slate-50/70 p-5">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                    Join the conversation
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900">
                    Sign in to leave a review
                  </h3>
                </div>
                <p className="text-sm leading-6 text-slate-600">
                  Readers can rate the book, leave a short title, and add detailed feedback once
                  they are logged in.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="inline-flex items-center justify-center border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600"
                >
                  Login to review
                </button>
              </div>
            )}
          </div>

          {reviewNotice ? (
            <div className="border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
              {reviewNotice}
            </div>
          ) : null}

          <div className="space-y-4 border-y border-slate-200 py-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <label className="flex w-full items-center gap-3 border border-slate-200 bg-white px-4 py-3 lg:max-w-xl">
                <FiSearch className="text-lg text-slate-400" />
                <input
                  type="search"
                  value={reviewQuery}
                  onChange={(e) => setReviewQuery(e.target.value)}
                  placeholder="Search review text"
                  className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="text-xs uppercase tracking-[0.18em] text-slate-400">
                  Sort by
                </label>
                <select
                  value={reviewSort}
                  onChange={(e) => setReviewSort(e.target.value)}
                  className="border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none transition focus:border-blue-500"
                >
                  {REVIEW_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setReviewFilter("all")}
                className={`px-3 py-2 text-sm font-medium transition ${
                  reviewFilter === "all"
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                All ratings
              </button>
              {reviewDistribution.map((row) => (
                <button
                  key={row.stars}
                  type="button"
                  onClick={() => setReviewFilter(String(row.stars))}
                  className={`px-3 py-2 text-sm font-medium transition ${
                    reviewFilter === String(row.stars)
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-600"
                  }`}
                >
                  {row.stars} star{row.stars > 1 ? "s" : ""} ({row.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              Showing {filteredReviews.length} of {visibleReviews.length} review
              {visibleReviews.length === 1 ? "" : "s"}
            </p>
            <p>{reviewSortLabel}</p>
          </div>

          <div className="space-y-4">
            {ownerPendingReviews.length > 0 ? (
              <div className="border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
                <p className="font-semibold">Your pending review{ownerPendingReviews.length > 1 ? "s are" : " is"} waiting for admin approval.</p>
                <div className="mt-3 space-y-3">
                  {ownerPendingReviews.map((review) => (
                    <div key={`pending-${review.id}`} className="border border-amber-200 bg-white px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-amber-500">
                          <StarRow value={review.rating} />
                        </div>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">
                          Pending Approval
                        </span>
                      </div>
                      {review.title ? (
                        <p className="mt-3 text-base font-semibold text-slate-900">{review.title}</p>
                      ) : null}
                      <p className="mt-2 leading-7 text-slate-700">{review.body}</p>
                      <p className="mt-2 text-xs text-amber-700">
                        Only you and admins can see this review until it is approved.
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {isReviewsLoading ? (
              <p className="text-slate-500">Loading reviews...</p>
            ) : isReviewsError ? (
              <p className="text-slate-500">Unable to load reviews.</p>
            ) : visibleReviews.length === 0 ? (
              <div className="border border-dashed border-slate-300 px-5 py-8 text-center text-slate-500">
                No reviews yet. Be the first reader to leave feedback.
              </div>
            ) : reviewsToRender.length === 0 ? (
              <div className="border border-dashed border-slate-300 px-5 py-8 text-center text-slate-500">
                No reviews match the current search or rating filter.
              </div>
            ) : (
              reviewsToRender.map((review) => {
                const dateLabel = review.createdAt
                  ? new Date(review.createdAt).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                  : "";
                const reviewerInitial = String(review.userName || "R").trim().charAt(0).toUpperCase();
                const isMostHelpfulReview =
                  mostHelpfulReview && String(review.id) === String(mostHelpfulReview.id);

                return (
                  <article
                    key={review.id}
                    className={`border bg-white p-5 ${
                      isMostHelpfulReview ? "border-blue-200" : "border-slate-200"
                    }`}
                  >
                    <div className="flex gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                        {reviewerInitial || "R"}
                      </div>

                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-900">{review.userName}</p>
                              {isMostHelpfulReview && (
                                <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                                  Most helpful
                                </span>
                              )}
                              {review.reviewerLevel && review.reviewerLevel !== "New Reviewer" && (
                                <span className="inline-flex items-center rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 border border-purple-200">
                                  {review.reviewerLevel}
                                </span>
                              )}
                              {review.isVerifiedPurchase && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 border border-green-200">
                                  <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                                  Verified Purchase
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-sm">
                              <div className="text-amber-500">
                                <StarRow value={review.rating} />
                              </div>
                              {dateLabel ? (
                                <span className="text-slate-500">{dateLabel}</span>
                              ) : null}
                            </div>
                          </div>
                          <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
                            {Number(review.rating)}/5 rating
                          </span>
                        </div>

                        {review.title ? (
                          <h3 className="text-lg font-semibold leading-snug text-slate-900">
                            {review.title}
                          </h3>
                        ) : null}

                        <p className="leading-7 text-slate-700">{review.body}</p>

                        {review.adminReply ? (
                          <div className="border-l-4 border-blue-500 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                            <p className="font-semibold">Admin reply</p>
                            <p className="mt-1 leading-6">{review.adminReply}</p>
                          </div>
                        ) : null}

                        <div className="flex items-center gap-3 pt-2 text-sm">
                          <button
                            type="button"
                            disabled={!currentUser}
                            title={currentUser ? "Mark as helpful" : "Sign in to vote"}
                            onClick={() => handleVote(review.id, 1, review.userVote)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${
                              review.userVote === 1
                                ? "border-blue-300 bg-blue-50 text-blue-700 font-medium"
                                : "border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50"
                            } disabled:opacity-40 disabled:cursor-not-allowed`}
                          >
                            {review.userVote === 1 ? (
                              <HiHandThumbUp className="h-4 w-4" />
                            ) : (
                              <HiOutlineHandThumbUp className="h-4 w-4" />
                            )}
                            <span>Helpful</span>
                            {review.helpfulCount > 0 && (
                              <span className="text-xs">({review.helpfulCount})</span>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={!currentUser}
                            title={currentUser ? "Mark as not helpful" : "Sign in to vote"}
                            onClick={() => handleVote(review.id, -1, review.userVote)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition ${
                              review.userVote === -1
                                ? "border-red-300 bg-red-50 text-red-600 font-medium"
                                : "border-slate-200 text-slate-400 hover:border-slate-300 hover:bg-slate-50"
                            } disabled:opacity-40 disabled:cursor-not-allowed`}
                          >
                            {review.userVote === -1 ? (
                              <HiHandThumbDown className="h-4 w-4" />
                            ) : (
                              <HiOutlineHandThumbDown className="h-4 w-4" />
                            )}
                          </button>
                          {voteFeedback?.reviewId === review.id && (
                            <span className="text-xs text-blue-600 animate-pulse">
                              {voteFeedback.text}
                            </span>
                          )}
                          <div className="ml-auto relative">
                            {reportFeedback?.reviewId === review.id ? (
                              <span className="text-xs text-green-600">{reportFeedback.text}</span>
                            ) : reportingReviewId === review.id ? (
                              <div className="flex items-center gap-1">
                                {["spam", "offensive", "fake", "irrelevant", "other"].map((reason) => (
                                  <button
                                    key={reason}
                                    type="button"
                                    onClick={() => handleReport(review.id, reason)}
                                    className="rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 capitalize"
                                  >
                                    {reason}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => setReportingReviewId(null)}
                                  className="text-xs text-slate-400 hover:text-slate-600 ml-1"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : currentUser ? (
                              <button
                                type="button"
                                onClick={() => setReportingReviewId(review.id)}
                                className="text-xs text-slate-400 hover:text-red-500"
                              >
                                Report
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="text-xl font-semibold">Recommended for you</h2>
              <p className="text-gray-600 text-sm">
                Hybrid suggestions using title, author, category, description, and activity signals.
              </p>
            </div>
            {safeRecommendations.length > 0 ? (
              <p className="text-xs uppercase tracking-[0.18em] text-slate-400">
                Browse more titles
              </p>
            ) : null}
          </div>
          {isRecLoading ? (
            <p className="text-gray-500">Loading recommendations...</p>
          ) : isRecError ? (
            <p className="text-gray-500">Unable to load recommendations.</p>
          ) : safeRecommendations.length > 0 ? (
            <div className="space-y-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => scrollRecommendations(-1)}
                  disabled={!canScrollRecommendationsLeft}
                  className="absolute -left-3 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 lg:inline-flex"
                  aria-label="Scroll recommendations left"
                >
                  <FiChevronLeft className="text-2xl" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRecommendations(1)}
                  disabled={!canScrollRecommendationsRight}
                  className="absolute -right-3 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 lg:inline-flex"
                  aria-label="Scroll recommendations right"
                >
                  <FiChevronRight className="text-2xl" />
                </button>

                <div className="mb-3 flex items-center justify-end gap-2 lg:hidden">
                  <button
                    type="button"
                    onClick={() => scrollRecommendations(-1)}
                    disabled={!canScrollRecommendationsLeft}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
                    aria-label="Scroll recommendations left"
                  >
                    <FiChevronLeft className="text-xl" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollRecommendations(1)}
                    disabled={!canScrollRecommendationsRight}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
                    aria-label="Scroll recommendations right"
                  >
                    <FiChevronRight className="text-xl" />
                  </button>
                </div>

                <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-white via-white/90 to-transparent lg:block" />
                <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-16 bg-gradient-to-l from-white via-white/90 to-transparent lg:block" />

                <div
                  ref={recommendationsRef}
                  className="grid max-h-[46rem] grid-rows-2 grid-flow-col auto-cols-[220px] gap-4 overflow-x-auto pb-2 pr-2 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:auto-cols-[230px] lg:auto-cols-[240px]"
                >
                  {safeRecommendations.map((item) => (
                    <div
                      key={item.id ?? item._id}
                      className="w-[220px] sm:w-[230px] lg:w-[240px]"
                    >
                      <BookCard book={item} layout="recommendation" clickable />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-gray-500">No related books found yet.</p>
          )}
        </div>
      </div>
    </section>
  );
};

const REVIEW_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "highest", label: "Highest rating" },
  { value: "lowest", label: "Lowest rating" },
  { value: "helpful", label: "Most helpful" },
];

const ReviewDistributionRow = ({ stars, count, percent, isActive, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`grid w-full items-center gap-3 text-left transition sm:grid-cols-[5rem_minmax(0,1fr)_5.5rem] ${
      isActive ? "text-blue-700" : "text-slate-700 hover:text-slate-900"
    }`}
  >
    <span className="text-sm font-medium">
      {stars} star{stars > 1 ? "s" : ""}
    </span>
    <div className="h-2.5 overflow-hidden bg-slate-100">
      <div
        className={`h-full transition-all ${isActive ? "bg-blue-600" : "bg-amber-500"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
    <span className="text-sm text-slate-500">
      {count} ({percent}%)
    </span>
  </button>
);

const StarRow = ({
  value,
  sizeClass = "text-base",
  gapClass = "gap-1",
  emptyClass = "text-gray-300",
}) => {
  const numericValue = Number(value) || 0;
  const full = Math.floor(numericValue);
  const half = numericValue % 1 >= 0.5;
  return (
    <div className={`flex items-center ${gapClass} ${sizeClass}`}>
      {[...Array(5)].map((_, idx) => {
        if (idx < full) return <span key={idx}>★</span>;
        if (idx === full && half) return <span key={idx}>☆</span>;
        return (
          <span key={idx} className={emptyClass}>
            ★
          </span>
        );
      })}
    </div>
  );
};

export default SingleBook;
