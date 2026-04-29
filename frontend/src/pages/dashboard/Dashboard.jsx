import axios from 'axios';
import React, { useEffect, useState } from 'react'
import { Link } from "react-router-dom";
import Loading from '../../components/Loading';
import getBaseUrl from '../../utils/baseURL';
import { MdIncompleteCircle } from 'react-icons/md'
import RevenueChart from './RevenueChart';
import ReviewAnalytics from './ReviewAnalytics';
import { getAdminToken } from '../../utils/adminAuth';

const Dashboard = () => {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState({});
    const [error, setError] = useState("");

    const formatCurrency = (value) =>
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(Number(value) || 0);

    const formatLabel = (value) => {
      if (!value) return 'Pending';
      return value
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());
    };

    const statusClasses = {
      pending: 'bg-amber-50 text-amber-700',
      confirmed: 'bg-blue-50 text-blue-700',
      shipped: 'bg-indigo-50 text-indigo-700',
      completed: 'bg-emerald-50 text-emerald-700',
      cancelled: 'bg-red-50 text-red-700',
    };

    const paymentClasses = {
      pending: 'bg-amber-50 text-amber-700',
      paid: 'bg-emerald-50 text-emerald-700',
      failed: 'bg-red-50 text-red-700',
      refunded: 'bg-teal-50 text-teal-700',
    };

    const getBadgeClass = (map, value) => map?.[value] || 'bg-slate-100 text-slate-600';

    const card = "rounded-xl border border-slate-200 bg-white p-6";
    const cardHeader = "px-6 py-4 font-semibold text-slate-800 border-b border-slate-200";
    const iconBox = "inline-flex h-10 w-10 items-center justify-center rounded-lg text-sm";

    const trendingRatio =
      Number(data?.totalBooks) > 0
        ? Math.round((Number(data?.trendingBooks || 0) / Number(data.totalBooks)) * 100)
        : 0;

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await axios.get(`${getBaseUrl()}/api/admin`, {
                    headers: {
                  'Authorization': `Bearer ${getAdminToken() || ''}`,
                        'Content-Type': 'application/json',
                    },
                })
                setData(response.data);
            } catch (error) {
                console.error('Error:', error);
                setError("Unable to load dashboard statistics.");
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, []);

    if (loading) return <Loading />
    if (error) return <div className="text-red-600">{error}</div>

  return (
    <div className="flex flex-col gap-6">
      {}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-blue-50 text-blue-600`}>
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{data?.totalBooks}</p>
              <p className="text-sm text-slate-500">Products</p>
            </div>
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-emerald-50 text-emerald-600`}>
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{formatCurrency(data?.totalSales)}</p>
              <p className="text-sm text-slate-500">Total Sales</p>
            </div>
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-amber-50 text-amber-600`}>
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
              </svg>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">
                {data?.trendingBooks}
                <span className="ml-1 text-base font-semibold text-slate-400">({trendingRatio}%)</span>
              </p>
              <p className="text-sm text-slate-500">Trending This Month</p>
            </div>
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-blue-50 text-blue-600`}>
              <MdIncompleteCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{data?.totalOrders}</p>
              <p className="text-sm text-slate-500">Total Orders</p>
            </div>
          </div>
        </div>
      </section>

      {}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-slate-100 text-slate-600`}>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{data?.totalUsers || 0}</p>
              <p className="text-sm text-slate-500">Active Users</p>
            </div>
          </div>
        </div>

        <div className={card}>
          <div className="flex items-center gap-4">
            <div className={`${iconBox} bg-amber-50 text-amber-600`}>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{data?.totalReviews || 0}</p>
              <p className="text-sm text-slate-500">Reviews ({data?.avgRating || 0} avg)</p>
            </div>
          </div>
        </div>

        {}
        <div className={`${card} sm:col-span-2`}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Order Status</p>
          <div className="flex flex-wrap gap-2">
            {data?.ordersByStatus && Object.entries(data.ordersByStatus).map(([status, count]) => (
              <span key={status} className={`px-3 py-1 rounded-md text-xs font-semibold ${getBadgeClass(statusClasses, status)}`}>
                {formatLabel(status)}: {count}
              </span>
            ))}
          </div>
        </div>
      </section>

      {}
      {(data?.lowStockBooks?.length > 0 || data?.paymentMethods?.length > 0) && (
        <section className="grid gap-4 xl:grid-cols-2">
          {data?.lowStockBooks?.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-white">
              <div className={`px-6 py-4 font-semibold text-red-700 border-b border-red-200 flex items-center gap-2`}>
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                Low Stock Alerts
              </div>
              <ul className="p-6 space-y-3">
                {data.lowStockBooks.map((book) => (
                  <li key={book.id} className="flex items-center justify-between">
                    <span className="text-sm text-slate-700 truncate max-w-[70%]">{book.title}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${book.stock === 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                      {book.stock === 0 ? 'Out of stock' : `${book.stock} left`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data?.paymentMethods?.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className={cardHeader}>Payment Methods</div>
              <div className="p-6 space-y-4">
                {data.paymentMethods.map((pm) => (
                  <div key={pm.method} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 uppercase">{pm.method}</span>
                      <span className="text-sm text-slate-500">{pm.count} orders</span>
                    </div>
                    <span className="text-sm font-bold text-slate-800">{formatCurrency(pm.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {}
      {(data?.bestSellers?.length > 0 || data?.categoryPerformance?.length > 0) && (
        <section className="grid gap-4 xl:grid-cols-2">
          {data?.bestSellers?.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className={cardHeader}>Best Sellers</div>
              <ul className="p-6 space-y-3">
                {data.bestSellers.map((book, i) => (
                  <li key={book.id} className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-400 w-5 text-right">#{i + 1}</span>
                    {book.coverImage && (
                      <img src={book.coverImage} alt="" className="h-10 w-7 rounded object-cover" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 truncate">{book.title}</p>
                      <p className="text-xs text-slate-400">{book.totalSold} sold &middot; {formatCurrency(book.revenue)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data?.categoryPerformance?.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className={cardHeader}>Category Performance</div>
              <div className="p-6 space-y-3">
                {data.categoryPerformance.map((cat) => {
                  const maxSold = Math.max(...data.categoryPerformance.map(c => c.totalSold || 0), 1);
                  const pct = Math.round(((cat.totalSold || 0) / maxSold) * 100);
                  return (
                    <div key={cat.category}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium text-slate-700">{cat.category}</span>
                        <span className="text-slate-400">{cat.bookCount} books &middot; {cat.totalSold} sold</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {}
      <ReviewAnalytics
        reviewsPerDay={data?.reviewsPerDay || []}
        ratingTrend={data?.ratingTrend || []}
        ratingDistribution={data?.ratingDistribution || {}}
        reviewsByStatus={data?.reviewsByStatus || {}}
      />

      {}
      {data?.evaluationStats && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={card}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Delivery Rating</p>
            <p className="text-2xl font-bold text-slate-800">{data.evaluationStats.avgDelivery ?? '—'}<span className="text-sm text-slate-400 ml-1">/ 5</span></p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Packaging Rating</p>
            <p className="text-2xl font-bold text-slate-800">{data.evaluationStats.avgPackaging ?? '—'}<span className="text-sm text-slate-400 ml-1">/ 5</span></p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Service Rating</p>
            <p className="text-2xl font-bold text-slate-800">{data.evaluationStats.avgService ?? '—'}<span className="text-sm text-slate-400 ml-1">/ 5</span></p>
          </div>
          <div className={card}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Overall</p>
            <p className="text-2xl font-bold text-slate-800">{data.evaluationStats.avgOverall ?? '—'}<span className="text-sm text-slate-400 ml-1">/ 5</span></p>
            <p className="text-xs text-slate-400 mt-1">
              {data.evaluationStats.totalEvaluations || 0} evaluations
              {data.evaluationStats.totalEvaluations > 0 && ` · ${Math.round((data.evaluationStats.recommendCount / data.evaluationStats.totalEvaluations) * 100)}% recommend`}
            </p>
          </div>
        </section>
      )}

      {}
      <section className="grid gap-4 xl:grid-cols-3">
        <div className="flex flex-col xl:col-span-2 rounded-xl border border-slate-200 bg-white">
          <div className={cardHeader}>Monthly Sales</div>
          <div className="p-4">
            <RevenueChart data={data?.monthlySales || []} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-6 py-4 font-semibold text-slate-800 border-b border-slate-200">
            <span>Top Users</span>
            <Link to="/dashboard/users" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View all
            </Link>
          </div>
          <div className="p-6">
            {data?.topUsers?.length ? (
              <ul className="space-y-4">
                {data.topUsers.map((user) => (
                  <li key={user.email} className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-sm font-semibold uppercase">
                      {(user.name || user.email || 'U').charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 truncate">{user.name || user.email}</p>
                      <p className="text-xs text-slate-400">{user.email}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-400">{user.ordersCount} orders</p>
                      <p className="text-sm font-semibold text-slate-800">{formatCurrency(user.totalSpent)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">No users yet.</p>
            )}
          </div>
        </div>

        {}
        <div className="xl:col-span-3 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-6 py-4 font-semibold text-slate-800 border-b border-slate-200">
            <span>Recent Orders</span>
            <Link to="/dashboard/orders" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
              View all
            </Link>
          </div>
          <div className="p-6 overflow-x-auto">
            {data?.recentOrders?.length ? (
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-slate-400">
                    <th className="pb-3 font-medium">Order</th>
                    <th className="pb-3 font-medium">User</th>
                    <th className="pb-3 font-medium">Total</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentOrders.map((order) => (
                    <tr key={order.id} className="text-slate-700 hover:bg-slate-50">
                      <td className="py-3 font-semibold">#{order.id}</td>
                      <td className="py-3">
                        <p className="font-medium">{order.name}</p>
                        <p className="text-xs text-slate-400">{order.email}</p>
                      </td>
                      <td className="py-3 font-semibold">{formatCurrency(order.totalPrice)}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${getBadgeClass(statusClasses, order.status)}`}>
                          {formatLabel(order.status)}
                        </span>
                      </td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${getBadgeClass(paymentClasses, order.paymentStatus)}`}>
                          {formatLabel(order.paymentStatus)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-slate-400">No orders yet.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

export default Dashboard
