import React, { useMemo } from 'react'
import { skipToken } from '@reduxjs/toolkit/query'
import { useSelector } from 'react-redux'
import { Swiper, SwiperSlide } from 'swiper/react';

import { Pagination, Navigation, Grid } from 'swiper/modules';

import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';
import 'swiper/css/grid';
import BookCard from '../books/BookCard';
import {
  useGetBooksQuery,
  useGetBookRecommendationsQuery,
  useGetUserRecommendationsQuery,
} from '../../redux/features/books/booksApi';
import { useAuth } from '../../context/useAuth';

const getBookId = (book) => String(book?._id ?? book?.id ?? '');

const buildPopularPicks = (books, limit) => {
  const trending = books.filter((book) => Boolean(book?.trending));
  const candidates = [...trending, ...books];
  const seen = new Set();
  const results = [];

  for (const book of candidates) {
    if (results.length >= limit) break;
    const id = getBookId(book);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    results.push(book);
  }

  return results;
};

const getRecommendationStorageKey = (currentUser) => {
  const userKey = currentUser?.id || 'guest';
  return `recommender:lastViewedBookId:${userKey}`;
};

	const Recommended = () => {
	      const { currentUser } = useAuth();
	      const { data: books = [], isLoading, isError } = useGetBooksQuery();
	      const cartItems = useSelector((state) => state.cart?.cartItems || []);

	      const safeBooks = useMemo(() => (Array.isArray(books) ? books : []), [books]);

      const {
        data: userRecs = [],
        isLoading: isUserRecLoading,
        isError: isUserRecError,
      } = useGetUserRecommendationsQuery(
        currentUser ? { limit: 10 } : skipToken
      );
      const safeUserRecs = Array.isArray(userRecs) ? userRecs : [];
      const hasUserRecs = currentUser && safeUserRecs.length > 0 && !isUserRecError;

      const cartAnchorId = cartItems.length
        ? cartItems[0]?._id ?? cartItems[0]?.id ?? null
        : null;
      const recommendationStorageKey = getRecommendationStorageKey(currentUser);
      const viewedAnchorId =
        typeof window !== "undefined"
          ? window.localStorage.getItem(recommendationStorageKey)
          : null;
      const canUseCartAsAnchor = !!currentUser || !viewedAnchorId;
      const anchorId =
        viewedAnchorId || (canUseCartAsAnchor ? cartAnchorId : null) || null;

      const skipItemRec = hasUserRecs || !anchorId;
      const {
        data: recommended = [],
        isLoading: isRecLoading,
        isError: isRecError,
      } = useGetBookRecommendationsQuery(
        skipItemRec ? skipToken : { id: anchorId, limit: 10 }
      );

      const safeRecommended = Array.isArray(recommended) ? recommended : [];
      const popularPicks = useMemo(
        () => buildPopularPicks(safeBooks, 10),
        [safeBooks]
      );

      const hasItemRec = !skipItemRec && safeRecommended.length > 0 && !isRecError;
      let displayBooks, sectionTitle, sectionDescription, showRecLoading;

      if (hasUserRecs) {
        displayBooks = safeUserRecs;
        sectionTitle = "Recommended for you";
        sectionDescription = "Based on your reading history, orders, and wishlist.";
        showRecLoading = isUserRecLoading;
      } else if (hasItemRec) {
        displayBooks = safeRecommended;
        sectionTitle = "Recommended for you";
        sectionDescription = "Personalized picks based on your recently viewed and cart interests.";
        showRecLoading = isRecLoading;
      } else {
        displayBooks = popularPicks;
        sectionTitle = "Popular picks";
        sectionDescription = "Popular books from trending titles and store highlights.";
        showRecLoading = false;
      }

  return (
    <section
      id='recommended-books'
      className='rounded-3xl border border-slate-100 bg-white/80 px-4 py-10 shadow-sm sm:px-6'
    >
        <div className='mb-6'>
          <p className='text-xs uppercase tracking-[0.3em] text-slate-400 mb-3'>For You</p>
          <h2 className='text-3xl font-semibold text-slate-900'>{sectionTitle}</h2>
          <p className='text-sm text-slate-500 mt-2'>
            {sectionDescription}
            {(hasUserRecs || hasItemRec) && (
              <span className='ml-2 text-xs font-medium text-slate-700'>— Hybrid</span>
            )}
          </p>
        </div>
        {isLoading && <p className='text-gray-500 mb-4'>Loading books...</p>}
        {isError && <p className='text-red-600 mb-4'>Failed to load books.</p>}
        {showRecLoading && (
          <p className='text-gray-500 mb-4'>Generating personalized recommendations...</p>
        )}
        <Swiper
        slidesPerView={1}
        spaceBetween={30}
        navigation={true}
        grid={{ rows: 1, fill: 'row' }}
        breakpoints={{
          640: {
            slidesPerView: 1,
            spaceBetween: 20,
            grid: { rows: 1, fill: 'row' },
          },
          768: {
            slidesPerView: 2,
            spaceBetween: 40,
            grid: { rows: 2, fill: 'row' },
          },
          1024: {
            slidesPerView: 2,
            spaceBetween: 50,
            grid: { rows: 2, fill: 'row' },
          },
          1180: {
            slidesPerView: 3,
            spaceBetween: 50,
            grid: { rows: 2, fill: 'row' },
          },
        }}
        modules={[Pagination, Navigation, Grid]}
        className="mySwiper"
      >
               {
           displayBooks.length >0 ? (
            displayBooks.map((book)=>(
                        <SwiperSlide key={getBookId(book)} >
                            <BookCard  book={book} clickable />
                        </SwiperSlide>
            ))
           ) : (
            !isLoading && (
              <SwiperSlide>
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-slate-500">
                  No recommendations available yet.
                </div>
              </SwiperSlide>
            )
           )
        }
       
      </Swiper>
    </section>
  )
}

export default Recommended
