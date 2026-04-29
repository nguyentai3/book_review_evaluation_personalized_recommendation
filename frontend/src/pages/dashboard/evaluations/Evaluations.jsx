import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import getBaseUrl from "../../../utils/baseURL";
import { getAdminToken, clearAdminToken } from "../../../utils/adminAuth";

const PAGE_SIZE = 20;

const Stars = ({ rating }) => (
  <span className="text-amber-400 text-sm">
    {"★".repeat(rating)}{"☆".repeat(5 - rating)}
  </span>
);

const StatCard = ({ label, value, sub, tone = "slate" }) => {
  const tones = {
    blue: "bg-blue-50 border-blue-100 text-blue-700",
    green: "bg-green-50 border-green-100 text-green-700",
    amber: "bg-amber-50 border-amber-100 text-amber-700",
    indigo: "bg-indigo-50 border-indigo-100 text-indigo-700",
    slate: "bg-slate-50 border-slate-100 text-slate-700",
  };
  return (
    <div className={`rounded-xl border px-4 py-4 ${tones[tone] || tones.slate}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-semibold uppercase tracking-wider mt-1 opacity-80">{label}</p>
      {sub && <p className="text-xs mt-1 opacity-60">{sub}</p>}
    </div>
  );
};

const AlertBanner = ({ alert }) => {
  const styles = {
    critical: "bg-red-50 border-red-200 text-red-700",
    warning: "bg-amber-50 border-amber-200 text-amber-700",
  };
  const icons = {
    critical: "🚨",
    warning: "⚠️",
  };
  return (
    <div className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${styles[alert.type] || styles.warning}`}>
      <span>{icons[alert.type] || "⚠️"}</span>
      <span className="font-medium">{alert.message}</span>
      <span className="ml-auto text-xs uppercase opacity-60">{alert.category}</span>
    </div>
  );
};

const ReplyModal = ({ evaluation, onClose, onSaved }) => {
  const [replyText, setReplyText] = useState(evaluation.adminReply || "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSaving(true);
    try {
      const token = getAdminToken();
      const res = await fetch(`${getBaseUrl()}/api/admin/evaluations/${evaluation.id}/reply`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reply: replyText.trim() }),
      });
      if (!res.ok) throw new Error("Failed to save reply");
      onSaved();
      onClose();
    } catch {
      alert("Failed to save reply");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-800 mb-1">Reply to Evaluation</h3>
        <p className="text-sm text-slate-500 mb-4">Order #{evaluation.orderId} — {evaluation.userName || evaluation.userEmail}</p>

        {evaluation.comment && (
          <div className="bg-slate-50 rounded-lg p-3 mb-4 text-sm text-slate-600 italic">
            "{evaluation.comment}"
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write your reply..."
            rows={3}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-400 mb-3"
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg border border-slate-200">
              Cancel
            </button>
            <button type="submit" disabled={saving || !replyText.trim()} className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50">
              {saving ? "Saving..." : evaluation.adminReply ? "Update Reply" : "Send Reply"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Evaluations = () => {
  const navigate = useNavigate();
  const [evaluations, setEvaluations] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [recommendFilter, setRecommendFilter] = useState("");
  const [stats, setStats] = useState(null);
  const [replyingEval, setReplyingEval] = useState(null);

  const adminFetch = useCallback(async (url, options = {}) => {
    const token = getAdminToken();
    const res = await fetch(`${getBaseUrl()}${url}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options.headers },
    });
    if (res.status === 401 || res.status === 403) {
      clearAdminToken();
      navigate("/admin");
      return null;
    }
    return res;
  }, [navigate]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/evaluations/stats");
      if (res) setStats(await res.json());
    } catch {  }
  }, [adminFetch]);

  const fetchEvaluations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      if (search.trim()) params.set("search", search.trim());
      if (recommendFilter) params.set("recommend", recommendFilter);

      const res = await adminFetch(`/api/admin/evaluations?${params}`);
      if (res) {
        const data = await res.json();
        setEvaluations(data.evaluations || []);
        setTotal(data.total || 0);
      }
    } catch {
      setError("Failed to fetch evaluations");
    } finally {
      setLoading(false);
    }
  }, [page, search, recommendFilter, adminFetch]);

  useEffect(() => { fetchStats(); }, [fetchStats]);
  useEffect(() => { fetchEvaluations(); }, [fetchEvaluations]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const formatDate = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  if (loading && evaluations.length === 0 && !stats) {
    return <div className="flex items-center justify-center min-h-[300px] text-slate-400">Loading evaluations...</div>;
  }

  return (
    <section className="space-y-5">
      {}
      <div>
        <h2 className="text-xl font-bold text-slate-800">Service Evaluations</h2>
        <p className="text-sm text-slate-500 mt-1">Analytics, alerts, and evaluation management</p>
      </div>

      {}
      {stats?.alerts?.length > 0 && (
        <div className="space-y-2">
          {stats.alerts.map((alert, i) => (
            <AlertBanner key={i} alert={alert} />
          ))}
        </div>
      )}

      {}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total Evaluations" value={stats.totalEvaluations} tone="blue" />
          <StatCard label="Overall Rating" value={`${stats.avgOverall}/5`} tone={stats.avgOverall >= 4 ? "green" : stats.avgOverall >= 3 ? "amber" : "slate"} />
          <StatCard label="Recommend Rate" value={`${stats.recommendRate}%`} tone={stats.recommendRate >= 70 ? "green" : "amber"} />
          <StatCard
            label="Avg Ratings"
            value=""
            tone="indigo"
            sub={`Delivery ${stats.avgDelivery} · Pack ${stats.avgPackaging} · Service ${stats.avgService}`}
          />
        </div>
      )}

      {}
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search by user or comment..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm w-64 outline-none focus:border-blue-400"
        />
        <select
          value={recommendFilter}
          onChange={(e) => { setRecommendFilter(e.target.value); setPage(0); }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        >
          <option value="">All recommendations</option>
          <option value="1">Would recommend</option>
          <option value="0">Would not recommend</option>
        </select>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {}
      {evaluations.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-slate-400">
          No evaluations found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left">
                <th className="px-4 py-3 font-semibold text-slate-600">Order</th>
                <th className="px-4 py-3 font-semibold text-slate-600">User</th>
                <th className="px-4 py-3 font-semibold text-slate-600 text-center">Delivery</th>
                <th className="px-4 py-3 font-semibold text-slate-600 text-center">Packaging</th>
                <th className="px-4 py-3 font-semibold text-slate-600 text-center">Service</th>
                <th className="px-4 py-3 font-semibold text-slate-600 text-center">Avg</th>
                <th className="px-4 py-3 font-semibold text-slate-600 text-center">Recommend</th>
                <th className="px-4 py-3 font-semibold text-slate-600">Comment</th>
                <th className="px-4 py-3 font-semibold text-slate-600">Reply</th>
                <th className="px-4 py-3 font-semibold text-slate-600">Date</th>
              </tr>
            </thead>
            <tbody>
              {evaluations.map((ev) => (
                <tr key={ev.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium text-slate-700">#{ev.orderId}</td>
                  <td className="px-4 py-3">
                    <p className="text-slate-700 font-medium">{ev.userName || "—"}</p>
                    <p className="text-xs text-slate-400">{ev.userEmail || "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-center"><Stars rating={ev.deliveryRating} /></td>
                  <td className="px-4 py-3 text-center"><Stars rating={ev.packagingRating} /></td>
                  <td className="px-4 py-3 text-center"><Stars rating={ev.serviceRating} /></td>
                  <td className="px-4 py-3 text-center">
                    <span className="font-semibold text-slate-700">{ev.avgRating}</span>
                    <span className="text-slate-400 text-xs">/5</span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${ev.wouldRecommend ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"}`}>
                      {ev.wouldRecommend ? "Yes" : "No"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate" title={ev.comment || ""}>
                    {ev.comment ? <span className="italic">"{ev.comment}"</span> : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {ev.adminReply ? (
                      <button onClick={() => setReplyingEval(ev)} className="text-xs text-blue-600 hover:underline" title={ev.adminReply}>
                        Replied ✓
                      </button>
                    ) : (
                      <button onClick={() => setReplyingEval(ev)} className="text-xs text-slate-400 hover:text-blue-600">
                        Reply
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">{formatDate(ev.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {}
      {replyingEval && (
        <ReplyModal
          evaluation={replyingEval}
          onClose={() => setReplyingEval(null)}
          onSaved={() => { fetchEvaluations(); fetchStats(); }}
        />
      )}
    </section>
  );
};

export default Evaluations;
