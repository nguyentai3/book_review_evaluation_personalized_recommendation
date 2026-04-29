import React, { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux';
import { useForm } from "react-hook-form"
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { getImgThumb } from '../../utils/getImgUrl';

import Swal from'sweetalert2';
import { useCreateOrderMutation } from '../../redux/features/orders/ordersApi';
import { clearCart } from '../../redux/features/cart/cartSlice';
import { createVnpayPayment } from '../../utils/vnpay';

const CheckoutPage = () => {
    const cartItems = useSelector(state => state.cart.cartItems);
    const totalPrice = cartItems
        .reduce((acc, item) => acc + Number(item.newPrice || 0) * (item.quantity || 1), 0)
        .toFixed(2);
    const itemsCount = cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    const isCartEmpty = cartItems.length === 0;
    const {  currentUser} = useAuth()
    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm()

    const [createOrder, {isLoading}] = useCreateOrderMutation();
    const navigate =  useNavigate()
    const dispatch = useDispatch()

    const [isChecked, setIsChecked] = useState(false)
    const [paymentMethod, setPaymentMethod] = useState("cod")
    const [isSubmitting, setIsSubmitting] = useState(false)
    const onSubmit = async (data) => {
        if (!currentUser?.email) {
            alert("Please login to place an order");
            return;
        }
        if (currentUser?.status === "blocked") {
            Swal.fire({
                title: "Account Restricted",
                text: currentUser.blockReason
                    ? `Your account has been restricted: ${currentUser.blockReason}. You cannot place orders.`
                    : "Your account has been restricted. You cannot place orders. Please contact support for more information.",
                icon: "error",
                confirmButtonColor: "#d33",
            });
            return;
        }
        if (isCartEmpty || Number(totalPrice) <= 0) {
            alert("Your cart is empty. Please add items before checkout.");
            return;
        }

        const newOrder = {
            name: data.name,
            email: currentUser?.email,
            address: {
                address: data.address,
                line1: data.address,
                city: data.city,
                country: data.country,
                state: data.state,
                region: data.state,
                zipcode: data.zipcode,
                postalCode: data.zipcode
        
            },
            phone: data.phone,
            items: cartItems
                .map(item => ({
                    bookId: item?._id ?? item?.id,
                    quantity: Number(item?.quantity || 1),
                    price: Number(item?.newPrice || 0),
                }))
                .filter(item => item.bookId),
            totalPrice: Number(totalPrice),
            paymentMethod,
        }
        
        try {
            setIsSubmitting(true);
            const savedOrder = await createOrder(newOrder).unwrap();
            const orderId = savedOrder?._id ?? savedOrder?.id;
            if (!orderId) {
                throw new Error("Order ID is missing");
            }

            if (paymentMethod === "vnpay") {
                try {
                    const payload = await createVnpayPayment(orderId);
                    window.location.href = payload.paymentUrl;
                    return;
                } catch (paymentError) {
                    alert(`${paymentError?.message || "Failed to start VNPay payment"}. Your order was created and remains pending. You can review it in Orders and retry payment later.`);
                    navigate("/orders");
                    return;
                }
            }

            dispatch(clearCart());

            Swal.fire({
                title: "Order Placed!",
                text: "Your order has been placed successfully.",
                icon: "success",
                confirmButtonColor: "#3085d6",
                confirmButtonText: "View Orders"
              });
            navigate("/orders")
        } catch (error) {
            console.error("Error place an order", error);
            alert(error?.message || "Failed to place an order")
        } finally {
            setIsSubmitting(false);
        }
    }

    const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
    const labelClass = "block text-sm font-medium text-slate-700 mb-1"
    const errorClass = "text-xs text-red-500 mt-1"

    if(isLoading) return <div className="flex items-center justify-center min-h-[400px]"><div className="text-slate-400">Loading...</div></div>

    return (
        <div className="mx-auto max-w-6xl px-4 py-8">
            {}
            <nav className="mb-6 flex items-center gap-2 text-sm text-slate-500">
              <Link to="/cart" className="hover:text-blue-600">Cart</Link>
              <span>/</span>
              <span className="text-slate-800 font-medium">Checkout</span>
            </nav>

            <h1 className="text-2xl font-bold text-slate-900 mb-8">Checkout</h1>

            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="grid gap-8 lg:grid-cols-3">
                {}
                <div className="lg:col-span-2 space-y-6">

                  {}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-semibold text-slate-800 mb-5 flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">1</span>
                      Shipping Information
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Full Name</label>
                        <input
                          {...register("name", { required: "Name is required" })}
                          type="text"
                          placeholder="John Doe"
                          className={inputClass}
                        />
                        {errors.name && <p className={errorClass}>{errors.name.message}</p>}
                      </div>

                      <div>
                        <label className={labelClass}>Email</label>
                        <input
                          type="email"
                          disabled
                          defaultValue={currentUser?.email}
                          className={`${inputClass} bg-slate-50 text-slate-500`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Phone</label>
                        <input
                          {...register("phone", { required: "Phone is required" })}
                          type="tel"
                          placeholder="+1 (555) 123-4567"
                          className={inputClass}
                        />
                        {errors.phone && <p className={errorClass}>{errors.phone.message}</p>}
                      </div>

                      <div className="sm:col-span-2">
                        <label className={labelClass}>Street Address</label>
                        <input
                          {...register("address", { required: "Address is required" })}
                          type="text"
                          placeholder="123 Main St, Apt 4B"
                          className={inputClass}
                        />
                        {errors.address && <p className={errorClass}>{errors.address.message}</p>}
                      </div>

                      <div>
                        <label className={labelClass}>City</label>
                        <input
                          {...register("city", { required: "City is required" })}
                          type="text"
                          placeholder="New York"
                          className={inputClass}
                        />
                        {errors.city && <p className={errorClass}>{errors.city.message}</p>}
                      </div>

                      <div>
                        <label className={labelClass}>State / Province</label>
                        <input
                          {...register("state", { required: "State is required" })}
                          type="text"
                          placeholder="NY"
                          className={inputClass}
                        />
                        {errors.state && <p className={errorClass}>{errors.state.message}</p>}
                      </div>

                      <div>
                        <label className={labelClass}>Country</label>
                        <input
                          {...register("country", { required: "Country is required" })}
                          type="text"
                          placeholder="United States"
                          className={inputClass}
                        />
                        {errors.country && <p className={errorClass}>{errors.country.message}</p>}
                      </div>

                      <div>
                        <label className={labelClass}>Zip Code</label>
                        <input
                          {...register("zipcode", { required: "Zip code is required" })}
                          type="text"
                          placeholder="10001"
                          className={inputClass}
                        />
                        {errors.zipcode && <p className={errorClass}>{errors.zipcode.message}</p>}
                      </div>
                    </div>
                  </div>

                  {}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-semibold text-slate-800 mb-5 flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">2</span>
                      Payment Method
                    </h2>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-4 transition ${
                          paymentMethod === "cod"
                            ? "border-blue-500 bg-blue-50"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="cod"
                          checked={paymentMethod === "cod"}
                          onChange={() => setPaymentMethod("cod")}
                          className="accent-blue-600"
                        />
                        <div>
                          <p className="font-semibold text-slate-800">Cash On Delivery</p>
                          <p className="text-xs text-slate-500">Pay when you receive</p>
                        </div>
                      </label>

                      <label
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-4 transition ${
                          paymentMethod === "vnpay"
                            ? "border-blue-500 bg-blue-50"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value="vnpay"
                          checked={paymentMethod === "vnpay"}
                          onChange={() => setPaymentMethod("vnpay")}
                          className="accent-blue-600"
                        />
                        <div>
                          <p className="font-semibold text-slate-800">VNPay</p>
                          <p className="text-xs text-slate-500">Pay online via VNPay</p>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                {}
                <div className="lg:col-span-1">
                  <div className="sticky top-8 rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-6 py-4">
                      <h2 className="text-lg font-semibold text-slate-800">Order Summary</h2>
                    </div>

                    {}
                    <div className="max-h-80 overflow-y-auto px-6 py-4">
                      {isCartEmpty ? (
                        <div className="py-8 text-center">
                          <p className="text-slate-400 mb-3">Your cart is empty</p>
                          <Link to="/" className="text-sm font-medium text-blue-600 hover:underline">Continue shopping</Link>
                        </div>
                      ) : (
                        <ul className="space-y-4">
                          {cartItems.map((item) => {
                            const itemId = item?.id ?? item?._id;
                            return (
                              <li key={itemId} className="flex gap-3">
                                <img
                                  src={getImgThumb(item.coverImage)}
                                  alt=""
                                  className="h-16 w-12 rounded border border-slate-200 object-cover flex-shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-slate-800 line-clamp-1">{item.title}</p>
                                  <p className="text-xs text-slate-400">Qty: {item.quantity || 1}</p>
                                </div>
                                <p className="text-sm font-semibold text-slate-800 whitespace-nowrap">
                                  ${(Number(item.newPrice || 0) * (item.quantity || 1)).toFixed(2)}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {}
                    <div className="border-t border-slate-100 px-6 py-4 space-y-2">
                      <div className="flex justify-between text-sm text-slate-600">
                        <span>Subtotal ({itemsCount} items)</span>
                        <span>${totalPrice}</span>
                      </div>
                      <div className="flex justify-between text-sm text-slate-600">
                        <span>Shipping</span>
                        <span className="text-green-600 font-medium">Free</span>
                      </div>
                      <div className="border-t border-slate-100 pt-3 flex justify-between">
                        <span className="text-base font-bold text-slate-900">Total</span>
                        <span className="text-base font-bold text-slate-900">${totalPrice}</span>
                      </div>
                    </div>

                    {}
                    <div className="border-t border-slate-100 px-6 py-4 space-y-4">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          onChange={(e) => setIsChecked(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 accent-blue-600"
                        />
                        <span className="text-xs text-slate-500 leading-relaxed">
                          I agree to the <Link to="#" className="text-blue-600 underline underline-offset-1">Terms & Conditions</Link> and <Link to="#" className="text-blue-600 underline underline-offset-1">Shopping Policy</Link>.
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={!isChecked || isSubmitting || isCartEmpty}
                        className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isSubmitting ? "Processing..." : `Place Order — $${totalPrice}`}
                      </button>

                      <Link to="/cart" className="block text-center text-xs text-slate-500 hover:text-blue-600">
                        &larr; Back to cart
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </form>
        </div>
    )
}

export default CheckoutPage
