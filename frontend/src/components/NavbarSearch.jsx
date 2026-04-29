import { skipToken } from "@reduxjs/toolkit/query";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { IoSearchOutline } from "react-icons/io5";
import { useSearchBooksQuery } from "../redux/features/books/booksApi";
import { getImgPlaceholder, getImgThumb } from "../utils/getImgUrl";
import { getBookPath } from "../utils/bookRoutes";

const NavbarSearch = ({ initialQuery = "" }) => {
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const navigate = useNavigate();
  const deferredQuery = useDeferredValue(searchTerm.trim());

  const { data, isFetching } = useSearchBooksQuery(
    deferredQuery
      ? { query: deferredQuery, limit: 5, sort: "trending" }
      : skipToken
  );

  const results = Array.isArray(data?.items) ? data.items : [];
  const showSearchResults = isSearchOpen && deferredQuery.length > 0;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const query = searchTerm.trim();
    if (!query) return;
    setIsSearchOpen(false);
    navigate(`/search?query=${encodeURIComponent(query)}&page=1`);
  };

  return (
    <form
      onSubmit={handleSearchSubmit}
      className="relative w-48 sm:w-[24rem] lg:w-[28rem]"
      ref={searchRef}
    >
      <IoSearchOutline className="absolute left-4 top-1/2 inline-block -translate-y-1/2 text-slate-500" />

      <input
        type="text"
        placeholder="Search here"
        aria-label="Search books"
        className="w-full rounded-2xl border border-slate-200 bg-[#EAEAEA] py-2.5 pl-11 pr-4 text-base text-slate-800 shadow-sm transition focus:border-blue-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        onFocus={() => setIsSearchOpen(true)}
      />

      {showSearchResults && (
        <div className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-gray-100 bg-white shadow-xl z-40">
          <div className="px-4 py-3 border-b border-gray-100 text-xs uppercase text-gray-500">
            Search Results
          </div>
          <div className="max-h-80 overflow-y-auto">
            {isFetching ? (
              <div className="px-4 py-4 text-sm text-gray-500">Loading...</div>
            ) : results.length ? (
              results.map((book) => {
                const bookId = book?.id ?? book?._id;

                return (
                  <Link
                    key={bookId}
                    to={getBookPath(book)}
                    onClick={() => setIsSearchOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
                  >
                    <img
                      src={getImgThumb(book.coverImage)}
                      alt={book.title}
                      className="h-12 w-10 rounded-md object-cover border"
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = getImgPlaceholder();
                      }}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-800 line-clamp-1">
                        {book.title}
                      </p>
                      <p className="text-xs text-gray-500 line-clamp-1">{book.category}</p>
                    </div>
                    <span className="text-sm font-semibold text-blue-600">
                      ${Number(book.newPrice).toFixed(2)}
                    </span>
                  </Link>
                );
              })
            ) : (
              <div className="px-4 py-4 text-sm text-gray-500">
                No results for "{deferredQuery}"
              </div>
            )}
          </div>
          <Link
            to={`/search?query=${encodeURIComponent(searchTerm.trim())}&page=1`}
            onClick={() => setIsSearchOpen(false)}
            className="block px-4 py-2 border-t border-gray-100 text-xs text-blue-600 hover:bg-blue-50"
          >
            View all results
          </Link>
        </div>
      )}
    </form>
  );
};

export default NavbarSearch;
