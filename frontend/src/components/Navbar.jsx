import { skipToken } from "@reduxjs/toolkit/query";
import { Link, useLocation } from "react-router-dom";
import { HiOutlineHeart, HiOutlineShoppingCart } from "react-icons/hi2";
import { HiOutlineUser } from "react-icons/hi";

import avatarImg from "../assets/avatar.png"
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/useAuth";
import ordersApi from "../redux/features/orders/ordersApi";
import { useGetWishlistQuery } from "../redux/features/wishlist/wishlistApi";
import wishlistApi from "../redux/features/wishlist/wishlistApi";
import NavbarSearch from "./NavbarSearch";

const navigation = [
    {name: "Profile", href:"/profile"},
    {name: "My Books", href:"/my-books"},
    {name: "Orders", href:"/orders"},
    {name: "Cart Page", href:"/cart"},
    {name: "Check Out", href:"/checkout"},
]

const Navbar = () => {

    const  [isDropdownOpen, setIsDropdownOpen] = useState(false)
    const cartItems = useSelector(state => state.cart.cartItems);
    const cartCount = cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
    const dispatch = useDispatch();
    const location = useLocation();
    const searchQuery =
      location.pathname === "/search"
        ? new URLSearchParams(location.search).get("query") || ""
        : "";
   
    const {currentUser, logout} = useAuth()
    const { data: wishlist = [] } = useGetWishlistQuery(
        currentUser ? undefined : skipToken
    );
    const userLabel = currentUser?.name || currentUser?.email || "User";
    const userName = userLabel.includes("@") ? userLabel.split("@")[0] : userLabel;
    const activeWishlist = currentUser && Array.isArray(wishlist) ? wishlist : [];
    const wishlistCount = activeWishlist.length;
    
    const handleLogOut = async () => {
        setIsDropdownOpen(false);
        dispatch(wishlistApi.util.resetApiState());
        dispatch(ordersApi.util.resetApiState());
        await logout();
    }

    useEffect(() => {
        if (!currentUser) {
            dispatch(wishlistApi.util.resetApiState());
            dispatch(ordersApi.util.resetApiState());
        }
    }, [currentUser, dispatch]);

    return (
        <header className="mx-auto max-w-screen-2xl px-5 py-5 sm:px-6">
            <nav className="flex justify-between items-center">
                {}
                <div className="flex items-center gap-4 sm:gap-6 lg:gap-10">
                    <Link
                        to="/"
                        className="shrink-0 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
                    >
                        find<span className="text-blue-600">Reads</span>
                    </Link>

                    {}
                    <NavbarSearch
                        key={`${location.pathname}:${searchQuery}`}
                        initialQuery={searchQuery}
                    />
                </div>

                {}
                <div className="relative flex items-center md:space-x-3 space-x-2">
                    <div >
                        {
                            currentUser ? <>
                            <button
                                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                                className="flex items-center gap-2 rounded-full bg-white px-2 py-1 shadow-sm ring-1 ring-slate-200 transition hover:ring-blue-200"
                            >
                                <img src={avatarImg} alt="" className={`size-8 rounded-full ${currentUser ? 'ring-2 ring-blue-500' : ''}`} />
                                <span className="hidden sm:inline text-sm font-medium text-gray-700 max-w-[140px] truncate">
                                    {userName}
                                </span>
                            </button>
                            {}
                            {
                                isDropdownOpen && (
                                    <div className="absolute right-0 mt-2 w-48 bg-white shadow-lg rounded-md z-40">
                                        <ul className="py-2">
                                            {
                                                navigation.map((item) => (
                                                    <li key={item.name} onClick={() => setIsDropdownOpen(false)}>
                                                        <Link to={item.href} className="block px-4 py-2 text-sm hover:bg-gray-100">
                                                            {item.name}
                                                        </Link>
                                                    </li>
                                                ))
                                            }
                                            <li>
                                                <button
                                                onClick={handleLogOut}
                                                className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-100">Logout</button>
                                            </li>
                                        </ul>
                                    </div>
                                )
                            }
                            </> : (
                                <Link to="/login"> <HiOutlineUser className="size-6" /></Link>
                            )
                        }
                    </div>
                    
                    <Link
                        to={currentUser ? "/my-books" : "/login"}
                        className="relative hidden rounded-full p-2 text-slate-800 transition hover:bg-white hover:shadow-sm sm:block"
                        aria-label="Wishlist"
                    >
                        <HiOutlineHeart className="size-6" />
                        {wishlistCount > 0 ? (
                            <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                                {wishlistCount}
                            </span>
                        ) : null}
                    </Link>

                    <Link to="/cart" className="flex items-center rounded-full bg-primary px-3 py-2 text-white shadow-sm transition hover:opacity-95 sm:px-5">
                        <HiOutlineShoppingCart className='size-5' />
                        <span className="text-sm font-semibold sm:ml-1">{cartCount}</span>
                        
                       
                    </Link>
                </div>
            </nav>
        </header>
    )
}

export default Navbar;
