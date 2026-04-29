export const getBookId = (book) => String(book?._id ?? book?.id ?? "").trim();

export const slugifyBookTitle = (title = "") =>
  String(title)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export const getBookPath = (book) => {
  const id = getBookId(book);
  if (!id) return "/books";

  const slug = slugifyBookTitle(book?.title);
  return slug ? `/books/${id}-${slug}` : `/books/${id}`;
};

export const parseBookIdFromRoute = (bookRef = "") => {
  const value = String(bookRef).trim();
  if (!value) return null;

  const [idPart] = value.split("-");
  const numericId = Number(idPart);

  if (Number.isFinite(numericId) && numericId > 0) {
    return String(numericId);
  }

  return value;
};
