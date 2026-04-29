import { Outlet, useLocation } from 'react-router-dom'
import './App.css'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ErrorBoundary from './components/ErrorBoundary'
import { useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { fetchCart, syncCart, clearCart } from './redux/features/cart/cartSlice'
import { useAuth } from './context/useAuth'
import { AnimatePresence, motion } from 'framer-motion'

const MotionDiv = motion.div

function App() {
  const { currentUser } = useAuth();
  const dispatch = useDispatch();
  const location = useLocation();
  const cartItems = useSelector((state) => state.cart.cartItems);
  const status = useSelector((state) => state.cart.status);
  const isInitialMount = useRef(true);
  const searchParams = new URLSearchParams(location.search);
  const paymentResultOrderId =
    location.pathname === "/payment-result" ? searchParams.get("orderId") : null;
  const shouldResetCartFromPaymentResult = Boolean(paymentResultOrderId);

  useEffect(() => {
    if (currentUser) {
      const handleSync = async () => {
        if (shouldResetCartFromPaymentResult) {
          dispatch(clearCart());
          dispatch(fetchCart());
          return;
        }

        if (cartItems.length > 0 && status === 'idle') {
          await dispatch(syncCart()).unwrap();
        }
        dispatch(fetchCart());
      };
      
      handleSync();
    } else {
      dispatch(clearCart());
    }
  }, [currentUser, dispatch, shouldResetCartFromPaymentResult]); 

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (shouldResetCartFromPaymentResult) {
      return;
    }

    if (currentUser && status === 'succeeded') {
       dispatch(syncCart());
    }
  }, [cartItems, currentUser, dispatch, shouldResetCartFromPaymentResult, status]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.search]);

  return (
    <>
    <Navbar/>
      {currentUser?.status === "blocked" && (
        <div className="bg-red-600 text-white text-center px-4 py-3 text-sm">
          <strong>Account Restricted:</strong>{" "}
          {currentUser.blockReason
            ? `Your account has been restricted. Reason: ${currentUser.blockReason}`
            : "Your account has been restricted. You can browse books but cannot place orders or write reviews."
          }
          <span className="ml-2 opacity-75">Contact support for assistance.</span>
        </div>
      )}
      <main className='min-h-screen max-w-screen-2xl mx-auto px-4 py-6 font-primary'>
        <ErrorBoundary>
          <AnimatePresence mode="wait">
            <MotionDiv
              key={location.pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              <Outlet />
            </MotionDiv>
          </AnimatePresence>
        </ErrorBoundary>
      </main>
<Footer/>
    </>
  )
}

export default App
