import { configureStore } from '@reduxjs/toolkit'
import { persistStore, persistReducer, FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER } from 'redux-persist'
import storage from 'redux-persist/lib/storage'
import cartReducer from './features/cart/cartSlice'
import booksApi from './features/books/booksApi'
import ordersApi from './features/orders/ordersApi'
import adminOrdersApi from './features/orders/adminOrdersApi'
import usersApi from './features/users/usersApi'
import wishlistApi from './features/wishlist/wishlistApi'
import categoriesApi from './features/categories/categoriesApi'

const cartPersistConfig = {
  key: 'cart',
  storage,
}

const persistedCartReducer = persistReducer(cartPersistConfig, cartReducer)

export const store = configureStore({
  reducer: {
    cart: persistedCartReducer,
    [booksApi.reducerPath]: booksApi.reducer,
    [ordersApi.reducerPath]: ordersApi.reducer,
    [adminOrdersApi.reducerPath]: adminOrdersApi.reducer,
    [usersApi.reducerPath]: usersApi.reducer,
    [wishlistApi.reducerPath]: wishlistApi.reducer,
    [categoriesApi.reducerPath]: categoriesApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(
      booksApi.middleware,
      ordersApi.middleware,
      adminOrdersApi.middleware,
      usersApi.middleware,
      wishlistApi.middleware,
      categoriesApi.middleware
    ),
})

export const persistor = persistStore(store)
