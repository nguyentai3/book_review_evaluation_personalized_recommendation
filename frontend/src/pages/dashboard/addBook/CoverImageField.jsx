import React, { useRef, useState } from "react";
import { useUploadBookCoverMutation } from "../../../redux/features/books/booksApi";
import { getImgPlaceholder, getImgUrl } from "../../../utils/getImgUrl";

const CoverImageField = ({
  register,
  setValue,
  value,
  onValueChange,
  required = true,
}) => {
  const fileInputRef = useRef(null);
  const [uploadFeedback, setUploadFeedback] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadBookCover, { isLoading }] = useUploadBookCoverMutation();

  const currentValue = String(value || "").trim();
  const hasManagedCloudinaryImage = currentValue.includes("res.cloudinary.com");

  const handleChooseFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadFeedback("");
    setUploadError("");

    try {
      const response = await uploadBookCover(file).unwrap();
      const uploadedUrl = String(response?.url || "").trim();

      if (!uploadedUrl) {
        throw new Error("Upload succeeded but no image URL was returned.");
      }

      setValue("coverImage", uploadedUrl, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      onValueChange?.(uploadedUrl);
      setUploadFeedback("Image uploaded. The final URL is now stored in the form.");
    } catch (error) {
      const message =
        error?.data?.message ||
        error?.message ||
        "Failed to upload image. Please try again.";
      setUploadError(message);
    } finally {
      event.target.value = "";
    }
  };

  return (
    <div className="mb-4">
      <input
        type="hidden"
        {...register("coverImage", {
          required: required ? "Please upload a cover image." : false,
        })}
      />
      <label className="block text-sm font-semibold text-gray-700 mb-2">Cover Image</label>
      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="flex-1">
            <input
              type="text"
              value={currentValue}
              readOnly
              placeholder="Upload an image to generate the final Cloudinary URL"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-slate-600"
            />
            <p className="mt-2 text-xs text-slate-500">
              {hasManagedCloudinaryImage
                ? "This cover is already managed on Cloudinary."
                : currentValue
                  ? "Legacy image detected. Upload a replacement to move this book onto the Cloudinary-only flow."
                  : "Manual URL entry is disabled. Upload once, then the final Cloudinary URL is stored in the form."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleChooseFile}
            disabled={isLoading}
            className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? "Uploading..." : currentValue ? "Replace Image" : "Upload Image"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <img
            src={currentValue ? getImgUrl(currentValue) : getImgPlaceholder()}
            alt="Book cover preview"
            className="h-24 w-[4.5rem] rounded-md border border-slate-200 object-cover"
            loading="lazy"
            decoding="async"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.src = getImgPlaceholder();
            }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-700">Preview</p>
            <p className="mt-2 break-all text-xs text-slate-500">
              {currentValue || "Upload a file to preview it here."}
            </p>
            {uploadFeedback ? (
              <p className="mt-2 text-xs font-medium text-emerald-600">{uploadFeedback}</p>
            ) : null}
            {uploadError ? (
              <p className="mt-2 text-xs font-medium text-red-600">{uploadError}</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CoverImageField;
