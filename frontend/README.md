# FindReads — Frontend

React + Vite single-page application for the FindReads bookstore.

See the project root [`README.md`](../README.md) for full installation instructions.

## Quick Start

```bash
npm install
cp .env.example .env.local   # or create .env.local manually
npm run dev
```

## Environment

Create `.env.local`:
```env
VITE_API_BASE_URL=http://localhost:5001
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server (default: http://localhost:5173) |
| `npm run build` | Build production bundle to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint |

## Tech Stack

- React 19, Vite 7
- Redux Toolkit + RTK Query for state & API caching
- React Router v7
- TailwindCSS 4
- Framer Motion, Chart.js, SweetAlert2, Swiper
- Socket.IO client (real-time order status)

## Folder Structure

```
src/
├── components/          # Navbar, Footer, Login, Register, ErrorBoundary...
├── pages/
│   ├── home/            # Banner, TopSellers, FreshArrivals, Recommended
│   ├── books/           # SingleBook, CartPage, CheckoutPage, OrderPage
│   ├── dashboard/       # Admin dashboard pages
│   ├── search/          # Search page
│   ├── profile/         # User profile
│   └── payment/         # VNPay return handler
├── redux/
│   ├── store.js
│   └── features/        # books, cart, orders, users, wishlist, categories
├── routers/             # Route guards (Private, Admin, Guest)
├── context/             # AuthContext
└── utils/               # baseURL, authFetch, getImgUrl, vnpay helpers
```
