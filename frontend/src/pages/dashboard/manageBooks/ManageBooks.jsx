import React, { useState, useMemo } from 'react'
import { useDeleteBookMutation, useGetBooksQuery } from '../../../redux/features/books/booksApi';
import { Link } from 'react-router-dom';
import { getImgPlaceholder, getImgThumb } from '../../../utils/getImgUrl';
import Swal from 'sweetalert2';

const PAGE_SIZE = 20;

const ManageBooks = () => {
    const { data: books = [], refetch } = useGetBooksQuery()
    const [deleteBook] = useDeleteBookMutation()
    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState('')
    const [page, setPage] = useState(1)

    const categories = useMemo(() => {
      const set = new Set(books.map(b => b.category).filter(Boolean))
      return [...set].sort()
    }, [books])

    const filtered = useMemo(() => {
      let list = books
      if (search) {
        const q = search.toLowerCase()
        list = list.filter(b =>
          b.title?.toLowerCase().includes(q) ||
          b.author?.toLowerCase().includes(q)
        )
      }
      if (categoryFilter) {
        list = list.filter(b => b.category === categoryFilter)
      }
      return list
    }, [books, search, categoryFilter])

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const currentPage = Math.min(page, totalPages)
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

    const handleDeleteBook = async (id) => {
        const result = await Swal.fire({
            title: 'Delete this book?',
            text: 'This action cannot be undone.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ef4444',
            confirmButtonText: 'Delete',
            cancelButtonText: 'Cancel',
        });
        if (!result.isConfirmed) return;
        try {
            await deleteBook(id).unwrap();
            refetch();
        } catch (error) {
            console.error('Failed to delete book:', error.message);
            Swal.fire({ icon: 'error', title: 'Error', text: 'Failed to delete book. Please try again.' });
        }
    };

  return (
    <div className="space-y-4">
      {}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800">All Books</h2>
          <p className="text-sm text-slate-500">{filtered.length} books {search || categoryFilter ? '(filtered)' : ''}</p>
        </div>
        <Link
          to="/dashboard/add-new-book"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          + Add Book
        </Link>
      </div>

      {}
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search by title or author..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
        />
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-400 focus:outline-none"
        >
          <option value="">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="px-4 py-3 font-semibold text-slate-500 w-12">#</th>
                <th className="px-4 py-3 font-semibold text-slate-500">Book</th>
                <th className="px-4 py-3 font-semibold text-slate-500 hidden md:table-cell">Category</th>
                <th className="px-4 py-3 font-semibold text-slate-500">Price</th>
                <th className="px-4 py-3 font-semibold text-slate-500 hidden sm:table-cell">Stock</th>
                <th className="px-4 py-3 font-semibold text-slate-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((book, index) => {
                const bookId = book?.id ?? book?._id;
                return (
                  <tr key={bookId || index} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 text-slate-400 text-xs font-mono">
                      {(currentPage - 1) * PAGE_SIZE + index + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={getImgThumb(book.coverImage)}
                          alt=""
                          className="h-12 w-9 rounded border border-slate-200 object-cover flex-shrink-0"
                          loading="lazy"
                          decoding="async"
                          onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = getImgPlaceholder();
                          }}
                        />
                        <div className="min-w-0">
                          <Link to={`/dashboard/edit-book/${bookId}`} className="font-semibold text-slate-800 hover:text-blue-600 line-clamp-1">
                            {book.title}
                          </Link>
                          <p className="text-xs text-slate-400 line-clamp-1">{book.author}</p>
                          <span className="md:hidden text-xs text-slate-400">{book.category}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        {book.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-800">${Number(book.newPrice).toFixed(2)}</span>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <span className={`text-sm font-medium ${book.stock < 20 ? 'text-red-500' : 'text-slate-600'}`}>
                        {book.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/dashboard/edit-book/${bookId}`}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-blue-600"
                        >
                          Edit
                        </Link>
                        <button
                          onClick={() => handleDeleteBook(bookId)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-500 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    No books found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
            <p className="text-xs text-slate-500">
              Page {currentPage} of {totalPages}
            </p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Prev
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum
                if (totalPages <= 5) {
                  pageNum = i + 1
                } else if (currentPage <= 3) {
                  pageNum = i + 1
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i
                } else {
                  pageNum = currentPage - 2 + i
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      pageNum === currentPage
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                )
              })}
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ManageBooks
