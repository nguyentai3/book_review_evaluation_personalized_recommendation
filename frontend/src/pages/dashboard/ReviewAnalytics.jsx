import React from "react";
import { Bar, Line, Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const ReviewsPerDayChart = ({ data = [] }) => {
  if (!data.length) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
        No review data yet.
      </div>
    );
  }

  const labels = data.map((item) => {
    const d = new Date(item.day);
    return `${d.getDate()}/${d.getMonth() + 1}`;
  });

  const chartData = {
    labels,
    datasets: [
      {
        label: "Reviews",
        data: data.map((item) => item.count),
        backgroundColor: "rgba(245, 158, 11, 0.2)",
        borderColor: "rgba(245, 158, 11, 1)",
        borderWidth: 2,
        fill: true,
        tension: 0.3,
        pointRadius: 3,
        pointBackgroundColor: "rgba(245, 158, 11, 1)",
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { stepSize: 1 },
      },
    },
  };

  return (
    <div className="h-64">
      <Line data={chartData} options={options} />
    </div>
  );
};

const RatingTrendChart = ({ data = [] }) => {
  if (!data.length) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
        No rating data yet.
      </div>
    );
  }

  const chartData = {
    labels: data.map((item) => item.month),
    datasets: [
      {
        label: "Avg Rating",
        data: data.map((item) => item.avgRating),
        borderColor: "rgba(16, 185, 129, 1)",
        backgroundColor: "rgba(16, 185, 129, 0.15)",
        borderWidth: 2,
        fill: true,
        tension: 0.3,
        pointRadius: 4,
        pointBackgroundColor: "rgba(16, 185, 129, 1)",
        yAxisID: "y",
      },
      {
        label: "Review Count",
        data: data.map((item) => item.count),
        type: "bar",
        backgroundColor: "rgba(99, 102, 241, 0.5)",
        borderColor: "rgba(99, 102, 241, 1)",
        borderWidth: 1,
        yAxisID: "y1",
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top", labels: { usePointStyle: true, boxWidth: 8 } },
    },
    scales: {
      y: {
        type: "linear",
        position: "left",
        min: 0,
        max: 5,
        ticks: { stepSize: 1 },
        title: { display: true, text: "Avg Rating" },
      },
      y1: {
        type: "linear",
        position: "right",
        beginAtZero: true,
        ticks: { stepSize: 1 },
        title: { display: true, text: "Count" },
        grid: { drawOnChartArea: false },
      },
    },
  };

  return (
    <div className="h-64">
      <Line data={chartData} options={options} />
    </div>
  );
};

const RatingDistributionChart = ({ data = {} }) => {
  const labels = ["5 Stars", "4 Stars", "3 Stars", "2 Stars", "1 Star"];
  const values = [data[5] || 0, data[4] || 0, data[3] || 0, data[2] || 0, data[1] || 0];
  const total = values.reduce((s, v) => s + v, 0);

  if (!total) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
        No ratings yet.
      </div>
    );
  }

  const colors = [
    "rgba(16, 185, 129, 0.8)",
    "rgba(59, 130, 246, 0.8)",
    "rgba(245, 158, 11, 0.8)",
    "rgba(249, 115, 22, 0.8)",
    "rgba(239, 68, 68, 0.8)",
  ];

  const chartData = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: colors,
        borderColor: colors.map((c) => c.replace("0.8", "1")),
        borderWidth: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "right",
        labels: { usePointStyle: true, boxWidth: 10, padding: 12 },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
            return `${ctx.label}: ${ctx.raw} (${pct}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="h-64">
      <Doughnut data={chartData} options={options} />
    </div>
  );
};

const ReviewStatusChart = ({ data = {} }) => {
  const statuses = ["published", "pending", "rejected"];
  const labels = ["Published", "Pending", "Rejected"];
  const values = statuses.map((s) => data[s] || 0);
  const total = values.reduce((s, v) => s + v, 0);

  if (!total) return null;

  const colors = [
    "rgba(16, 185, 129, 0.8)",
    "rgba(245, 158, 11, 0.8)",
    "rgba(239, 68, 68, 0.8)",
  ];

  return (
    <div className="flex flex-wrap gap-3">
      {statuses.map((status, i) => (
        <div key={status} className="flex items-center gap-2">
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: colors[i] }}
          />
          <span className="text-sm text-slate-600">
            {labels[i]}: <span className="font-semibold">{values[i]}</span>
            <span className="text-slate-400 ml-1">
              ({total > 0 ? ((values[i] / total) * 100).toFixed(0) : 0}%)
            </span>
          </span>
        </div>
      ))}
    </div>
  );
};

const ReviewAnalytics = ({
  reviewsPerDay = [],
  ratingTrend = [],
  ratingDistribution = {},
  reviewsByStatus = {},
}) => {
  return (
    <section className="grid gap-4 xl:grid-cols-3">
      <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white">
        <div className="px-6 py-4 font-semibold text-slate-800 border-b border-slate-200 flex items-center justify-between">
          <span>Reviews Per Day (Last 30 Days)</span>
          <ReviewStatusChart data={reviewsByStatus} />
        </div>
        <div className="p-4">
          <ReviewsPerDayChart data={reviewsPerDay} />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="px-6 py-4 font-semibold text-slate-800 border-b border-slate-200">
          Rating Distribution
        </div>
        <div className="p-4">
          <RatingDistributionChart data={ratingDistribution} />
        </div>
      </div>

      <div className="xl:col-span-3 rounded-xl border border-slate-200 bg-white">
        <div className="px-6 py-4 font-semibold text-slate-800 border-b border-slate-200">
          Monthly Rating Trend & Review Volume
        </div>
        <div className="p-4">
          <RatingTrendChart data={ratingTrend} />
        </div>
      </div>
    </section>
  );
};

export default ReviewAnalytics;
