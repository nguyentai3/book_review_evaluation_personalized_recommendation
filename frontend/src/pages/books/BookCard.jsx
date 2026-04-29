import React from 'react'
import { FiHeart, FiShoppingCart } from 'react-icons/fi'
import { getImgPlaceholder, getImgThumb } from '../../utils/getImgUrl'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { addToCart } from '../../redux/features/cart/cartSlice'
import { useAuth } from '../../context/useAuth'
import { useAddToWishlistMutation } from '../../redux/features/wishlist/wishlistApi'
import { getBookPath } from '../../utils/bookRoutes'
import { motion } from 'framer-motion'

const MotionDiv = motion.div

const BookCard = ({ book, layout = "row", clickable = false }) => {
  const dispatch = useDispatch()
  const isGrid = layout === "grid"
  const isCompact = layout === "compact"
  const isSearch = layout === "search"
  const isRecommendation = layout === "recommendation"
  const actionContainerClass = "mt-auto grid grid-cols-1 gap-2"
  const navigate = useNavigate()
  const { currentUser } = useAuth()
  const [addToWishlist, { isLoading: isSavingWishlist }] = useAddToWishlistMutation()
  const bookId = book?.id ?? book?._id
  const bookPath = getBookPath(book)
  const imageSrc = getImgThumb(book?.coverImage)
  const shortDescription = book?.description?.length > 80
    ? `${book.description.slice(0, 80)}...`
    : book?.description
  const recommendationDescription = book?.description?.length > 58
    ? `${book.description.slice(0, 58)}...`
    : book?.description

  const handleImageError = (event) => {
    event.currentTarget.onerror = null
    event.currentTarget.src = getImgPlaceholder()
  }

  const handleAddToCart = (event) => {
    event?.stopPropagation()
    dispatch(addToCart(book))
  }

  const handleAddToWishlist = async (event) => {
    event?.stopPropagation()
    if (!bookId) return

    if (!currentUser) {
      navigate("/login")
      return
    }

    try {
      await addToWishlist(bookId).unwrap()
    } catch (error) {
      console.error("Failed to save wishlist item", error)
    }
  }

  const handleCardClick = () => {
    if (clickable && bookId) {
      navigate(bookPath)
    }
  }

  if (isSearch) {
    return (
      <article
        className={`group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg ${clickable ? "cursor-pointer" : ""}`}
        onClick={handleCardClick}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onKeyDown={(event) => {
          if (clickable && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault()
            handleCardClick()
          }
        }}
      >
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {clickable ? (
            <img
              src={imageSrc}
              alt=""
              className="aspect-[4/5] h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
              onError={handleImageError}
            />
          ) : (
            <Link to={bookPath}>
              <img
                src={imageSrc}
                alt=""
                className="aspect-[4/5] h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
                decoding="async"
                onError={handleImageError}
              />
            </Link>
          )}
        </div>

        <div className="mt-3 flex flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex max-w-full truncate rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {book?.category || "Book"}
            </span>
            {book?.trending ? (
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-600">
                Trending
              </span>
            ) : null}
          </div>

          {clickable ? (
            <h3 className="text-base font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-600 line-clamp-2">
              {book?.title}
            </h3>
          ) : (
            <Link to={bookPath}>
              <h3 className="text-base font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-600 line-clamp-2">
                {book?.title}
              </h3>
            </Link>
          )}

          {book?.author && (
            <p className="mt-1 text-xs text-slate-400 truncate">{book.author}</p>
          )}

          <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500">
            {shortDescription || "No description available for this title yet."}
          </p>

          <div className="mt-auto pt-3">
            <span className="text-lg font-semibold text-slate-950">
              ${Number(book?.newPrice || 0).toFixed(2)}
            </span>

            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <button
                onClick={handleAddToCart}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <FiShoppingCart />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={handleAddToWishlist}
                disabled={isSavingWishlist}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
                aria-label="Save to wishlist"
              >
                <FiHeart />
              </button>
            </div>
          </div>
        </div>
      </article>
    )
  }

  if (isRecommendation) {
    return (
      <article
        className={`group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg ${clickable ? "cursor-pointer" : ""}`}
        onClick={handleCardClick}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onKeyDown={(event) => {
          if (clickable && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault()
            handleCardClick()
          }
        }}
      >
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {clickable ? (
            <img
              src={imageSrc}
              alt=""
              className="aspect-[3/4] h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              decoding="async"
              onError={handleImageError}
            />
          ) : (
            <Link to={bookPath}>
              <img
                src={imageSrc}
                alt=""
                className="aspect-[3/4] h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
                decoding="async"
                onError={handleImageError}
              />
            </Link>
          )}
        </div>

        <div className="mt-3 flex flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex max-w-full truncate rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {book?.category || "Book"}
            </span>
            {book?.trending ? (
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-600">
                Trending
              </span>
            ) : null}
          </div>

          {clickable ? (
            <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-600">
              {book?.title}
            </h3>
          ) : (
            <Link to={bookPath}>
              <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-600">
                {book?.title}
              </h3>
            </Link>
          )}

          {book?.author && (
            <p className="mt-1 text-xs text-slate-400 truncate">{book.author}</p>
          )}

          <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500">
            {recommendationDescription || "Recommended based on similar themes and reader activity."}
          </p>

          <div className="mt-auto pt-3">
            <span className="text-lg font-semibold text-slate-950">
              ${Number(book?.newPrice || 0).toFixed(2)}
            </span>

            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <button
                onClick={handleAddToCart}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <FiShoppingCart />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={handleAddToWishlist}
                disabled={isSavingWishlist}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
                aria-label="Save to wishlist"
              >
                <FiHeart />
              </button>
            </div>
          </div>
        </div>
      </article>
    )
  }

  return (
    <MotionDiv
      whileHover={{ y: -4, boxShadow: "0 8px 30px rgba(0,0,0,0.1)" }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      className={`group h-full rounded-xl border border-gray-100 bg-white shadow-sm ${clickable ? "cursor-pointer" : ""}`}
      onClick={handleCardClick}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={(event) => {
        if (clickable && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault()
          handleCardClick()
        }
      }}
    >
      <div
        className={
          isGrid
            ? "flex h-full flex-col gap-4 p-4"
            : isCompact
              ? "flex h-full flex-col gap-4 p-4 sm:flex-row"
              : "flex h-full flex-col gap-4 p-4 sm:flex-row"
        }
      >
        <div
          className={
            isGrid
              ? "h-56 w-full border rounded-lg overflow-hidden bg-gray-50"
              : isCompact
                ? "h-40 w-full sm:h-40 sm:w-36 flex-shrink-0 border rounded-lg overflow-hidden bg-gray-50"
                : "h-52 w-full sm:h-48 sm:w-36 flex-shrink-0 border rounded-lg overflow-hidden bg-gray-50"
          }
        >
          {clickable ? (
            <img
              src={imageSrc}
              alt=""
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              loading="lazy"
              decoding="async"
              onError={handleImageError}
            />
          ) : (
            <Link to={bookPath}>
              <img
                src={imageSrc}
                alt=""
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                loading="lazy"
                decoding="async"
                onError={handleImageError}
              />
            </Link>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {clickable ? (
            <h3 className="text-lg font-semibold text-gray-900 hover:text-blue-600 mb-2 line-clamp-2">
              {book?.title}
            </h3>
          ) : (
            <Link to={bookPath}>
              <h3 className="text-lg font-semibold text-gray-900 hover:text-blue-600 mb-2 line-clamp-2">
                {book?.title}
              </h3>
            </Link>
          )}
          {book?.author && (
            <p className="text-sm text-gray-400 mb-1">{book.author}</p>
          )}
          <p className="text-sm text-gray-600 mb-4 line-clamp-2">
            {shortDescription}
          </p>
          <p className="font-medium mb-4 text-gray-900">
            ${Number(book?.newPrice || 0).toFixed(2)}
          </p>
          <div className={actionContainerClass}>
            <button
              onClick={handleAddToCart}
              className="btn-primary flex w-full items-center justify-center gap-1 px-4 text-center whitespace-nowrap"
            >
              <FiShoppingCart />
              <span>Add to Cart</span>
            </button>
            <button
              type="button"
              onClick={handleAddToWishlist}
              disabled={isSavingWishlist}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSavingWishlist ? "Saving..." : "Want to Read"}
            </button>
          </div>
        </div>
      </div>
    </MotionDiv>
  )
}

export default BookCard
