const CART_STORAGE_KEY = "bookstore:cart:sessions";
export const GUEST_CART_OWNER = "guest";

const normalizeCartItems = (items) => {
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => {
      const id = item?._id ?? item?.id;
      if (!id) return null;

      return {
        ...item,
        quantity: Math.max(1, Number(item?.quantity || 1)),
      };
    })
    .filter(Boolean);
};

const normalizeCartState = (state) => ({
  cartItems: normalizeCartItems(state?.cartItems),
});

const loadAllCartStates = () => {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};

    return Object.entries(parsed).reduce((acc, [ownerKey, state]) => {
      acc[ownerKey] = normalizeCartState(state);
      return acc;
    }, {});
  } catch (error) {
    console.warn("Failed to restore cart from localStorage", error);
    return {};
  }
};

const saveAllCartStates = (states) => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(states));
  } catch (error) {
    console.warn("Failed to persist cart to localStorage", error);
  }
};

export const getCartOwnerKey = (user) => {
  const key = user?.id || user?.email;
  return key ? `user:${key}` : GUEST_CART_OWNER;
};

export const loadCartState = (ownerKey = GUEST_CART_OWNER) => {
  const allStates = loadAllCartStates();
  return allStates[ownerKey] || { cartItems: [] };
};

export const saveCartState = (ownerKey = GUEST_CART_OWNER, cartState) => {
  const allStates = loadAllCartStates();
  allStates[ownerKey] = normalizeCartState(cartState);
  saveAllCartStates(allStates);
};

export const clearCartState = (ownerKey = GUEST_CART_OWNER) => {
  const allStates = loadAllCartStates();
  delete allStates[ownerKey];
  saveAllCartStates(allStates);
};

// merge gio hang guest + user khi login: cong don quantity neu trung sach
export const mergeCartStates = (...states) => {
  const itemsById = new Map();

  states.forEach((state) => {
    normalizeCartItems(state?.cartItems).forEach((item) => {
      const itemId = String(item._id ?? item.id);
      const existing = itemsById.get(itemId);
      if (existing) {
        existing.quantity += Number(item.quantity || 1);
      } else {
        itemsById.set(itemId, { ...item, quantity: Number(item.quantity || 1) });
      }
    });
  });

  return { cartItems: Array.from(itemsById.values()) };
};
