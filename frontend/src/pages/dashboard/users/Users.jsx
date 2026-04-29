import React, { useMemo, useState } from "react";
import {
  useCreateAdminUserMutation,
  useDeleteAdminUserMutation,
  useGetAdminUsersQuery,
  useUpdateAdminUserMutation,
} from "../../../redux/features/users/usersApi";
import Swal from "sweetalert2";

const PENALTY_LABELS = {
  0: "",
  1: "Warning",
  2: "Ban 30 days",
  3: "Ban 1 year",
};

const statusOptions = ["active", "blocked"];

const Users = () => {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formState, setFormState] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    status: "active",
  });
  const [formError, setFormError] = useState("");

  const queryParams = useMemo(() => {
    const params = {};
    if (search) params.search = search;
    return params;
  }, [search]);

  const { data: users = [], isLoading, isError } = useGetAdminUsersQuery(queryParams);
  const [createUser, { isLoading: isCreating }] = useCreateAdminUserMutation();
  const [updateUser, { isLoading: isUpdating }] = useUpdateAdminUserMutation();
  const [deleteUser, { isLoading: isDeleting }] = useDeleteAdminUserMutation();

  const formatCurrency = (value) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(Number(value) || 0);

  const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString();
  };

  const statusBadge = (status) => {
    if (status === "active") return "bg-emerald-100 text-emerald-700";
    if (status === "blocked") return "bg-rose-100 text-rose-700";
    return "bg-slate-100 text-slate-700";
  };

  const isReviewBanned = (user) => {
    if (!user.reviewBannedUntil) return false;
    return new Date(user.reviewBannedUntil) > new Date();
  };

  const handleOpenForm = (user = null) => {
    setEditingUser(user);
    setFormState({
      name: user?.name || "",
      email: user?.email || "",
      password: "",
      phone: user?.phone || "",
      status: user?.status || "active",
    });
    setFormError("");
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingUser(null);
    setFormError("");
    setFormState({
      name: "",
      email: "",
      password: "",
      phone: "",
      status: "active",
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    const payload = {
      name: formState.name?.trim(),
      email: formState.email?.trim(),
      phone: formState.phone?.trim(),
      status: formState.status,
    };

    if (!payload.email) {
      setFormError("Email is required.");
      return;
    }

    if (!editingUser && !formState.password?.trim()) {
      setFormError("Password is required for new users.");
      return;
    }

    if (formState.password?.trim()) {
      if (formState.password.trim().length < 6) {
        setFormError("Password must be at least 6 characters.");
        return;
      }
      payload.password = formState.password.trim();
    }

    if (!editingUser) {
      payload.password = formState.password.trim();
    }

    try {
      if (editingUser) {
        await updateUser({ id: editingUser.id, ...payload }).unwrap();
      } else {
        await createUser(payload).unwrap();
      }
      handleCloseForm();
    } catch (error) {
      setFormError(error?.data?.message || "Failed to save user.");
    }
  };

  const handleDelete = async (user) => {
    if (user.status === "blocked") return;
    const result = await Swal.fire({
      title: `Block ${user.email}?`,
      text: 'The user will not be able to log in.',
      icon: 'warning',
      input: 'textarea',
      inputLabel: 'Block reason',
      inputPlaceholder: 'Enter the reason for blocking this user...',
      inputValidator: (value) => {
        if (!value || !value.trim()) return 'Please provide a reason for blocking.';
      },
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Block',
      cancelButtonText: 'Cancel',
    });
    if (!result.isConfirmed) return;
    try {
      await deleteUser({ id: user.id, reason: result.value.trim() }).unwrap();
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Error', text: error?.data?.message || 'Failed to block user.' });
    }
  };

  const handleReactivate = async (user) => {
    const result = await Swal.fire({
      title: `Reactivate ${user.email}?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Reactivate',
      cancelButtonText: 'Cancel',
    });
    if (!result.isConfirmed) return;
    try {
      await updateUser({ id: user.id, status: "active" }).unwrap();
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Error', text: error?.data?.message || 'Failed to reactivate user.' });
    }
  };

  const handleLiftBan = async (user) => {
    const result = await Swal.fire({
      title: `Lift review ban for ${user.name || user.email}?`,
      text: 'The user will be able to post reviews again and their penalty level will be reset.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Lift Ban',
      cancelButtonText: 'Cancel',
    });
    if (!result.isConfirmed) return;
    try {
      await updateUser({ id: user.id, liftReviewBan: true }).unwrap();
      Swal.fire({ icon: 'success', title: 'Review ban lifted', timer: 1500, showConfirmButton: false });
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Error', text: error?.data?.message || 'Failed to lift ban.' });
    }
  };

  if (isLoading) return <div>Loading users...</div>;
  if (isError) return <div className="text-red-600">Failed to load users.</div>;

  return (
    <section className="bg-white rounded-lg shadow p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-800">User Management</h2>
          <p className="text-sm text-gray-500">Manage user activity, orders, and review privileges.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name/email/phone"
            className="border rounded-md px-3 py-2 text-sm"
          />
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
            onClick={() => handleOpenForm()}
          >
            + Add User
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-lg border border-blue-100 bg-blue-50/40 p-4"
        >
          <div className="grid gap-4 md:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Name</label>
              <input
                value={formState.name}
                onChange={(event) =>
                  setFormState((prev) => ({ ...prev, name: event.target.value }))
                }
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="User name"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Email</label>
              <input
                value={formState.email}
                onChange={(event) =>
                  setFormState((prev) => ({ ...prev, email: event.target.value }))
                }
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="user@email.com"
                type="email"
                disabled={Boolean(editingUser)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                {editingUser ? "New Password (leave blank to keep current)" : "Password"}
              </label>
              <input
                value={formState.password}
                onChange={(event) =>
                  setFormState((prev) => ({ ...prev, password: event.target.value }))
                }
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="Min 6 characters"
                type="password"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Phone</label>
              <input
                value={formState.phone}
                onChange={(event) =>
                  setFormState((prev) => ({ ...prev, phone: event.target.value }))
                }
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="Phone number"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Status</label>
              <select
                value={formState.status}
                onChange={(event) =>
                  setFormState((prev) => ({ ...prev, status: event.target.value }))
                }
                className="w-full rounded-md border px-3 py-2 text-sm"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {formError && <p className="mt-3 text-sm text-red-600">{formError}</p>}
          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              disabled={isCreating || isUpdating}
            >
              {editingUser ? "Update User" : "Create User"}
            </button>
            <button
              type="button"
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              onClick={handleCloseForm}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-2 px-3">ID</th>
              <th className="py-2 px-3">Name</th>
              <th className="py-2 px-3">Email</th>
              <th className="py-2 px-3">Phone</th>
              <th className="py-2 px-3">Orders</th>
              <th className="py-2 px-3">Total Spent</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Reputation</th>
              <th className="py-2 px-3">Last Order</th>
              <th className="py-2 px-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user, index) => (
              <tr key={user.email} className="border-b text-gray-700">
                <td className="py-2 px-3 font-medium">{user.id || index + 1}</td>
                <td className="py-2 px-3">{user.name || "—"}</td>
                <td className="py-2 px-3">{user.email}</td>
                <td className="py-2 px-3">{user.phone || "—"}</td>
                <td className="py-2 px-3">{user.ordersCount}</td>
                <td className="py-2 px-3 font-medium">{formatCurrency(user.totalSpent)}</td>
                <td className="py-2 px-3">
                  <div className="flex flex-col gap-1">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadge(
                        user.status
                      )}`}
                    >
                      {user.status === "active"
                        ? "Active"
                        : user.status === "blocked"
                        ? "Blocked"
                        : "Inactive"}
                    </span>
                    {user.status === "blocked" && user.blockReason && (
                      <span className="text-xs text-rose-500 max-w-[200px] truncate" title={user.blockReason}>
                        {user.blockReason}
                      </span>
                    )}
                    {isReviewBanned(user) && (
                      <span className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-violet-100 text-violet-700">
                        {PENALTY_LABELS[user.penaltyLevel] || "Review banned"}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2 px-3">
                  <span className="text-xs font-medium">{user.reputationPoints ?? 0}</span>
                </td>
                <td className="py-2 px-3">{formatDate(user.lastOrderAt)}</td>
                <td className="py-2 px-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      className="text-blue-600 hover:underline text-xs"
                      onClick={() => handleOpenForm(user)}
                      disabled={isUpdating}
                    >
                      Edit
                    </button>
                    {user.status === "blocked" || user.status === "inactive" ? (
                      <button
                        type="button"
                        className="text-emerald-600 hover:underline text-xs disabled:opacity-40"
                        onClick={() => handleReactivate(user)}
                        disabled={isUpdating}
                      >
                        Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="text-rose-600 hover:underline text-xs disabled:opacity-40"
                        onClick={() => handleDelete(user)}
                        disabled={isDeleting}
                      >
                        Block
                      </button>
                    )}
                    {isReviewBanned(user) && (
                      <button
                        type="button"
                        className="text-violet-600 hover:underline text-xs disabled:opacity-40"
                        onClick={() => handleLiftBan(user)}
                        disabled={isUpdating}
                      >
                        Lift Ban
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan="10" className="py-6 text-center text-gray-500">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default Users;
