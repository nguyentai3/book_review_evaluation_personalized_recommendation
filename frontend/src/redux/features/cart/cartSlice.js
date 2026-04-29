import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import Swal  from "sweetalert2";
import { fetchWithAuth } from "../../../utils/authFetch";

export const fetchCart = createAsyncThunk("cart/fetchCart", async (_, { rejectWithValue }) => {
    try {
        const response = await fetchWithAuth('/api/cart');
        if (!response.ok) throw new Error("Failed to fetch cart");
        return await response.json();
    } catch (error) {
        return rejectWithValue(error.message);
    }
});

// TODO: gop fetchCart va syncCart neu sau nay co thoi gian refactor
export const syncCart = createAsyncThunk("cart/syncCart", async (_, { getState, rejectWithValue }) => {
    try {
        const { cart } = getState();
        const response = await fetchWithAuth('/api/cart/sync', {
            method: 'POST',
            body: JSON.stringify({ items: cart.cartItems })
        });
        if (!response.ok) throw new Error("Failed to sync cart");
        return await response.json();
    } catch (error) {
        return rejectWithValue(error.message);
    }
});

const initialState = {
    cartItems: [],
    status: 'idle', 
    error: null
}

const cartSlice = createSlice({
    name: 'cart',
    initialState: initialState,
    reducers:{
        addToCart: (state, action) => {
            const payload = action.payload || {};
            const payloadId = payload._id ?? payload.id;
            if (!payloadId) return;

            const existingItem = state.cartItems.find(
                item => (item._id ?? item.id) === payloadId
            );
            if(existingItem) {
                existingItem.quantity = (existingItem.quantity || 1) + 1;
                Swal.fire({
                    position: "top-end",
                    icon: "success",
                    title: "Quantity Updated",
                    showConfirmButton: false,
                    timer: 1200
                  });
            } else {
                state.cartItems.push({ ...payload, quantity: 1 });
                Swal.fire({
                    position: "top-end",
                    icon: "success",
                    title: "Product Added to the Cart",
                    showConfirmButton: false,
                    timer: 1500
                  });
            }
        },
        incrementQty: (state, action) => {
            const payload = action.payload || {};
            const payloadId = payload._id ?? payload.id ?? payload;
            const item = state.cartItems.find(
                cartItem => (cartItem._id ?? cartItem.id) === payloadId
            );
            if (item) {
                item.quantity = (item.quantity || 1) + 1;
            }
        },
        decrementQty: (state, action) => {
            const payload = action.payload || {};
            const payloadId = payload._id ?? payload.id ?? payload;
            const item = state.cartItems.find(
                cartItem => (cartItem._id ?? cartItem.id) === payloadId
            );
            if (!item) return;
            const nextQty = (item.quantity || 1) - 1;
            if (nextQty <= 0) {
                state.cartItems = state.cartItems.filter(
                    cartItem => (cartItem._id ?? cartItem.id) !== payloadId
                );
            } else {
                item.quantity = nextQty;
            }
        },
        removeFromCart: (state, action) => {
            const payload = action.payload || {};
            const payloadId = payload._id ?? payload.id ?? payload;
            state.cartItems =  state.cartItems.filter(
                item => (item._id ?? item.id) !== payloadId
            )
        },
        replaceCart: (state, action) => {
            state.cartItems = Array.isArray(action.payload) ? action.payload : [];
        },
        clearCart: (state) => {
            state.cartItems = []
        }
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchCart.pending, (state) => {
                state.status = 'loading';
            })
            .addCase(fetchCart.fulfilled, (state, action) => {
                state.status = 'succeeded';
                state.cartItems = action.payload; 
            })
            .addCase(fetchCart.rejected, (state, action) => {
                state.status = 'failed';
                state.error = action.payload;
            });
    }
})

export const  {addToCart, incrementQty, decrementQty, removeFromCart, replaceCart, clearCart} = cartSlice.actions;
export default cartSlice.reducer;
