# FindReads: A Full-Stack Online Bookstore for Book Review, Evaluation and Personalized Recommendation

**Author:** Nguyen Tan Tai
**Student ID (UWE):** 25066008
**Student ID (IU):** ITITWE19023

---

## 1. Introduction

FindReads is a full-stack web application that simulates an online bookstore where users can browse, review and purchase books. The system integrates a **personalized recommendation engine** combining **content-based filtering (TF-IDF + Cosine Similarity)** and **collaborative filtering (Generalized Jaccard with time-decay)**, blended in a **hybrid model** to suggest books for both authenticated and guest users.

The platform also includes a full e-commerce flow: cart, checkout, VNPay sandbox payment, order tracking, review & rating, and an admin dashboard for managing books, users, orders, categories, reviews and recommender evaluation.

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, Redux Toolkit + RTK Query, React Router v7, TailwindCSS 4, Framer Motion, Chart.js, SweetAlert2 |
| Backend | Node.js, Express 5, MySQL 2 (promise), JWT, bcrypt, Helmet, CORS, express-rate-limit, Multer, Socket.IO |
| Database | MySQL 8.x |
| Image Storage | Cloudinary |
| Payment | VNPay Sandbox |
| Recommender | Custom TF-IDF + Collaborative Filtering + Hybrid Blend |

## 3. System Requirements

- **Node.js** ≥ 18.x
- **MySQL** ≥ 8.x (or MAMP / XAMPP / WAMP)
- **npm** ≥ 9.x
- (Optional) **Cloudinary** account for book cover uploads
- (Optional) **VNPay Sandbox** account for payment testing

## 4. Project Structure

```
.
├── backend/                  # Express REST API
│   ├── src/
│   │   ├── admin/            # Admin authentication
│   │   ├── books/            # Book CRUD
│   │   ├── cart/             # Shopping cart
│   │   ├── categories/       # Category management
│   │   ├── config/           # Cloudinary config
│   │   ├── middleware/       # Auth, validation, error handlers
│   │   ├── orders/           # Orders + admin order tools
│   │   ├── payments/         # VNPay integration
│   │   ├── recommender/      # TF-IDF, Collaborative, Hybrid engine
│   │   ├── reviews/          # Reviews & ratings
│   │   ├── stats/            # Admin dashboard statistics
│   │   ├── uploads/          # Image upload handlers
│   │   ├── users/            # User management
│   │   └── utils/            # Shared utilities
│   ├── scripts/              # Migrate, seed, audit, evaluator scripts
│   ├── schema.sql            # MySQL schema
│   ├── index.js              # Server entry
│   └── package.json
├── frontend/                 # React SPA
│   ├── src/
│   │   ├── components/       # Reusable components (Navbar, Footer, Login...)
│   │   ├── pages/            # Routes (Home, Books, Cart, Checkout, Dashboard...)
│   │   ├── redux/            # Redux store + RTK Query slices
│   │   ├── routers/          # Route guards (Private, Admin, Guest)
│   │   ├── context/          # Auth context
│   │   └── utils/            # API base URL, helpers
│   └── package.json
└── README.md
```

## 5. Installation & Setup

### 5.1. Clone the repository
```bash
git clone https://github.com/nguyentai3/book-review-evaluation-personalized-recommendation.git
cd book-review-evaluation-personalized-recommendation
```

### 5.2. Database setup

1. Start MySQL (or MAMP / XAMPP).
2. Create the database (the schema file will create it automatically):
   ```bash
   mysql -u root -p < backend/schema.sql
   ```
   - **MAMP users**: use the bundled MySQL binary instead:
     ```bash
     /Applications/MAMP/Library/bin/mysql -u root -proot < backend/schema.sql
     ```
     (default MAMP port is `8889`, default password is `root` — update `backend/.env` accordingly)
   - **XAMPP users (Windows)**: open phpMyAdmin → Import → choose `backend/schema.sql`.

   Alternatively, you can skip running `schema.sql` manually and let `npm run migrate` create the tables (database `BookReview` must exist first; create it via:
   `CREATE DATABASE BookReview;`).

### 5.3. Backend setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with your local values:
```env
PORT=5001
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=your-mysql-password
DB_NAME=BookReview
JWT_SECRET_KEY=your-strong-secret
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin@123
CLIENT_URL=http://localhost:5173
BACKEND_URL=http://localhost:5001

# Cloudinary (optional, required for book cover upload)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret

# VNPay Sandbox
VNPAY_TMN_CODE=your-vnpay-tmn-code
VNPAY_SECURE_SECRET=your-vnpay-secret
```

Run the migration & seed scripts:
```bash
npm run migrate            # Create / update all tables
npm run create-admin       # Create admin account
npm run seed-books         # Seed sample books
npm run seed-orders        # Seed sample orders
npm run seed:test-users    # Seed sample users
```

Start the backend (default: `http://localhost:5001`):
```bash
npm run dev
```

### 5.4. Frontend setup

Open a new terminal:
```bash
cd frontend
npm install
cp .env.example .env.local
```

The default `.env.local` already points to `http://localhost:5001`. Edit it only if your backend runs on a different host/port.

Start the frontend (default: `http://localhost:5173`):
```bash
npm run dev
```

## 6. Default Accounts

| Role | Username / Email | Password |
|---|---|---|
| Admin | as configured in `ADMIN_USERNAME` | as configured in `ADMIN_PASSWORD` |
| Test users | seeded by `seed:test-users` | see `backend/scripts/create-test-users.js` |

## 7. Available Scripts (Backend)

| Command | Description |
|---|---|
| `npm run dev` | Start backend with nodemon |
| `npm start` | Start backend in production mode |
| `npm run migrate` | Create / update database schema |
| `npm run create-admin` | Create admin account |
| `npm run reset-admin` | Reset admin password |
| `npm run seed-books` | Seed sample books |
| `npm run seed-orders` | Seed sample orders |
| `npm run seed-all` | Seed books + orders |
| `npm run seed:test-users` | Seed test user accounts |
| `npm run seed:hybrid-demo` | Seed users for hybrid recommender demo |
| `npm run smoke:critical` | Run smoke tests on critical flows |
| `npm run check:recommender` | Sanity check on recommender output |

## 8. Recommendation Engine

The hybrid recommender combines four signals:

| Signal | Weight (default) | Source |
|---|---|---|
| Content (TF-IDF + Cosine) | 55% | Book title, description, category, author |
| Rating boost | 20% | Average review score |
| Review popularity | 10% | Number of published reviews |
| Order popularity | 15% | Total orders placed |

For authenticated users, an additional **user-affinity layer** is blended on top:
- 70% item-to-item score + 30% user affinity
- User affinity is built from category preference (40%), author preference (30%), and collaborative co-occurrence (30%)
- Collaborative filtering uses Generalized Jaccard with **90-day half-life time decay**, weighting orders (1.0) higher than wishlist items (0.5)

All weights are configurable through environment variables (`RECOMMENDER_*`).

## 9. Key Features

- User registration / login with JWT
- Browse books by category, search by title/author
- Personalized recommendations on Home and Single Book pages
- Shopping cart synchronized between guest & logged-in sessions
- Checkout with VNPay sandbox payment
- Order tracking with real-time status updates (Socket.IO)
- Book reviews with ratings and admin moderation
- Wishlist
- Admin dashboard:
  - Book / category / user / order / review CRUD
  - Revenue chart, review analytics
  - Recommender evaluation (precision, recall, MAP)

## 10. Notes

- Image uploads default to local `backend/uploads/` if Cloudinary is not configured.
- VNPay must be configured with a sandbox account; production secrets must never be committed.
- The included `.env.example` contains placeholder values from the public VNPay sandbox documentation; replace them before deploying.

## 11. License

Academic project. For coursework submission only.
