import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useGetBooksQuery } from "../../redux/features/books/booksApi";
import { getImgPlaceholder, getImgThumb } from "../../utils/getImgUrl";
import { getBookPath } from "../../utils/bookRoutes";

const formatArrivalDate = (value) => {
  if (!value) return "Recently added";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently added";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const buildArrivalTeaser = (value, maxLength = 220) => {
  const text = String(value || "").trim();
  if (!text) return "A newly added book worth checking while it is still fresh in the catalog.";
  if (text.length <= maxLength) return text;

  const slice = text.slice(0, maxLength);
  const punctuationIndex = Math.max(
    slice.lastIndexOf("."),
    slice.lastIndexOf("!"),
    slice.lastIndexOf("?")
  );

  if (punctuationIndex >= Math.floor(maxLength * 0.6)) {
    return slice.slice(0, punctuationIndex + 1);
  }

  const spaceIndex = slice.lastIndexOf(" ");
  return `${slice.slice(0, spaceIndex > 0 ? spaceIndex : maxLength).trim()}...`;
};

const FreshArrivals = () => {
  const { data: books = [], isLoading, isError } = useGetBooksQuery();

  const latestBooks = useMemo(() => {
    const safeBooks = Array.isArray(books) ? books : [];

    return [...safeBooks]
      .filter((book) => Number(book?.stock || 0) > 0)
      .sort((left, right) => {
        const leftTime = left?.createdAt ? new Date(left.createdAt).getTime() : 0;
        const rightTime = right?.createdAt ? new Date(right.createdAt).getTime() : 0;
        return rightTime - leftTime;
      })
      .slice(0, 5);
  }, [books]);

  const [featuredBook, ...secondaryBooks] = latestBooks;
  const featuredDescription = buildArrivalTeaser(featuredBook?.description);

  return (
    <section
      id="fresh-arrivals"
      className="rounded-3xl border border-slate-100 bg-gradient-to-br from-white via-white to-slate-50 px-4 py-10 shadow-sm sm:px-6"
    >
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-3 text-xs uppercase tracking-[0.3em] text-slate-400">New on the shelf</p>
          <h2 className="text-3xl font-semibold text-slate-900">Fresh Arrivals</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Recently added titles that are already in stock, surfaced in a calmer layout that fits the rest of the homepage.
          </p>
        </div>

        <Link
          to="/search?page=1&sort=newest"
          className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600"
        >
          Browse newest books
        </Link>
      </div>

      {isLoading ? <p className="text-gray-500">Loading fresh arrivals...</p> : null}
      {isError ? <p className="text-red-600">Failed to load fresh arrivals.</p> : null}

      {!isLoading && !isError && latestBooks.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(24rem,0.95fr)]">
          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/70 shadow-sm">
            <div className="grid gap-0 md:grid-cols-[15rem_minmax(0,1fr)]">
              <Link
                to={getBookPath(featuredBook)}
                className="flex items-center justify-center bg-slate-100/80 p-5 md:p-6"
              >
                <img
                  src={getImgThumb(featuredBook?.coverImage)}
                  alt={featuredBook?.title}
                  className="h-[22rem] w-full max-w-[14rem] rounded-2xl border border-slate-200 object-cover object-center shadow-sm"
                  loading="lazy"
                  decoding="async"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = getImgPlaceholder();
                  }}
                />
              </Link>

              <div className="flex flex-col gap-4 p-6 md:p-8">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="rounded-full bg-blue-100 px-3 py-1 font-semibold text-blue-700">
                    Just landed
                  </span>
                  <span className="text-slate-500">
                    Added {formatArrivalDate(featuredBook?.createdAt)}
                  </span>
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
                    {featuredBook?.category || "Book"}
                  </p>
                  <Link to={getBookPath(featuredBook)}>
                    <h3 className="max-w-2xl text-3xl font-semibold leading-tight text-slate-900 transition hover:text-blue-600">
                      {featuredBook?.title}
                    </h3>
                  </Link>
                  <p className="text-sm font-medium uppercase tracking-[0.18em] text-slate-400">
                    {featuredBook?.author || "Featured title"}
                  </p>
                  <p className="max-w-2xl text-base leading-8 text-slate-600 line-clamp-6">
                    {featuredDescription}
                  </p>
                </div>

                <div className="mt-auto flex flex-wrap items-end gap-3">
                  <span className="text-3xl font-semibold text-slate-950">
                    ${Number(featuredBook?.newPrice || 0).toFixed(2)}
                  </span>
                  <span className="pb-1 text-sm font-medium text-slate-500">
                    In stock: {featuredBook?.stock}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link
                    to={getBookPath(featuredBook)}
                    className="inline-flex items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    View details
                  </Link>
                  <Link
                    to="/search?page=1&sort=newest"
                    className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600"
                  >
                    See more new books
                  </Link>
                </div>
              </div>
            </div>
          </article>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-2">
            {secondaryBooks.map((book) => (
              <article
                key={book?.id ?? book?._id}
                className="flex h-full flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex gap-4">
                  <Link
                    to={getBookPath(book)}
                    className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <img
                      src={getImgThumb(book?.coverImage)}
                      alt={book?.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = getImgPlaceholder();
                      }}
                    />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        {book?.category || "Book"}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatArrivalDate(book?.createdAt)}
                      </span>
                    </div>

                    <Link to={getBookPath(book)}>
                      <h3 className="line-clamp-2 text-lg font-semibold leading-snug text-slate-900 transition hover:text-blue-600">
                        {book?.title}
                      </h3>
                    </Link>

                    <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">
                      {book?.description || "Freshly added to the catalog."}
                    </p>
                  </div>
                </div>

                <div className="mt-auto border-t border-slate-100 pt-3">
                  <div className="flex items-end gap-2">
                    <span className="text-lg font-semibold text-slate-950">
                      ${Number(book?.newPrice || 0).toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                    {book?.author || "Catalog update"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
};

export default FreshArrivals;
