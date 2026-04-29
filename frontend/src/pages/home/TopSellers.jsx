import React, { useState } from 'react'
import BookCard from '../books/BookCard'
import { useGetBooksQuery } from '../../redux/features/books/booksApi'

import { Swiper, SwiperSlide } from 'swiper/react';

import { Pagination,Navigation } from 'swiper/modules';

import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';

const categories = [
  "Choose a genre", "Fiction", "Science Fiction", "Fantasy", "Mystery",
  "Romance", "Horror", "Thriller", "Biography", "History", "Science",
  "Self-Help", "Business", "Philosophy", "Poetry", "Adventure",
  "Classics", "Children", "Cooking"
]
const TopSellers = () => {
    const { data: books = [], isLoading, isError } = useGetBooksQuery();
    const[selectedCategory,setSelectedCategory]=useState("Choose a genre");
    const safeBooks = Array.isArray(books) ? books : [];

    const filteredBooks = selectedCategory === "Choose a genre" ? safeBooks : safeBooks.filter(book => 
    book.category?.toLowerCase() === selectedCategory.toLowerCase())

  return (
    <section
      id='top-sellers'
      className='rounded-3xl border border-slate-100 bg-white/80 px-4 py-10 shadow-sm sm:px-6'
    >
        <div className='flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6'>
          <div>
            <p className='text-xs uppercase tracking-[0.3em] text-slate-400 mb-3'>Trending</p>
            <h2 className='text-3xl font-semibold text-slate-900'>Top Sellers</h2>
            <p className='text-sm text-slate-500 mt-2'>
              Popular picks curated from reader favorites.
            </p>
          </div>
          <div className='flex items-center'>
            <select 
              onChange={(e) => setSelectedCategory(e.target.value)}
              name="category" id="category"
              className='rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100'
            >
                {
                    categories.map((category,index) =>  (
                        <option key={index} value={category}>{category}</option>
                    ))
                }
            </select>
          </div>
        </div>
        {isLoading && <p className='text-gray-500 mb-4'>Loading books...</p>}
        {isError && <p className='text-red-600 mb-4'>Failed to load books.</p>}
        <Swiper
        slidesPerView={1}
        spaceBetween={30}
        navigation={true}
        breakpoints={{
          640: {
            slidesPerView: 1,
            spaceBetween: 20,
          },
          768: {
            slidesPerView: 2,
            spaceBetween: 40,
          },
          1024: {
            slidesPerView: 2,
            spaceBetween: 50,
          },
          1180: {
            slidesPerView: 3,
            spaceBetween: 50,
          },
        }}
        modules={[Pagination,Navigation]}
        className="mySwiper"
      >
               {filteredBooks.length > 0 ? (
                  filteredBooks.map((book,index)=>(
                    <SwiperSlide key={book.id ?? book._id ?? index} className="h-auto">
                        <BookCard  book={book} layout="compact" />
                    </SwiperSlide>
                  ))
                ) : (
                  !isLoading && (
                    <SwiperSlide>
                      <div className="p-6 text-gray-500">
                        No books match your search.
                      </div>
                    </SwiperSlide>
                  )
                )}
       
      </Swiper>

 
    </section>
  )
}

export default TopSellers
