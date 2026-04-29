import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { RouterProvider } from 'react-router-dom'
import router from './routers/router.jsx'

import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/integration/react'
import { store, persistor } from './redux/store.js'
import { AuthProvider } from './context/AuthContext.jsx'
import CartSessionSync from './components/CartSessionSync.jsx'

createRoot(document.getElementById('root')).render(
  <AuthProvider>
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <CartSessionSync />
        <RouterProvider router={router} />
      </PersistGate>
    </Provider>
  </AuthProvider>,
)
