import React, { useState } from "react";
import { useAuth } from "../../context/useAuth";
import { useNavigate, Link } from "react-router-dom";
import { fetchWithAuth } from "../../utils/authFetch";
import Loading from "../../components/Loading";

const ProfilePage = () => {
  const { currentUser, updateCurrentUser } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "" });
  const [error, setError] = useState("");

  React.useEffect(() => {
    if (!currentUser) return;
    const fetchProfile = async () => {
      try {
        const res = await fetchWithAuth("/api/users/profile");
        if (!res.ok) throw new Error("Failed to load profile");
        const data = await res.json();
        setProfile(data);
        setForm({ name: data.name || "", phone: data.phone || "" });
        if (
          currentUser?.id !== data.id ||
          currentUser?.email !== data.email ||
          currentUser?.name !== (data.name || "")
        ) {
          updateCurrentUser({
            ...(currentUser || {}),
            id: data.id,
            email: data.email,
            name: data.name || "",
            role: "user",
          });
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [currentUser?.email, currentUser?.id, currentUser?.name, updateCurrentUser]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetchWithAuth("/api/users/profile", {
        method: "PUT",
        body: JSON.stringify({ name: form.name.trim(), phone: form.phone.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to update profile");
      }
      const updated = await res.json();
      const nextUser = updated?.user || {};
      setProfile((prev) => ({ ...prev, ...nextUser }));
      updateCurrentUser({
        ...(currentUser || {}),
        id: nextUser.id || profile?.id,
        email: nextUser.email || profile?.email || currentUser?.email,
        name: nextUser.name || profile?.name || currentUser?.name || "",
        role: "user",
      });
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;

  const formatDate = (dateStr) => {
    if (!dateStr) return null;
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatAddress = (addr) => {
    const parts = [addr.line1, addr.city, addr.region, addr.postalCode, addr.country].filter(Boolean);
    return parts.join(", ");
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <button
        onClick={() => navigate(-1)}
        className="mb-6 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back
      </button>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-center gap-2">
          <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
          </svg>
          {error}
        </div>
      )}

      {}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden mb-6">
        <div className="bg-gradient-to-br from-sky-200 via-blue-100 to-indigo-100 px-6 py-8">
          <div className="flex items-center gap-5">
            <div className="h-20 w-20 rounded-full bg-blue-200/70 backdrop-blur-sm flex items-center justify-center text-3xl font-bold text-blue-800 ring-4 ring-white/40">
              {(profile?.name || profile?.email || "U").charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold text-slate-800 truncate">
                {profile?.name || "No name set"}
              </h1>
              <p className="text-slate-600 text-sm mt-0.5">{profile?.email}</p>
              {formatDate(profile?.createdAt) && (
                <p className="text-slate-500 text-xs mt-1">
                  Member since {formatDate(profile.createdAt)}
                </p>
              )}
            </div>
            {!editing && (
              <button
                onClick={() => setEditing(true)}
                className="shrink-0 rounded-lg bg-white/55 backdrop-blur-sm px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white/75 transition-colors border border-white/60"
              >
                Edit Profile
              </button>
            )}
          </div>
        </div>

        {}
        <div className="grid grid-cols-4 divide-x border-b">
          <Link to="/orders" className="px-4 py-4 text-center hover:bg-gray-50 transition-colors group">
            <p className="text-2xl font-bold text-gray-900">{profile?.ordersCount ?? 0}</p>
            <p className="text-xs text-gray-500 group-hover:text-blue-600 transition-colors">Orders</p>
          </Link>
          <div className="px-4 py-4 text-center">
            <p className="text-2xl font-bold text-gray-900">
              ${Number(profile?.totalSpent || 0).toFixed(2)}
            </p>
            <p className="text-xs text-gray-500">Total Spent</p>
          </div>
          <Link to="/my-books" className="px-4 py-4 text-center hover:bg-gray-50 transition-colors group">
            <p className="text-2xl font-bold text-gray-900">{profile?.reviewCount ?? 0}</p>
            <p className="text-xs text-gray-500 group-hover:text-blue-600 transition-colors">Reviews</p>
          </Link>
          <div className="px-4 py-4 text-center">
            <p className="text-2xl font-bold text-amber-600">{profile?.reputationPoints ?? 0}</p>
            <p className="text-xs text-gray-500">Reputation</p>
          </div>
        </div>

        {}
        {(profile?.penaltyLevel > 0 || profile?.reviewBannedUntil) && (
          <div className="px-6 py-3 border-b bg-gray-50/50 flex flex-wrap items-center gap-3">
            {profile.penaltyLevel > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-red-100 text-red-700 border border-red-200">
                {profile.penaltyLabel}
              </span>
            )}
            {profile.reviewBannedUntil && (
              <span className="text-xs text-red-600 font-medium">
                Review suspended until {new Date(profile.reviewBannedUntil).toLocaleDateString("en-GB")}
              </span>
            )}
          </div>
        )}

        {profile?.reviewCount > 0 && (
          <div className="border-b bg-slate-50/40 px-6 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">Review Overview</p>
                <p className="text-xs text-slate-500">A quick summary of your review activity and trust signals.</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <MiniStat label="Published" value={profile?.publishedReviewCount ?? 0} tone="emerald" />
              <MiniStat label="Pending" value={profile?.pendingReviewCount ?? 0} tone="amber" />
              <MiniStat label="Rejected" value={profile?.rejectedReviewCount ?? 0} tone="rose" />
              <MiniStat label="Helpful" value={profile?.helpfulReceivedCount ?? 0} tone="blue" />
              <MiniStat label="Verified" value={profile?.verifiedReviewCount ?? 0} tone="violet" />
            </div>
          </div>
        )}

        {}
        <div className="p-6">
          {editing ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-colors"
                  placeholder="Your name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-colors"
                  placeholder="Your phone number"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setForm({ name: profile?.name || "", phone: profile?.phone || "" });
                  }}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InfoField
                icon={<MailIcon />}
                label="Email"
                value={profile?.email}
              />
              <InfoField
                icon={<UserIcon />}
                label="Name"
                value={profile?.name}
              />
              <InfoField
                icon={<PhoneIcon />}
                label="Phone"
                value={profile?.phone}
              />
              <InfoField
                icon={<CalendarIcon />}
                label="Member Since"
                value={formatDate(profile?.createdAt)}
              />
            </div>
          )}
        </div>
      </div>

      {}
      {profile?.addresses?.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b bg-gray-50/50">
            <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Shipping Addresses ({profile.addresses.length})
            </h2>
          </div>
          <div className="p-4 space-y-3">
            {profile.addresses.map((addr, i) => (
              <div
                key={addr.id || i}
                className="rounded-xl bg-gray-50 border border-gray-100 p-4 text-sm hover:border-gray-200 transition-colors"
              >
                <p className="font-semibold text-gray-900">{addr.recipientName}</p>
                <p className="text-gray-600 mt-1">{formatAddress(addr)}</p>
                {addr.phone && (
                  <p className="text-gray-500 mt-1 flex items-center gap-1.5">
                    <PhoneIcon className="w-3.5 h-3.5" />
                    {addr.phone}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const InfoField = ({ icon, label, value }) => (
  <div className="flex items-start gap-3 p-3 rounded-lg bg-gray-50/80">
    <span className="text-gray-400 mt-0.5 shrink-0">{icon}</span>
    <div className="min-w-0">
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-sm text-gray-900 mt-0.5 truncate">{value || "—"}</p>
    </div>
  </div>
);

const MINI_STAT_TONES = {
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  rose: "bg-rose-50 text-rose-700 border-rose-100",
  blue: "bg-blue-50 text-blue-700 border-blue-100",
  violet: "bg-violet-50 text-violet-700 border-violet-100",
};

const MiniStat = ({ label, value, tone = "blue" }) => (
  <div className={`rounded-xl border px-3 py-3 ${MINI_STAT_TONES[tone] || MINI_STAT_TONES.blue}`}>
    <p className="text-lg font-bold">{value}</p>
    <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.16em] opacity-80">{label}</p>
  </div>
);

const MailIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const UserIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const PhoneIcon = ({ className = "w-4 h-4" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

const CalendarIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
  </svg>
);

export default ProfilePage;
