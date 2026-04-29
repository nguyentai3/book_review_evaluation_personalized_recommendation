import React, { useEffect, useState } from 'react'
import InputField from '../addBook/InputField'
import SelectField from '../addBook/SelectField'
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router-dom';
import { useGetBookByIdQuery, useUpdateBookMutation } from '../../../redux/features/books/booksApi';
import { useGetCategoriesQuery } from '../../../redux/features/categories/categoriesApi';
import Loading from '../../../components/Loading';
import Swal from 'sweetalert2';
import CoverImageField from '../addBook/CoverImageField';

const UpdateBook = () => {
  const { id } = useParams();
  const { data: bookData, isLoading, isError, refetch } = useGetBookByIdQuery(id);
  const [updateBook, { isLoading: isUpdating }] = useUpdateBookMutation();
  const { data: categoriesData = [] } = useGetCategoriesQuery();
  const { register, handleSubmit, setValue, watch } = useForm();
  const [coverImageDraft, setCoverImageDraft] = useState(null);
  const [fetchingGbId, setFetchingGbId] = useState(false)
  const [gbStatus, setGbStatus] = useState(null)
  const autoFetchGoogleBooksId = async () => {
    const title = watch('title') || ''
    const author = watch('author') || ''
    if (!title.trim()) { setGbStatus('notitle'); return }
    setFetchingGbId(true)
    setGbStatus(null)
    try {
      const q = author.trim()
        ? `intitle:${encodeURIComponent(title)}+inauthor:${encodeURIComponent(author)}`
        : `intitle:${encodeURIComponent(title)}`
      const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=5`)
      const data = await res.json()
      const embeddable = data.items?.find(v => v.accessInfo?.embeddable === true)
      const best = embeddable || data.items?.[0]
      if (best) {
        setValue('googleBooksId', best.id)
        setGbStatus('ok')
      } else {
        setGbStatus('fail')
      }
    } catch {
      setGbStatus('fail')
    } finally {
      setFetchingGbId(false)
    }
  }
  const coverImagePreview = coverImageDraft ?? bookData?.coverImage ?? '';
  useEffect(() => {
    if (bookData) {
      setValue('title', bookData.title);
      setValue('description', bookData.description);
      setValue('previewContent', bookData.previewContent || '');
      setValue('googleBooksId', bookData.googleBooksId || '');
      setValue('author', bookData.author || '');
      setValue('category', bookData?.category);
      setValue('trending', bookData.trending);
      setValue('newPrice', bookData.newPrice);
      setValue('stock', bookData.stock ?? 0);
      setValue('coverImage', bookData.coverImage)
    }
  }, [bookData, setValue])

  const onSubmit = async (data) => {
    const currentCoverImage = String(bookData?.coverImage || '').trim();
    const nextCoverImage = String(data.coverImage || '').trim();
    const updateBookData = {
      title: data.title,
      description: data.description,
      previewContent: data.previewContent || '',
      googleBooksId: data.googleBooksId || '',
      author: data.author || '',
      category: data.category,
      trending: data.trending,
      newPrice: Number(data.newPrice),
      stock: Number(data.stock) || 0,
    };

    if (nextCoverImage && nextCoverImage !== currentCoverImage) {
      updateBookData.coverImage = nextCoverImage;
    }

    try {
      await updateBook({ id, ...updateBookData }).unwrap();
      Swal.fire({
        title: "Book Updated",
        text: "Your book is updated successfully!",
        icon: "success",
      });
      await refetch()
    } catch (error) {
      console.error("Failed to update book.", error);
      Swal.fire({ icon: "error", title: "Error", text: error?.data?.message || "Failed to update book." });
    }
  }
  if (isLoading) return <Loading />
  if (isError) return <div>Error fetching book data</div>
  return (
    <div className="max-w-lg mx-auto md:p-6 p-3 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold text-gray-800 mb-4">Update Book</h2>

      <form onSubmit={handleSubmit(onSubmit)}>
        <InputField
          label="Title"
          name="title"
          placeholder="Enter book title"
          register={register}
        />

        <InputField
          label="Description"
          name="description"
          placeholder="Enter book description"
          type="textarea"
          register={register}
        />

        <InputField
          label="Primary Preview Content (optional — this is the system's main sample reading source)"
          name="previewContent"
          placeholder="Paste the first 1-3 pages of the book here..."
          type="textarea"
          register={register}
        />

        {}
        <div className="mb-4">
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            Google Books ID
            <span className="font-normal text-gray-400 ml-1">(fallback only when no local preview content is available)</span>
          </label>
          <div className="flex gap-2">
            <input
              {...register('googleBooksId')}
              placeholder="Auto-filled, or paste manually (e.g. CAkAAAAAMAAJ)"
              className="flex-1 border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
            <button
              type="button"
              onClick={autoFetchGoogleBooksId}
              disabled={fetchingGbId}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded whitespace-nowrap disabled:opacity-50"
            >
              {fetchingGbId ? '...' : '🔍 Auto-fetch'}
            </button>
          </div>
          {gbStatus === 'ok' && <p className="text-green-600 text-xs mt-1">✓ Google Books ID found and filled in</p>}
          {gbStatus === 'fail' && <p className="text-red-500 text-xs mt-1">✗ Not found — try entering the ID manually</p>}
          {gbStatus === 'notitle' && <p className="text-yellow-600 text-xs mt-1">⚠ Enter a book title first</p>}
        </div>

        <InputField
          label="Author"
          name="author"
          placeholder="Enter author name"
          register={register}
        />

        <SelectField
          label="Category"
          name="category"
          options={[
            { value: '', label: 'Choose A Category' },
            ...categoriesData.map(cat => ({ value: cat.name, label: cat.name })),
          ]}
          register={register}
        />
        <div className="mb-4">
          <label className="inline-flex items-center">
            <input
              type="checkbox"
              {...register('trending')}
              className="rounded text-blue-600 focus:ring focus:ring-offset-2 focus:ring-blue-500"
            />
            <span className="ml-2 text-sm font-semibold text-gray-700">Trending</span>
          </label>
        </div>

        <InputField
          label="Price"
          name="newPrice"
          type="number"
          placeholder="Price"
          register={register}
        />

        <InputField
          label="Stock"
          name="stock"
          type="number"
          placeholder="Stock quantity"
          register={register}
        />

        <CoverImageField
          register={register}
          setValue={setValue}
          value={coverImagePreview}
          onValueChange={setCoverImageDraft}
        />

        <button
          type="submit"
          disabled={isUpdating}
          className="w-full py-2 bg-blue-500 text-white font-bold rounded-md disabled:opacity-60"
        >
          {isUpdating ? "Updating..." : "Update Book"}
        </button>
      </form>
    </div>
  )
}

export default UpdateBook
