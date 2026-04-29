export const parseJwtPayload = (token) => {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    return JSON.parse(json);
  } catch {
    return null;
  }
};

export const hasValidAdminToken = (token) => {
  const payload = parseJwtPayload(token);
  if (!payload) return false;

  const role = String(payload.role || "").toLowerCase();
  if (role !== "admin") return false;

  if (payload.exp) {
    const expiryMs = Number(payload.exp) * 1000;
    if (!Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
      return false;
    }
  }

  return true;
};

export const getAdminToken = () => localStorage.getItem("adminToken");

export const setAdminToken = (token) => {
  if (token) {
    localStorage.setItem("adminToken", token);
  }
};

export const clearAdminToken = () => {
  localStorage.removeItem("adminToken");
};
