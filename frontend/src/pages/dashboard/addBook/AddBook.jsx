import React, { useState } from 'react'
import InputField from './InputField'
import SelectField from './SelectField'
import { useForm } from 'react-hook-form';
import { useAddBookMutation } from '../../../redux/features/books/booksApi';
import { useGetCategoriesQuery } from '../../../redux/features/categories/categoriesApi';
import Swal from 'sweetalert2';
import CoverImageField from './CoverImageField';

const AddBook = () => {
    const { register, handleSubmit, reset, setValue, watch } = useForm({
      defaultValues: {
        coverImage: '',
      },
    });
    const [addBook, {isLoading}] = useAddBookMutation()
    const { data: categoriesData = [] } = useGetCategoriesQuery()
    const [coverImagePreview, setCoverImagePreview] = useState('')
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
    const onSubmit = async (data) => {
 
        const newBookData = {
            ...data,
            coverImage: String(data.coverImage || '').trim()
        }
        try {
            await addBook(newBookData).unwrap();
            Swal.fire({
                title: "Book added",
                text: "Your book is uploaded successfully!",
                icon: "success",
              });
              reset();
              setCoverImagePreview('')
        } catch (error) {
            console.error(error);
            Swal.fire({ icon: "error", title: "Error", text: "Failed to add book. Please try again." });   
        }
      
    }
  return (
    <div className="max-w-lg   mx-auto md:p-6 p-3 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold text-gray-800 mb-4">Add New Book</h2>

      {}
      <form onSubmit={handleSubmit(onSubmit)} className=''>
        {}
        <InputField
          label="Title"
          name="title"
          placeholder="Enter book title"
          register={register}
        />

        {}
        <InputField
          label="Description"
          name="description"
          placeholder="Enter book description"
          type="textarea"
          register={register}

        />

        {}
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
            <span className="font-normal text-gray-400 ml-1">(optional fallback — used only when no local preview content is stored)</span>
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

        {}
        <InputField
          label="Author"
          name="author"
          placeholder="Enter author name"
          register={register}
        />

        {}
        <SelectField
          label="Category"
          name="category"
          options={[
            { value: '', label: 'Choose A Category' },
            ...categoriesData.map(cat => ({ value: cat.name, label: cat.name })),
          ]}
          register={register}
        />

        {}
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

        {}
        <InputField
          label="Stock"
          name="stock"
          type="number"
          placeholder="Stock quantity (default: 100)"
          register={register}
        />

        <CoverImageField
          register={register}
          setValue={setValue}
          value={coverImagePreview}
          onValueChange={setCoverImagePreview}
        />

        {}
        <button type="submit" className="w-full py-2 bg-green-500 text-white font-bold rounded-md">
         {
            isLoading ? <span className="">Adding.. </span> : <span>Add Book</span>
          }
        </button>
      </form>
    </div>
  )
}

export default AddBook
