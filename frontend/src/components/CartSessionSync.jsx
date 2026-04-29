import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/useAuth";
import { replaceCart } from "../redux/features/cart/cartSlice";
import {
  clearCartState,
  GUEST_CART_OWNER,
  getCartOwnerKey,
  loadCartState,
  mergeCartStates,
  saveCartState,
} from "../redux/features/cart/cartStorage";

const CartSessionSync = () => {
  const { currentUser, loading } = useAuth();
  const dispatch = useDispatch();
  const cartItems = useSelector((state) => state.cart.cartItems);
  const ownerKey = getCartOwnerKey(currentUser);
  const previousOwnerRef = useRef(GUEST_CART_OWNER);
  const isHydratingRef = useRef(false);

  useEffect(() => {
    if (loading) return;

    const previousOwner = previousOwnerRef.current;
    if (previousOwner === ownerKey) return;

    let nextState = loadCartState(ownerKey);

    if (previousOwner === GUEST_CART_OWNER && ownerKey !== GUEST_CART_OWNER) {
      const guestState = loadCartState(GUEST_CART_OWNER);
      nextState = mergeCartStates(nextState, guestState);
      saveCartState(ownerKey, nextState);
      clearCartState(GUEST_CART_OWNER);
    }

    isHydratingRef.current = true;
    previousOwnerRef.current = ownerKey;
    dispatch(replaceCart(nextState.cartItems));
  }, [dispatch, loading, ownerKey]);

  useEffect(() => {
    if (loading) return;

    if (isHydratingRef.current) {
      isHydratingRef.current = false;
      return;
    }

    saveCartState(ownerKey, { cartItems });
    previousOwnerRef.current = ownerKey;
  }, [cartItems, loading, ownerKey]);

  return null;
};

export default CartSessionSync;
