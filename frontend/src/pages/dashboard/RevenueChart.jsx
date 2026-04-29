import React from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const RevenueChart = ({ data = [] }) => {
  if (!data.length) {
    return (
      <div className="h-72 md:h-96 flex items-center justify-center text-slate-400 text-sm">
        No sales data yet.
      </div>
    );
  }

  const labels = data.map((item) => item._id || item.month || 'N/A');
  const sales = data.map((item) => Number(item.totalSales || 0));

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Revenue (USD)',
        data: sales,
        backgroundColor: 'rgba(37, 99, 235, 0.7)',
        borderColor: 'rgba(37, 99, 235, 1)',
        borderWidth: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
    },
    scales: {
      y: { beginAtZero: true },
    },
  };

  return (
    <div className="h-72 md:h-96">
      <Bar data={chartData} options={options} />
    </div>
  );
};

export default RevenueChart;
