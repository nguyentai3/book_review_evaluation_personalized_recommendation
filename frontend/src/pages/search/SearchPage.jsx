import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSearchBooksQuery } from "../../redux/features/books/booksApi";
import BookCard from "../books/BookCard";
import Loading from "../../components/Loading";
import { FiFilter, FiX, FiChevronDown, FiChevronUp } from "react-icons/fi";

const SORT_OPTIONS = [
  { value: "trending", label: "Trending" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "price_asc", label: "Price: Low → High" },
  { value: "price_desc", label: "Price: High → Low" },
  { value: "title_asc", label: "Title: A → Z" },
  { value: "title_desc", label: "Title: Z → A" },
];

const SearchPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("query") || searchParams.get("search") || "").trim();
  const page = useMemo(() => {
    const parsed = Number.parseInt(searchParams.get("page") || "1", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  }, [searchParams]);

  const activeCategory = searchParams.get("category") || "";
  const activeAuthor = searchParams.get("author") || "";
  const activeSort = searchParams.get("sort") || "newest";
  const activeMinPrice = searchParams.get("minPrice") || "";
  const activeMaxPrice = searchParams.get("maxPrice") || "";

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    category: true,
    author: true,
    price: true,
  });
  const [priceInputs, setPriceInputs] = useState({
    min: activeMinPrice,
    max: activeMaxPrice,
  });

  const filterParams = useMemo(
    () => ({
      query: query || undefined,
      page,
      limit: 20,
      sort: activeSort,
      category: activeCategory || undefined,
      author: activeAuthor || undefined,
      minPrice: activeMinPrice || undefined,
      maxPrice: activeMaxPrice || undefined,
    }),
    [query, page, activeSort, activeCategory, activeAuthor, activeMinPrice, activeMaxPrice]
  );

  const [debouncedParams, setDebouncedParams] = useState(filterParams);
  const debounceRef = useRef(null);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedParams(filterParams), 300);
    return () => clearTimeout(debounceRef.current);
  }, [filterParams]);

  const { data, isLoading, isFetching, isError } = useSearchBooksQuery(debouncedParams);

  const results = Array.isArray(data?.items) ? data.items : [];
  const pagination = data?.pagination || { page, totalPages: 1, totalItems: results.length };
  const facets = data?.facets || { categories: [], authors: [], priceRange: { min: 0, max: 0 } };

  const updateFilter = useCallback(
    (key, value) => {
      const next = new URLSearchParams(searchParams);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      next.set("page", "1");
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const clearAllFilters = useCallback(() => {
    const next = new URLSearchParams();
    if (query) next.set("query", query);
    next.set("page", "1");
    setSearchParams(next, { replace: true });
    setPriceInputs({ min: "", max: "" });
  }, [query, setSearchParams]);

  const handlePriceApply = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    if (priceInputs.min && Number(priceInputs.min) > 0) {
      next.set("minPrice", priceInputs.min);
    } else {
      next.delete("minPrice");
    }
    if (priceInputs.max && Number(priceInputs.max) > 0) {
      next.set("maxPrice", priceInputs.max);
    } else {
      next.delete("maxPrice");
    }
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, priceInputs]);

  const toggleSection = (key) =>
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const hasActiveFilters = activeCategory || activeAuthor || activeMinPrice || activeMaxPrice;

  const nextPage = Math.min(pagination.totalPages || 1, page + 1);
  const previousPage = Math.max(1, page - 1);

  const buildPageLink = (nextValue) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextValue));
    return `/search?${next.toString()}`;
  };

  if (isLoading && !data) return <Loading />;

  const filterSidebar = (
    <div className="space-y-5">
      {}
      {hasActiveFilters && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active Filters
            </span>
            <button
              onClick={clearAllFilters}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Clear all
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeCategory && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                {activeCategory}
                <button onClick={() => updateFilter("category", "")} className="hover:text-blue-900">
                  <FiX className="h-3 w-3" />
                </button>
              </span>
            )}
            {activeAuthor && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-700">
                {activeAuthor}
                <button onClick={() => updateFilter("author", "")} className="hover:text-purple-900">
                  <FiX className="h-3 w-3" />
                </button>
              </span>
            )}
            {(activeMinPrice || activeMaxPrice) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                ${activeMinPrice || "0"} – ${activeMaxPrice || "∞"}
                <button
                  onClick={() => {
                    updateFilter("minPrice", "");
                    updateFilter("maxPrice", "");
                    setPriceInputs({ min: "", max: "" });
                  }}
                  className="hover:text-green-900"
                >
                  <FiX className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {}
      {facets.categories.length > 0 && (
        <div>
          <button
            onClick={() => toggleSection("category")}
            className="flex w-full items-center justify-between py-2 text-sm font-semibold text-slate-800"
          >
            Category
            {expandedSections.category ? (
              <FiChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <FiChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {expandedSections.category && (
            <ul className="space-y-1 pt-1">
              <li>
                <button
                  onClick={() => updateFilter("category", "")}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition ${
                    !activeCategory
                      ? "bg-blue-50 font-medium text-blue-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>All Categories</span>
                </button>
              </li>
              {facets.categories.map((cat) => (
                <li key={cat.value}>
                  <button
                    onClick={() =>
                      updateFilter("category", activeCategory === cat.value ? "" : cat.value)
                    }
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition ${
                      activeCategory === cat.value
                        ? "bg-blue-50 font-medium text-blue-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="capitalize">{cat.value}</span>
                    <span
                      className={`text-xs ${
                        activeCategory === cat.value ? "text-blue-500" : "text-slate-400"
                      }`}
                    >
                      ({cat.count})
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {}
      {facets.authors.length > 0 && (
        <div>
          <button
            onClick={() => toggleSection("author")}
            className="flex w-full items-center justify-between py-2 text-sm font-semibold text-slate-800"
          >
            Author
            {expandedSections.author ? (
              <FiChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <FiChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {expandedSections.author && (
            <ul className="max-h-52 space-y-1 overflow-y-auto pt-1">
              <li>
                <button
                  onClick={() => updateFilter("author", "")}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition ${
                    !activeAuthor
                      ? "bg-purple-50 font-medium text-purple-700"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>All Authors</span>
                </button>
              </li>
              {facets.authors.map((a) => (
                <li key={a.value}>
                  <button
                    onClick={() =>
                      updateFilter("author", activeAuthor === a.value ? "" : a.value)
                    }
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition ${
                      activeAuthor === a.value
                        ? "bg-purple-50 font-medium text-purple-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">{a.value}</span>
                    <span
                      className={`ml-2 flex-shrink-0 text-xs ${
                        activeAuthor === a.value ? "text-purple-500" : "text-slate-400"
                      }`}
                    >
                      ({a.count})
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {}
      <div>
        <button
          onClick={() => toggleSection("price")}
          className="flex w-full items-center justify-between py-2 text-sm font-semibold text-slate-800"
        >
          Price Range
          {expandedSections.price ? (
            <FiChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <FiChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {expandedSections.price && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={facets.priceRange.min > 0 ? `$${facets.priceRange.min.toFixed(0)}` : "Min"}
                value={priceInputs.min}
                onChange={(e) => setPriceInputs((p) => ({ ...p, min: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
              />
              <span className="text-slate-400">–</span>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={facets.priceRange.max > 0 ? `$${facets.priceRange.max.toFixed(0)}` : "Max"}
                value={priceInputs.max}
                onChange={(e) => setPriceInputs((p) => ({ ...p, max: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
              />
            </div>
            <button
              onClick={handlePriceApply}
              className="w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Apply
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-screen-2xl px-4 py-6 sm:px-6 lg:px-8">
      {}
      <div className="border-b border-slate-200 pb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-400">{query ? "Search" : "Browse"}</p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              {query ? `Results for "${query}"` : "All Books"}
            </h1>
            <p className="max-w-2xl text-sm text-slate-500 sm:text-base">
              {`${pagination.totalItems || 0} ${
                (pagination.totalItems || 0) === 1 ? "book" : "books"
              }${query ? " found" : ""}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 lg:justify-end">
              {}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="sort-select"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Sort by
                </label>
                <select
                  id="sort-select"
                  value={activeSort}
                  onChange={(e) => updateFilter("sort", e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-200"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {}
              <button
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 lg:hidden"
              >
                <FiFilter className="h-4 w-4" />
                Filters
                {hasActiveFilters && (
                  <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white">
                    !
                  </span>
                )}
              </button>

          </div>
        </div>
      </div>

      {isError && <p className="mt-6 text-sm text-red-600">Failed to load books.</p>}

      <div className="mt-6 flex gap-8">
          {}
          <aside className="hidden w-56 flex-shrink-0 lg:block">
            <div className="sticky top-24 divide-y divide-slate-100">{filterSidebar}</div>
          </aside>

          {}
          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-black/30"
                onClick={() => setMobileFiltersOpen(false)}
              />
              <div className="relative z-10 ml-auto flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <h2 className="text-base font-semibold text-slate-900">Filters</h2>
                  <button
                    onClick={() => setMobileFiltersOpen(false)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <FiX className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-4 py-4">{filterSidebar}</div>
              </div>
            </div>
          )}

          {}
          <div className={`min-w-0 flex-1 space-y-6 transition-opacity ${isFetching ? "opacity-60" : ""}`}>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {results.length ? (
                results.map((book) => (
                  <BookCard key={book._id ?? book.id} book={book} layout="search" />
                ))
              ) : (
                <div className="col-span-full rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-8 text-sm text-slate-500">
                  No books match{query ? " your search" : ""}. Try another keyword or adjust filters.
                </div>
              )}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white px-4 py-4 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Showing page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex gap-3">
                  <Link
                    to={buildPageLink(previousPage)}
                    aria-disabled={page <= 1}
                    className={`rounded-full border px-4 py-2 font-medium ${
                      page <= 1
                        ? "pointer-events-none border-slate-200 text-slate-300"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Previous
                  </Link>
                  <Link
                    to={buildPageLink(nextPage)}
                    aria-disabled={page >= pagination.totalPages}
                    className={`rounded-full border px-4 py-2 font-medium ${
                      page >= pagination.totalPages
                        ? "pointer-events-none border-slate-200 text-slate-300"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Next
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
    </section>
  );
};

export default SearchPage;
