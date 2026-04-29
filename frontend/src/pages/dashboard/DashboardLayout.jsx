import React, { useEffect, useState } from 'react'

import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { HiViewGridAdd } from "react-icons/hi";
import { MdOutlineManageHistory, MdRateReview, MdOutlineReceiptLong, MdPeople, MdCategory, MdThumbsUpDown } from "react-icons/md";
import getBaseUrl from '../../utils/baseURL';
import { io } from "socket.io-client";
import Swal from "sweetalert2";
import { clearAdminToken, getAdminToken } from '../../utils/adminAuth';

const navItems = [
  { to: "/dashboard", icon: "dashboard", label: "Dashboard", exact: true },
  { to: "/dashboard/add-new-book", icon: "add", label: "Add Book" },
  { to: "/dashboard/manage-books", icon: "manage", label: "Manage Books" },
  { to: "/dashboard/orders", icon: "orders", label: "Orders" },
  { to: "/dashboard/users", icon: "users", label: "Users" },
  { to: "/dashboard/reviews", icon: "reviews", label: "Reviews", badge: true },
  { to: "/dashboard/categories", icon: "categories", label: "Categories" },
  { to: "/dashboard/evaluations", icon: "evaluations", label: "Evaluations" },
];

const DashboardLayout = () => {

  const navigate = useNavigate()
  const location = useLocation()
  const [unrepliedReviews, setUnrepliedReviews] = useState(0);
  const [pendingModerationReviews, setPendingModerationReviews] = useState(0);
  const [pendingReports, setPendingReports] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const handleLogout = () => {
    clearAdminToken();
    navigate("/")
  }

  const isActive = (path, exact = false) => {
    if (exact) return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  useEffect(() => {
    const token = getAdminToken() || "";
    const fetchUnrepliedReviews = async () => {
      try {
        const response = await fetch(`${getBaseUrl()}/api/admin/reviews?count=1&unreplied=1`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) return;
        const data = await response.json();
        setUnrepliedReviews(Number(data?.count) || 0);
      } catch (error) {
        console.error("Failed to load unreplied reviews", error);
      }
    };

    fetchUnrepliedReviews();

    const fetchPendingModerationReviews = async () => {
      try {
        const response = await fetch(`${getBaseUrl()}/api/admin/reviews?count=1&status=pending`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) return;
        const data = await response.json();
        setPendingModerationReviews(Number(data?.count) || 0);
      } catch (error) {
        console.error("Failed to load pending moderation reviews", error);
      }
    };

    fetchPendingModerationReviews();

    const fetchPendingReports = async () => {
      try {
        const response = await fetch(`${getBaseUrl()}/api/admin/reviews/reports?status=pending`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) return;
        const data = await response.json();
        setPendingReports(Array.isArray(data) ? data.length : 0);
      } catch (error) {
        console.error("Failed to load pending reports", error);
      }
    };

    fetchPendingReports();

    if (!token) return;

    const socket = io(getBaseUrl(), {
      withCredentials: true,
    });

    socket.on("connect", () => {
      socket.emit("join-admin");
    });

    socket.on("new-order", (orderData) => {
      const msg = orderData.isPaymentUpdate
        ? `Order #${orderData.id} was just paid!`
        : `New order received! Order #${orderData._id || orderData.id}`;

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: msg,
        showConfirmButton: false,
        timer: 4000,
        timerProgressBar: true,
      });
    });

    socket.on("new-review", () => {
      setPendingModerationReviews((prev) => prev + 1);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: 'New review pending approval',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
      });
    });

    socket.on("new-report", (data) => {
      setPendingReports((prev) => prev + 1);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'warning',
        title: data?.autoHidden ? 'Review auto-hidden (multiple reports)' : 'New review report received',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
      });
    });

    return () => {
      socket.disconnect();
    };

  }, []);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const pendingReviewActions = pendingModerationReviews + pendingReports;

  const renderNavIcon = (icon) => {
    switch (icon) {
      case "dashboard":
        return (
          <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-6 w-6">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        );
      case "add": return <HiViewGridAdd className="h-6 w-6"/>;
      case "manage": return <MdOutlineManageHistory className="h-6 w-6"/>;
      case "orders": return <MdOutlineReceiptLong className="h-6 w-6"/>;
      case "users": return <MdPeople className="h-6 w-6"/>;
      case "reviews": return <MdRateReview className="h-6 w-6"/>;
      case "categories": return <MdCategory className="h-6 w-6"/>;
      case "evaluations": return <MdThumbsUpDown className="h-6 w-6"/>;
      default: return null;
    }
  };

  return (
    <section className="flex md:bg-slate-100 min-h-screen overflow-hidden">
    {}
    {sidebarOpen && (
      <div
        className="fixed inset-0 z-40 bg-black/50 sm:hidden"
        onClick={() => setSidebarOpen(false)}
      />
    )}
    <aside className={`${sidebarOpen ? 'flex' : 'hidden'} sm:flex sm:flex-col fixed sm:static z-50 h-full`}>
      <Link to="/dashboard" className="inline-flex items-center justify-center h-20 w-20 bg-blue-600 hover:bg-blue-500 focus:bg-blue-500">
        <img src="/fav-icon.png" alt="Dashboard" />
      </Link>
      <div className="flex-grow flex flex-col justify-between text-gray-500 bg-gray-800">
        <nav className="flex flex-col mx-4 my-6 space-y-4">
          {navItems.map((item) => {
            const active = isActive(item.to, item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                className={`relative inline-flex items-center justify-center py-3 rounded-lg transition-colors ${
                  active
                    ? "text-blue-600 bg-white"
                    : "hover:text-gray-400 hover:bg-gray-700 focus:text-gray-400 focus:bg-gray-700"
                }`}
              >
                <span className="sr-only">{item.label}</span>
                {renderNavIcon(item.icon)}
                {item.badge && pendingReviewActions > 0 && (
                  <span className="absolute top-1 right-1 h-4 min-w-[1rem] px-0.5 text-xs flex items-center justify-center rounded-full bg-red-500 text-white leading-none">
                    {pendingReviewActions > 9 ? "9+" : pendingReviewActions}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="inline-flex items-center justify-center h-20 w-20 border-t border-gray-700">
          <button
            onClick={handleLogout}
            title="Log out"
            className="p-3 hover:text-gray-400 hover:bg-gray-700 focus:text-gray-400 focus:bg-gray-700 rounded-lg"
          >
            <span className="sr-only">Log out</span>
            <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-6 w-6">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
    <div className="flex-grow text-gray-800">
      <header className="flex items-center h-20 px-6 sm:px-10 bg-white">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="block sm:hidden relative flex-shrink-0 p-2 mr-2 text-gray-600 hover:bg-gray-100 hover:text-gray-800 focus:bg-gray-100 focus:text-gray-800 rounded-full"
        >
          <span className="sr-only">Menu</span>
            <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-6 w-6">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h7" />
          </svg>
        </button>
        <div className="flex items-center gap-3 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-blue-700">
          <span className="text-sm font-semibold">Admin</span>
          <span className="text-xs font-medium text-blue-600/80">Dashboard</span>
        </div>
        <div className="flex flex-shrink-0 items-center ml-auto">
          <div className="border-l pl-3 ml-3 space-x-1">
            <Link
              to="/dashboard/reviews"
              className="relative p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 focus:bg-gray-100 focus:text-gray-600 rounded-full inline-block"
              title={
                pendingReviewActions > 0
                  ? `${pendingReviewActions} review moderation tasks (${pendingModerationReviews} pending approvals, ${pendingReports} pending reports)`
                  : unrepliedReviews > 0
                  ? `${unrepliedReviews} unreplied reviews`
                  : "Reviews"
              }
            >
              <span className="sr-only">Notifications</span>
              {pendingReviewActions > 0 && (
                <>
                  <span className="absolute -top-1 -right-1 h-5 min-w-[1.25rem] px-1 text-xs flex items-center justify-center rounded-full bg-red-500 text-white">
                    {pendingReviewActions > 9 ? "9+" : pendingReviewActions}
                  </span>
                  <span className="absolute top-0 right-0 h-2 w-2 mt-1 mr-2 bg-red-500 rounded-full animate-ping"></span>
                </>
              )}
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-6 w-6">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </Link>
            <button
            onClick={handleLogout}
            className="relative p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 focus:bg-gray-100 focus:text-gray-600 rounded-full">
              <span className="sr-only">Log out</span>
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-6 w-6">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
  </svg>
            </button>
          </div>
        </div>
      </header>
      <main className="p-6 sm:p-10 space-y-6 ">
        <div className="flex flex-col space-y-6 md:space-y-0 md:flex-row justify-between">
          <div className="mr-6">
            <h1 className="text-4xl font-semibold mb-2">Dashboard</h1>
            <h2 className="text-gray-600 ml-0.5">Book Store Inventory</h2>
          </div>
        </div>
       <Outlet/>
      </main>
    </div>
  </section>
  )
}

export default DashboardLayout
