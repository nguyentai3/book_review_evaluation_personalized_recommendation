import getBaseUrl from "./baseURL";

export const getAuthToken = async () => {
  const token = localStorage.getItem("token");
  if (!token) {
    throw new Error("Authentication required");
  }
  return token;
};

export const fetchWithAuth = async (path, options = {}) => {
  const token = await getAuthToken();
  const headers = new Headers(options.headers || {});

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Authorization", `Bearer ${token}`);

  // neu path la URL day du thi giu nguyen, con khong thi prepend baseURL
  const url = path.startsWith("http") ? path : `${getBaseUrl()}${path}`;
  return fetch(url, {
    ...options,
    headers,
    credentials: options.credentials || "include",
  });
};
