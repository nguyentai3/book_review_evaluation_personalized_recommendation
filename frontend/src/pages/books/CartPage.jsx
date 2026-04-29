import React from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { getImgThumb } from '../../utils/getImgUrl';
import { getBookPath } from '../../utils/bookRoutes';
import { clearCart, decrementQty, incrementQty, removeFromCart } from '../../redux/features/cart/cartSlice';

const CartPage = () => {
    const cartItems = useSelector(state => state.cart.cartItems);
    const dispatch = useDispatch()

    const totalPrice = cartItems
        .reduce((acc, item) => acc + Number(item.newPrice || 0) * (item.quantity || 1), 0)
        .toFixed(2);
    const itemsCount = cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    const isCartEmpty = cartItems.length === 0;

    const handleRemoveFromCart = (product) => dispatch(removeFromCart(product))
    const handleIncrementQty = (product) => dispatch(incrementQty(product))
    const handleDecrementQty = (product) => dispatch(decrementQty(product))
    const handleClearCart = () => dispatch(clearCart())

    return (
        <div className="mx-auto max-w-6xl px-4 py-8">
            {}
            <nav className="mb-6 flex items-center gap-2 text-sm text-slate-500">
                <Link to="/" className="hover:text-blue-600">Home</Link>
                <span>/</span>
                <span className="font-medium text-slate-800">Shopping Cart</span>
            </nav>

            {}
            <div className="mb-8 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Shopping Cart</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {itemsCount} item{itemsCount !== 1 ? 's' : ''} in your cart
                    </p>
                </div>
                {!isCartEmpty && (
                    <button
                        type="button"
                        onClick={handleClearCart}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-500 hover:bg-red-50 transition"
                    >
                        Clear Cart
                    </button>
                )}
            </div>

            {isCartEmpty ? (
                <div className="rounded-xl border border-slate-200 bg-white py-16 text-center shadow-sm">
                    <div className="text-5xl mb-4">🛒</div>
                    <p className="text-lg font-medium text-slate-700">Your cart is empty</p>
                    <p className="mt-1 text-sm text-slate-400 mb-6">Looks like you haven't added any books yet.</p>
                    <Link
                        to="/"
                        className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
                    >
                        Browse Books
                    </Link>
                </div>
            ) : (
                <div className="grid gap-8 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <div className="rounded-xl border border-slate-200 bg-white shadow-sm divide-y divide-slate-100">
                            {cartItems.map((product) => {
                                const productId = product?.id ?? product?._id;
                                const lineTotal = (Number(product?.newPrice || 0) * (product?.quantity || 1)).toFixed(2);

                                return (
                                    <div key={productId} className="flex gap-4 p-5">
                                        <Link
                                            to={productId ? getBookPath(product) : "/"}
                                            className="h-28 w-20 flex-shrink-0 overflow-hidden rounded-lg border border-slate-200"
                                        >
                                            <img
                                                alt={product?.title}
                                                src={getImgThumb(product?.coverImage)}
                                                loading="lazy"
                                                className="h-full w-full object-cover"
                                            />
                                        </Link>

                                        <div className="flex flex-1 flex-col justify-between min-w-0">
                                            <div>
                                                <Link
                                                    to={productId ? getBookPath(product) : "/"}
                                                    className="text-sm font-semibold text-slate-800 hover:text-blue-600 line-clamp-2"
                                                >
                                                    {product?.title}
                                                </Link>
                                                {product?.category && (
                                                    <p className="mt-0.5 text-xs text-slate-400 capitalize">{product.category}</p>
                                                )}
                                                <p className="mt-1 text-sm font-medium text-slate-600">
                                                    ${Number(product?.newPrice || 0).toFixed(2)}
                                                </p>
                                            </div>

                                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                                <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDecrementQty(product)}
                                                        className="flex h-8 w-8 items-center justify-center text-slate-500 hover:bg-slate-50 transition"
                                                        aria-label="Decrease quantity"
                                                    >
                                                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M5 12h14" /></svg>
                                                    </button>
                                                    <span className="flex h-8 w-10 items-center justify-center border-x border-slate-200 text-sm font-medium text-slate-700">
                                                        {product?.quantity || 1}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleIncrementQty(product)}
                                                        className="flex h-8 w-8 items-center justify-center text-slate-500 hover:bg-slate-50 transition"
                                                        aria-label="Increase quantity"
                                                    >
                                                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M12 5v14m-7-7h14" /></svg>
                                                    </button>
                                                </div>

                                                <div className="flex items-center gap-4">
                                                    <button
                                                        onClick={() => handleRemoveFromCart(product)}
                                                        type="button"
                                                        className="text-xs font-medium text-red-500 hover:text-red-600 transition"
                                                    >
                                                        Remove
                                                    </button>
                                                    <span className="text-sm font-bold text-slate-900">${lineTotal}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="mt-4">
                            <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-blue-600 transition">
                                <span>&larr;</span> Continue Shopping
                            </Link>
                        </div>
                    </div>

                    <div className="lg:col-span-1">
                        <div className="sticky top-8 rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div className="border-b border-slate-100 px-6 py-4">
                                <h2 className="text-lg font-semibold text-slate-800">Order Summary</h2>
                            </div>

                            <div className="px-6 py-4 space-y-3">
                                <div className="flex justify-between text-sm text-slate-600">
                                    <span>Subtotal ({itemsCount} items)</span>
                                    <span>${totalPrice}</span>
                                </div>
                                <div className="flex justify-between text-sm text-slate-600">
                                    <span>Shipping</span>
                                    <span className="font-medium text-green-600">Free</span>
                                </div>
                                <div className="border-t border-slate-100 pt-3 flex justify-between">
                                    <span className="text-base font-bold text-slate-900">Total</span>
                                    <span className="text-base font-bold text-slate-900">${totalPrice}</span>
                                </div>
                            </div>

                            <div className="border-t border-slate-100 px-6 py-4">
                                <Link
                                    to="/checkout"
                                    className="block w-full rounded-lg bg-blue-600 py-3 text-center text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
                                >
                                    Proceed to Checkout
                                </Link>
                                <p className="mt-3 text-center text-xs text-slate-400">
                                    Taxes calculated at checkout
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default CartPage
