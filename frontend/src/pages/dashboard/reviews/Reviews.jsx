import { useCallback, useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import getBaseUrl from "../../../utils/baseURL";
import { clearAdminToken, getAdminToken } from "../../../utils/adminAuth";
import Swal from "sweetalert2";

const REASON_LABELS = {
  spam: "Spam",
  offensive: "Offensive",
  irrelevant: "Irrelevant",
  fake: "Fake Review",
  other: "Other",
};

const PAGE_SIZE = 20;

const AllReviews = () => {
  const [reviews, setReviews] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [rejectDrafts, setRejectDrafts] = useState({});
  const searchTimer = useRef(null);
  const navigate = useNavigate();

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }

      const params = new URLSearchParams();
      if (filter === "unreplied") params.set("unreplied", "1");
      if (filter === "replied") params.set("replied", "1");
      if (filter === "pending") params.set("status", "pending");
      if (filter === "rejected") params.set("status", "rejected");
      if (search) params.set("search", search);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(page * PAGE_SIZE));

      const response = await fetch(
        `${getBaseUrl()}/api/admin/reviews?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to load reviews");
      const data = await response.json();
      setReviews(Array.isArray(data.reviews) ? data.reviews : Array.isArray(data) ? data : []);
      setTotal(data.total ?? 0);
    } catch (err) {
      console.error(err);
      setError("Unable to load reviews.");
    } finally {
      setLoading(false);
    }
  }, [filter, search, page, navigate]);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  useEffect(() => { setPage(0); }, [filter, search]);

  const handleSearchInput = (value) => {
    setSearchInput(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setSearch(value.trim()), 400);
  };

  const handleApprove = async (reviewId) => {
    setSavingId(reviewId);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }
      const response = await fetch(`${getBaseUrl()}/api/admin/reviews/${reviewId}/approve`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to approve review");
      await fetchReviews();
    } catch (err) {
      console.error(err);
      setError("Unable to approve review.");
    } finally {
      setSavingId(null);
    }
  };

  const handleReject = async (reviewId) => {
    const reason = (rejectDrafts[reviewId] || "").trim();
    if (!reason) {
      setError("Please provide a rejection reason.");
      return;
    }
    const result = await Swal.fire({
      title: "Reject this review?",
      text: "It will stay in the author's history with your moderation reason, but will not become public.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      confirmButtonText: "Reject",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;
    setSavingId(reviewId);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }
      const response = await fetch(`${getBaseUrl()}/api/admin/reviews/${reviewId}/reject`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to reject review");
      await fetchReviews();
      setRejectDrafts((prev) => ({ ...prev, [reviewId]: "" }));
    } catch (err) {
      console.error(err);
      setError("Unable to reject review.");
    } finally {
      setSavingId(null);
    }
  };

  const handleReply = async (reviewId) => {
    const reply = replyDrafts[reviewId];
    if (!reply?.trim()) { setError("Reply message is required."); return; }
    setSavingId(reviewId);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }
      const response = await fetch(`${getBaseUrl()}/api/admin/reviews/${reviewId}/reply`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reply }),
      });
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to save reply");
      await fetchReviews();
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: "" }));
    } catch (err) {
      console.error(err);
      setError("Unable to save reply.");
    } finally {
      setSavingId(null);
    }
  };

  const handleHide = async (reviewId) => {
    const result = await Swal.fire({
      title: "Hide this review?",
      text: "It will be moved back to pending and hidden from the public.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#f59e0b",
      confirmButtonText: "Hide",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;
    setSavingId(reviewId);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }
      const response = await fetch(`${getBaseUrl()}/api/admin/reviews/${reviewId}/hide`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to hide review");
      await fetchReviews();
    } catch (err) {
      console.error(err);
      setError("Unable to hide review.");
    } finally {
      setSavingId(null);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="border rounded-md px-3 py-2 text-sm"
        >
          <option value="pending">Pending (Moderation Queue)</option>
          <option value="unreplied">Published without reply</option>
          <option value="replied">Published with reply</option>
          <option value="all">All reviews</option>
          <option value="rejected">Rejected</option>
        </select>
        <input
          type="text"
          value={searchInput}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Search by user, email, book title, content..."
          className="border rounded-md px-3 py-2 text-sm flex-1 min-w-[200px]"
        />
        <button
          onClick={fetchReviews}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Refresh
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {total > 0 && (
        <p className="text-xs text-gray-500">
          Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total} reviews
        </p>
      )}

      {loading ? (
        <p className="text-gray-500">Loading reviews...</p>
      ) : reviews.length === 0 ? (
        <p className="text-gray-500">No reviews found.</p>
      ) : (
        reviews.map((review) => (
          <div key={review.id} className="bg-white border rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
              <span className="font-semibold text-gray-900">{review.userName}</span>
              <span>{review.userEmail}</span>
              {review.bookTitle && (
                <span className="text-blue-600">• {review.bookTitle}</span>
              )}
              {review.createdAt && (
                <span>{new Date(review.createdAt).toLocaleDateString("en-GB")}</span>
              )}
              <span
                className={`rounded-full px-2 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${
                  review.status === "pending"
                    ? "bg-orange-50 text-orange-700"
                    : review.status === "rejected"
                    ? "bg-red-50 text-red-700"
                    : review.adminReply
                    ? "bg-blue-50 text-blue-700"
                    : "bg-green-50 text-green-700"
                }`}
              >
                {review.status === "pending"
                  ? "Pending Approval"
                  : review.status === "rejected"
                  ? "Rejected"
                  : review.adminReply
                  ? "Published + Replied"
                  : "Published"}
              </span>
              <span className="ml-auto text-yellow-500">{"★".repeat(review.rating)}</span>
            </div>
            {review.title && <p className="font-semibold">{review.title}</p>}
            <p className="text-gray-700">{review.body}</p>
            {review.moderationNote ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <p className="font-semibold">Moderation note</p>
                <p>{review.moderationNote}</p>
              </div>
            ) : null}

            {review.status === "pending" && (
              <div className="space-y-3 bg-orange-50 border border-orange-200 rounded-md px-3 py-3 text-sm">
                <p className="text-orange-700">This review is pending moderation. Approve to make it public or reject it with a moderation reason.</p>
                <input
                  type="text"
                  value={rejectDrafts[review.id] || ""}
                  onChange={(e) =>
                    setRejectDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                  }
                  placeholder="Rejection reason, e.g. too short, irrelevant, or spam"
                  className="w-full border border-orange-200 bg-white px-3 py-2 text-sm rounded-md"
                />
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApprove(review.id)}
                    disabled={savingId === review.id}
                    className="px-3 py-1 text-sm font-medium bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-70"
                  >
                    {savingId === review.id ? "Saving..." : "Approve"}
                  </button>
                  <button
                    onClick={() => handleReject(review.id)}
                    disabled={savingId === review.id}
                    className="px-3 py-1 text-sm font-medium border border-red-200 text-red-600 rounded-md hover:bg-red-50 disabled:opacity-70"
                  >
                    {savingId === review.id ? "Saving..." : "Reject"}
                  </button>
                </div>
              </div>
            )}

            {review.status === "published" && (
              <>
                <div className="flex justify-end">
                  <button
                    onClick={() => handleHide(review.id)}
                    disabled={savingId === review.id}
                    className="px-3 py-1 text-xs font-medium border border-amber-300 text-amber-700 rounded-md hover:bg-amber-50 disabled:opacity-70"
                  >
                    {savingId === review.id ? "Saving..." : "Hide"}
                  </button>
                </div>

                {review.adminReply ? (
                  <div className="border-l-4 border-blue-500 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                    <p className="font-semibold">Admin reply</p>
                    <p>{review.adminReply}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      rows={3}
                      className="w-full border rounded-md px-3 py-2 text-sm"
                      placeholder="Write a public reply..."
                      value={replyDrafts[review.id] || ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                      }
                    />
                    <button
                      onClick={() => handleReply(review.id)}
                      disabled={savingId === review.id}
                      className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-70"
                    >
                      {savingId === review.id ? "Saving..." : "Reply"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ))
      )}

      {}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="px-3 py-1 text-sm border rounded-md hover:bg-gray-50 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-gray-600">
            Page {page + 1} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 text-sm border rounded-md hover:bg-gray-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

const ReportedReviews = ({ onPendingCountChange }) => {
  const [reports, setReports] = useState([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionLoading, setActionLoading] = useState(null);
  const navigate = useNavigate();

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = getAdminToken() || "";
      if (!token) { navigate("/admin", { replace: true }); return; }

      const response = await fetch(
        `${getBaseUrl()}/api/admin/reviews/reports?status=${statusFilter}&limit=100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.status === 401 || response.status === 403) {
        clearAdminToken(); navigate("/admin", { replace: true }); return;
      }
      if (!response.ok) throw new Error("Failed to load reports");
      const data = await response.json();
      const list = Array.isArray(data) ? data : [];
      setReports(list);
      if (statusFilter === "pending" && onPendingCountChange) {
        onPendingCountChange(list.length);
      }
    } catch (err) {
      console.error(err);
      setError("Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, navigate, onPendingCountChange]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const handleAction = async (reportId, action) => {
    const token = getAdminToken() || "";
    if (!token) { navigate("/admin", { replace: true }); return; }

    const currentReport = reports.find((item) => item.id === reportId);
    const reviewAlreadyHidden = currentReport?.reviewStatus && currentReport.reviewStatus !== "published";

    const confirmMessages = {
      dismissed: "Dismiss this report without any action?",
      reviewed: reviewAlreadyHidden
        ? "Mark this report as reviewed? The review is already hidden from the public page."
        : "Hide this review? It will be moved to pending status.",
      warn: "Issue a WARNING to this reviewer? Their review will be hidden and they will lose 20 reputation points.",
      ban_30d: "Ban this reviewer for 30 DAYS? They won't be able to post reviews and will lose 50 reputation points.",
      ban_365d: "Ban this reviewer for 1 YEAR? All their reviews will be hidden and they will lose 100 reputation points.",
      block_user: "BLOCK this user entirely? They will lose access to their account and all reviews will be hidden.",
    };
    const isDestructive = ["ban_30d", "ban_365d", "block_user"].includes(action);

    let warnReason = "";
    if (action === "warn") {
      const promptResult = await Swal.fire({
        title: "Issue warning",
        text: "Reason shown to the reviewer (they can revise and resubmit):",
        input: "text",
        inputPlaceholder: "e.g. Off-topic content, offensive language...",
        inputValidator: (value) => (!value || !value.trim() ? "Please enter a reason" : undefined),
        showCancelButton: true,
        confirmButtonColor: "#f59e0b",
        confirmButtonText: "Issue warning",
        cancelButtonText: "Cancel",
      });
      if (!promptResult.isConfirmed) return;
      warnReason = promptResult.value.trim();
    } else {
      const result = await Swal.fire({
        title: isDestructive ? "Are you sure?" : "Confirm action",
        text: confirmMessages[action],
        icon: isDestructive ? "warning" : "question",
        showCancelButton: true,
        confirmButtonColor: isDestructive ? "#ef4444" : "#3b82f6",
        confirmButtonText: "Confirm",
        cancelButtonText: "Cancel",
      });
      if (!result.isConfirmed) return;
    }

    setActionLoading(`${reportId}_${action}`);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `${getBaseUrl()}/api/admin/reviews/reports/${reportId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(action === "warn" ? { action, reason: warnReason } : { action }),
        }
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Action failed");
      }
      const data = await response.json().catch(() => ({}));
      setSuccessMessage(data.message || "Report updated successfully.");
      await fetchReports();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to perform action.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDismissAll = async (reviewId) => {
    const token = getAdminToken() || "";
    if (!token) { navigate("/admin", { replace: true }); return; }

    const result = await Swal.fire({
      title: "Dismiss all reports for this review?",
      text: "All pending reports for this review will be dismissed.",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3b82f6",
      confirmButtonText: "Dismiss All",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;

    setActionLoading(`dismissAll_${reviewId}`);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `${getBaseUrl()}/api/admin/reviews/reports/dismiss-all/${reviewId}`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!response.ok) throw new Error("Failed to dismiss reports");
      const data = await response.json().catch(() => ({}));
      setSuccessMessage(data.message || "All reports dismissed.");
      await fetchReports();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to dismiss reports.");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border rounded-md px-3 py-2 text-sm"
        >
          <option value="pending">Pending</option>
          <option value="reviewed">Reviewed / Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
        <button
          onClick={fetchReports}
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Refresh
        </button>
      </div>

      {successMessage && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
          {successMessage}
        </p>
      )}

      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-gray-500">Loading reports...</p>
      ) : reports.length === 0 ? (
        <div className="bg-white border rounded-lg p-8 text-center text-gray-400">
          <svg className="mx-auto h-10 w-10 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="font-medium">No {statusFilter} reports</p>
        </div>
      ) : (
        reports.map((report) => (
          <div key={report.id} className="bg-white border rounded-lg p-4 space-y-3 shadow-sm">
            {}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold uppercase tracking-wide text-red-600 bg-red-50 border border-red-200 rounded px-2 py-0.5">
                  {REASON_LABELS[report.reason] || report.reason}
                </span>
                <span className="text-xs text-gray-400">
                  Reported by{" "}
                  <span className="font-medium text-gray-600">
                    {report.reporterName || report.reporterEmail || "Anonymous"}
                  </span>
                </span>
                <span className="text-xs text-gray-400">
                  {new Date(report.createdAt).toLocaleDateString("en-GB", {
                    day: "2-digit", month: "short", year: "numeric",
                  })}
                </span>
                {report.pendingReportsForReview > 1 && (
                  <span className="text-xs font-medium text-orange-700 bg-orange-50 border border-orange-200 rounded px-2 py-0.5">
                    {report.pendingReportsForReview} reports for this review
                  </span>
                )}
              </div>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  report.status === "pending"
                    ? "bg-yellow-100 text-yellow-700"
                    : report.status === "reviewed"
                    ? "bg-orange-100 text-orange-700"
                    : "bg-gray-100 text-gray-500"
                }`}
              >
                {report.status.charAt(0).toUpperCase() + report.status.slice(1)}
              </span>
            </div>

            {}
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-gray-700">
                  {report.reviewAuthor || "Anonymous"}
                </span>
                <span className="text-sm text-yellow-500">
                  {"★".repeat(report.reviewRating)}{"☆".repeat(5 - report.reviewRating)}
                </span>
                {report.reviewStatus && report.reviewStatus !== "published" && (
                  <span className={`text-xs px-1.5 py-0.5 rounded ${
                    report.reviewStatus === "pending" ? "bg-orange-50 text-orange-600" : "bg-red-50 text-red-600"
                  }`}>
                    {report.reviewStatus}
                  </span>
                )}
              </div>
              {report.reviewTitle && (
                <p className="text-sm font-medium text-gray-800">{report.reviewTitle}</p>
              )}
              <p className="text-sm text-gray-600 line-clamp-3">{report.reviewBody}</p>
              {report.reviewStatus !== "published" && (
                <p className="text-xs text-gray-500">
                  This review is already hidden from the public page. Resolving this report will only close the abuse report records.
                </p>
              )}
            </div>

            {}
            {report.status === "pending" && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "dismissed")}
                    className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_dismissed` ? "…" : "Dismiss"}
                  </button>
                  {report.pendingReportsForReview > 1 && (
                    <button
                      disabled={!!actionLoading}
                      onClick={() => handleDismissAll(report.reviewId)}
                      className="px-3 py-1.5 text-xs font-medium border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 disabled:opacity-50"
                    >
                      {actionLoading === `dismissAll_${report.reviewId}` ? "…" : `Dismiss All (${report.pendingReportsForReview})`}
                    </button>
                  )}
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "reviewed")}
                    className="px-3 py-1.5 text-xs font-medium bg-orange-500 text-white rounded-md hover:bg-orange-600 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_reviewed`
                      ? "…"
                      : report.reviewStatus === "published"
                      ? "Hide Review"
                      : "Mark Reviewed"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-2">
                  <span className="text-xs text-gray-400 self-center mr-1">Penalties:</span>
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "warn")}
                    className="px-3 py-1.5 text-xs font-medium bg-yellow-500 text-white rounded-md hover:bg-yellow-600 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_warn` ? "…" : "Warning (-20 rep)"}
                  </button>
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "ban_30d")}
                    className="px-3 py-1.5 text-xs font-medium bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_ban_30d` ? "…" : "Ban 30 days (-50 rep)"}
                  </button>
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "ban_365d")}
                    className="px-3 py-1.5 text-xs font-medium bg-red-500 text-white rounded-md hover:bg-red-600 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_ban_365d` ? "…" : "Ban 1 year (-100 rep)"}
                  </button>
                  <button
                    disabled={!!actionLoading}
                    onClick={() => handleAction(report.id, "block_user")}
                    className="px-3 py-1.5 text-xs font-medium bg-red-700 text-white rounded-md hover:bg-red-800 disabled:opacity-50"
                  >
                    {actionLoading === `${report.id}_block_user` ? "…" : "Block Account"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
};

const Reviews = () => {
  const [activeTab, setActiveTab] = useState("reviews");
  const [pendingReportCount, setPendingReportCount] = useState(0);

  return (
    <section className="space-y-5">
      <header>
        <h2 className="text-2xl font-semibold">Review Management</h2>
        <p className="text-sm text-gray-500 mt-1">
          Manage user reviews and handle abuse reports in one place.
        </p>
      </header>

      {}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab("reviews")}
          className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "reviews"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          All Reviews
        </button>
        <button
          onClick={() => setActiveTab("reports")}
          className={`relative px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "reports"
              ? "border-red-500 text-red-600"
              : "border-transparent text-gray-500 hover:text-gray-700"
          }`}
        >
          Reported Reviews
          {pendingReportCount > 0 && (
            <span className="ml-2 inline-flex items-center justify-center h-5 min-w-[1.25rem] px-1 text-xs font-bold rounded-full bg-red-500 text-white">
              {pendingReportCount}
            </span>
          )}
        </button>
      </div>

      {}
      {activeTab === "reviews" ? (
        <AllReviews />
      ) : (
        <ReportedReviews onPendingCountChange={setPendingReportCount} />
      )}
    </section>
  );
};

export default Reviews;
