import {createBrowserRouter} from "react-router-dom";
import App from "../App";
import Home from "../pages/home/Home";
import Login from "../components/Login";
import Register from "../components/Register";
import CartPage from "../pages/books/CartPage";
import CheckoutPage from "../pages/books/CheckoutPage";
import SingleBook from "../pages/books/SingleBook";
import PrivateRoute from "./PrivateRoute";
import OrderPage from "../pages/books/OrderPage";
import PaymentResult from "../pages/payment/PaymentResult";
import AdminRoute from "./AdminRoute";
import AdminLogin from "../components/AdminLogin";
import GuestRoute from "./GuestRoute";
import AdminGuestRoute from "./AdminGuestRoute";
import DashboardLayout from "../pages/dashboard/DashboardLayout";
import Dashboard from "../pages/dashboard/Dashboard";
import SearchPage from "../pages/search/SearchPage";
import ManageBooks from "../pages/dashboard/manageBooks/ManageBooks";
import AddBook from "../pages/dashboard/addBook/AddBook";
import UpdateBook from "../pages/dashboard/EditBook/UpdateBook";
import Reviews from "../pages/dashboard/reviews/Reviews";
import Orders from "../pages/dashboard/orders/Orders";
import Users from "../pages/dashboard/users/Users";
import MyBooks from "../pages/books/MyBooks";
import NotFound from "../pages/NotFound";
import About from "../pages/About";
import ProfilePage from "../pages/profile/ProfilePage";
import Categories from "../pages/dashboard/categories/Categories";
import Evaluations from "../pages/dashboard/evaluations/Evaluations";

const router = createBrowserRouter([
    {
      path: "/",
      element: <App/>,
      children: [
        {
            path: "/",
            element: <Home/>,
        },
        {
          path: "/orders",
          element: <PrivateRoute><OrderPage/></PrivateRoute>
        },
        {
          path: "/my-books",
          element: <PrivateRoute><MyBooks/></PrivateRoute>
        },
        {
          path: "/profile",
          element: <PrivateRoute><ProfilePage/></PrivateRoute>
        },
        {
            path: "/about",
            element: <About/>
        },
        {
          path: "/login",
          element: <GuestRoute><Login/></GuestRoute>
        },
        {
          path: "/register",
          element: <GuestRoute><Register/></GuestRoute>
        },
        {
          path: "/cart",
          element: <CartPage/>
        },
        {
          path: "/checkout",
          element: <PrivateRoute><CheckoutPage/></PrivateRoute>
        },
        {
          path: "/payment-result",
          element: <PaymentResult/>
        },
        {
          path: "/search",
          element: <SearchPage />
        },
        {
          path: "/books/:bookRef",
          element: <SingleBook/>
        },
        {
          path: "*",
          element: <NotFound />
        }
      ]
    },
    {
      path: "/admin",
      element: <AdminGuestRoute><AdminLogin/></AdminGuestRoute>
    },
    {
      path: "/dashboard",
      element: <AdminRoute>
        <DashboardLayout/>
      </AdminRoute>,
      children:[
        {
          path: "",
          element: <AdminRoute><Dashboard/></AdminRoute>
        },
        {
          path: "add-new-book",
          element: <AdminRoute>
            <AddBook/>
          </AdminRoute>
        },
        {
          path: "edit-book/:id",
          element: <AdminRoute>
            <UpdateBook/>
          </AdminRoute>
        },
        {
          path: "manage-books",
          element: <AdminRoute>
            <ManageBooks/>
          </AdminRoute>
        },
        {
          path: "reviews",
          element: <AdminRoute>
            <Reviews/>
          </AdminRoute>
        },
        {
          path: "orders",
          element: (
            <AdminRoute>
              <Orders />
            </AdminRoute>
          ),
        },
        {
          path: "users",
          element: (
            <AdminRoute>
              <Users />
            </AdminRoute>
          ),
        },
        {
          path: "categories",
          element: (
            <AdminRoute>
              <Categories />
            </AdminRoute>
          ),
        },
        {
          path: "evaluations",
          element: (
            <AdminRoute>
              <Evaluations />
            </AdminRoute>
          ),
        }
      ]
    }
  ]);

  export default router;
