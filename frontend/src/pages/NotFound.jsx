import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
    <h1 className="text-8xl font-extrabold text-slate-200 select-none">404</h1>
    <h2 className="mt-4 text-2xl font-bold text-slate-800">Page Not Found</h2>
    <p className="mt-2 text-slate-500 max-w-md">
      Sorry, the page you're looking for doesn't exist or has been moved.
    </p>
    <div className="mt-8 flex gap-3">
      <Link
        to="/"
        className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
      >
        Go Home
      </Link>
      <Link
        to="/search"
        className="rounded-lg border border-slate-200 px-6 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
      >
        Search Books
      </Link>
    </div>
  </div>
);

export default NotFound;
