import React, { useState } from "react";
import {
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
} from "../../../redux/features/categories/categoriesApi";
import Swal from "sweetalert2";

const Categories = () => {
  const { data: categories = [], isLoading, isError } = useGetCategoriesQuery();
  const [createCategory, { isLoading: isCreating }] = useCreateCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateCategoryMutation();
  const [deleteCategory, { isLoading: isDeleting }] = useDeleteCategoryMutation();

  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formName, setFormName] = useState("");
  const [formError, setFormError] = useState("");

  const handleOpenForm = (category = null) => {
    setEditingCategory(category);
    setFormName(category?.name || "");
    setFormError("");
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingCategory(null);
    setFormName("");
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = formName.trim();
    if (!name) {
      setFormError("Category name is required.");
      return;
    }
    try {
      if (editingCategory) {
        await updateCategory({ id: editingCategory.id, name }).unwrap();
      } else {
        await createCategory({ name }).unwrap();
      }
      handleCloseForm();
    } catch (err) {
      setFormError(err?.data?.message || "Failed to save category.");
    }
  };

  const handleDelete = async (category) => {
    if (category.bookCount > 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Cannot delete',
        text: `"${category.name}" has ${category.bookCount} book(s). Move them to another category first.`,
      });
      return;
    }
    const result = await Swal.fire({
      title: `Delete "${category.name}"?`,
      text: 'This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
    });
    if (!result.isConfirmed) return;
    try {
      await deleteCategory(category.id).unwrap();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err?.data?.message || 'Failed to delete category.' });
    }
  };

  if (isLoading) return <div>Loading categories...</div>;
  if (isError) return <div className="text-red-600">Failed to load categories.</div>;

  return (
    <section className="bg-white rounded-lg shadow p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-800">Category Management</h2>
          <p className="text-sm text-gray-500">
            {categories.length} {categories.length === 1 ? "category" : "categories"}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
          onClick={() => handleOpenForm()}
        >
          + Add Category
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-lg border border-blue-100 bg-blue-50/40 p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Category Name
              </label>
              <input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
                placeholder="e.g. Science Fiction"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={isCreating || isUpdating}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {editingCategory ? "Update" : "Create"}
              </button>
              <button
                type="button"
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100"
                onClick={handleCloseForm}
              >
                Cancel
              </button>
            </div>
          </div>
          {formError && <p className="mt-2 text-sm text-red-600">{formError}</p>}
        </form>
      )}

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-2 px-3">ID</th>
              <th className="py-2 px-3">Name</th>
              <th className="py-2 px-3">Slug</th>
              <th className="py-2 px-3">Books</th>
              <th className="py-2 px-3">Created</th>
              <th className="py-2 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((cat) => (
              <tr key={cat.id} className="border-b text-gray-700">
                <td className="py-2 px-3 font-medium">{cat.id}</td>
                <td className="py-2 px-3 font-medium">{cat.name}</td>
                <td className="py-2 px-3 text-gray-500">{cat.slug}</td>
                <td className="py-2 px-3">
                  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {cat.bookCount}
                  </span>
                </td>
                <td className="py-2 px-3">
                  {cat.createdAt ? new Date(cat.createdAt).toLocaleDateString() : "—"}
                </td>
                <td className="py-2 px-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-blue-600 hover:underline"
                      onClick={() => handleOpenForm(cat)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-rose-600 hover:underline disabled:opacity-40"
                      onClick={() => handleDelete(cat)}
                      disabled={isDeleting || cat.bookCount > 0}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {categories.length === 0 && (
              <tr>
                <td colSpan="6" className="py-6 text-center text-gray-500">
                  No categories found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default Categories;
