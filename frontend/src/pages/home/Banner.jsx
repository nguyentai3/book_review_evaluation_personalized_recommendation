import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowRight, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { useGetBooksQuery } from "../../redux/features/books/booksApi";
import { useAuth } from "../../context/useAuth";
import { getImgPlaceholder, getImgThumb } from "../../utils/getImgUrl";
import { getBookPath } from "../../utils/bookRoutes";

const takeBooks = (books, start = 0, limit = 4) => books.slice(start, start + limit);
const AUTOPLAY_DELAY_MS = 5000;

const pickUniqueCategoryBooks = (books, limit = 4) => {
  const selected = [];
  const seenCategories = new Set();

  for (const book of books) {
    if (selected.length >= limit) break;
    const category = String(book?.category || "").trim().toLowerCase();
    if (!category || seenCategories.has(category)) continue;
    seenCategories.add(category);
    selected.push(book);
  }

  return selected;
};

const BookStrip = ({ books }) => {
  if (!books.length) {
    return (
      <div className="flex min-h-[14rem] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <img
          src={getImgPlaceholder()}
          alt="Bookstore banner"
          className="h-full max-h-[14rem] w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {books.map((book, index) => (
        <Link
          key={book?.id ?? book?._id ?? index}
          to={getBookPath(book)}
          className="group flex min-h-[18rem] flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-200 hover:shadow-md"
        >
          <div className="overflow-hidden rounded-xl bg-slate-100">
            <img
              src={getImgThumb(book?.coverImage)}
              alt={book?.title}
              className="aspect-[3/4] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              loading="lazy"
              decoding="async"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = getImgPlaceholder();
              }}
            />
          </div>
          <div className="flex flex-1 flex-col pt-3">
            <p className="line-clamp-2 min-h-[3rem] text-base font-semibold leading-snug text-slate-900">
              {book?.title}
            </p>
            <p className="mt-auto truncate text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              {book?.category || "Book"}
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
};

const Banner = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { data: books = [] } = useGetBooksQuery();
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isAutoplayPaused, setIsAutoplayPaused] = useState(false);

  const safeBooks = useMemo(() => (Array.isArray(books) ? books : []), [books]);
  const inStockBooks = useMemo(
    () => safeBooks.filter((book) => Number(book?.stock || 0) > 0),
    [safeBooks]
  );
  const trendingBooks = useMemo(() => {
    const trending = inStockBooks.filter((book) => Boolean(book?.trending));
    return (trending.length ? trending : inStockBooks).slice(0, 4);
  }, [inStockBooks]);
  const latestBooks = useMemo(
    () =>
      [...inStockBooks]
        .sort((left, right) => {
          const leftTime = left?.createdAt ? new Date(left.createdAt).getTime() : 0;
          const rightTime = right?.createdAt ? new Date(right.createdAt).getTime() : 0;
          return rightTime - leftTime;
        })
        .slice(0, 4),
    [inStockBooks]
  );
  const exploratoryBooks = useMemo(() => {
    const uniqueCategoryBooks = pickUniqueCategoryBooks(inStockBooks, 4);
    return uniqueCategoryBooks.length ? uniqueCategoryBooks : takeBooks(inStockBooks, 4, 4);
  }, [inStockBooks]);

  const slides = useMemo(() => {
    return [
      {
        key: "top-sellers",
        eyebrow: "Popular",
        title: "Top books this week",
        description: "Browse popular picks and jump straight into the catalog.",
        primaryLabel: "Shop top sellers",
        primaryAction: { type: "section", targetId: "top-sellers", fallbackPath: "/search?page=1" },
        secondaryLabel: "Browse all",
        secondaryAction: { type: "route", path: "/search?page=1" },
        accentClass: "bg-blue-50 text-blue-700",
        backgroundClass: "bg-blue-50",
        covers: trendingBooks,
      },
      {
        key: "fresh-arrivals",
        eyebrow: "New arrivals",
        title: "Fresh books on the shelf",
        description: "Newly added titles are kept easy to find.",
        primaryLabel: "See new books",
        primaryAction: {
          type: "section",
          targetId: "fresh-arrivals",
          fallbackPath: "/search?page=1&sort=newest",
        },
        secondaryLabel: "Newest list",
        secondaryAction: { type: "route", path: "/search?page=1&sort=newest" },
        accentClass: "bg-emerald-50 text-emerald-700",
        backgroundClass: "bg-emerald-50",
        covers: latestBooks,
      },
      {
        key: "next-read",
        eyebrow: currentUser ? "For you" : "Genres",
        title: currentUser ? "Find your next read" : "Browse by interest",
        description: currentUser
          ? "A simple shortcut to recommendations and similar books."
          : "Start with a genre, then narrow down from there.",
        primaryLabel: currentUser ? "Recommendations" : "Explore genres",
        primaryAction: currentUser
          ? {
              type: "section",
              targetId: "recommended-books",
              fallbackPath: "/search?page=1",
            }
          : { type: "route", path: "/search?page=1" },
        secondaryLabel: "Search books",
        secondaryAction: { type: "route", path: "/search?page=1" },
        accentClass: "bg-violet-50 text-violet-700",
        backgroundClass: "bg-violet-50",
        covers: exploratoryBooks,
      },
    ];
  }, [currentUser, exploratoryBooks, latestBooks, trendingBooks]);

  const activeSlide = slides[activeSlideIndex] || slides[0];

  useEffect(() => {
    if (isAutoplayPaused || slides.length < 2) return undefined;

    const intervalId = window.setInterval(() => {
      setActiveSlideIndex((index) => (index === slides.length - 1 ? 0 : index + 1));
    }, AUTOPLAY_DELAY_MS);

    return () => window.clearInterval(intervalId);
  }, [isAutoplayPaused, slides.length]);

  const handleAction = (action) => {
    if (!action) return;

    if (action.type === "route") {
      navigate(action.path);
      return;
    }

    const target = document.getElementById(action.targetId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (action.fallbackPath) {
      navigate(action.fallbackPath);
    }
  };

  const goToPreviousSlide = () => {
    setActiveSlideIndex((index) => (index === 0 ? slides.length - 1 : index - 1));
  };

  const goToNextSlide = () => {
    setActiveSlideIndex((index) => (index === slides.length - 1 ? 0 : index + 1));
  };

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      onMouseEnter={() => setIsAutoplayPaused(true)}
      onMouseLeave={() => setIsAutoplayPaused(false)}
      onFocus={() => setIsAutoplayPaused(true)}
      onBlur={() => setIsAutoplayPaused(false)}
    >
      <div
        className={`w-full px-5 py-10 sm:px-8 lg:px-12 lg:py-12 ${activeSlide.backgroundClass}`}
      >
        <div className="grid min-h-[26rem] items-center gap-8 lg:grid-cols-[minmax(0,0.78fr)_minmax(32rem,1.22fr)]">
          <div className="max-w-2xl space-y-6">
            <div className="space-y-5">
              <span
                className={`inline-flex rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] ${activeSlide.accentClass}`}
              >
                {activeSlide.eyebrow}
              </span>
              <h1 className="text-4xl font-semibold leading-tight text-slate-900 sm:text-5xl lg:text-6xl">
                {activeSlide.title}
              </h1>
              <p className="max-w-xl text-lg leading-8 text-slate-600">
                {activeSlide.description}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleAction(activeSlide.primaryAction)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-blue-700"
              >
                {activeSlide.primaryLabel}
                <FiArrowRight className="text-base" />
              </button>
              <button
                type="button"
                onClick={() => handleAction(activeSlide.secondaryAction)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600"
              >
                {activeSlide.secondaryLabel}
              </button>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <BookStrip books={activeSlide.covers} />
          </div>
        </div>
      </div>

      {slides.length > 1 ? (
        <>
          <button
            type="button"
            onClick={goToPreviousSlide}
            className="absolute left-4 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600 lg:inline-flex"
            aria-label="Previous banner slide"
          >
            <FiChevronLeft className="text-xl" />
          </button>
          <button
            type="button"
            onClick={goToNextSlide}
            className="absolute right-4 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600 lg:inline-flex"
            aria-label="Next banner slide"
          >
            <FiChevronRight className="text-xl" />
          </button>
          <div className="absolute bottom-5 left-0 right-0 z-10 flex items-center justify-center gap-2">
            {slides.map((slide, index) => (
              <button
                key={slide.key}
                type="button"
                onClick={() => setActiveSlideIndex(index)}
                className={`h-2.5 rounded-full transition ${
                  index === activeSlideIndex ? "w-8 bg-blue-600" : "w-2.5 bg-slate-300"
                }`}
                aria-label={`Go to ${slide.eyebrow} banner`}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
};

export default Banner;
