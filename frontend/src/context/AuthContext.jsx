import { useCallback, useEffect, useState } from "react";
import getBaseUrl from "../utils/baseURL";
import { parseJwtPayload } from "../utils/adminAuth";
import AuthContext from "./auth-context";

export const AuthProvider = ({children}) => {
    const [currentUser, setCurrentUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const baseUrl = getBaseUrl();

    useEffect(() => {
        const token = localStorage.getItem("token");
        const stored = localStorage.getItem("auth:user");
        if (token && stored) {
            const payload = parseJwtPayload(token);
            if ((payload?.role && payload.role !== "user") || (payload?.exp && payload.exp * 1000 <= Date.now())) {
                localStorage.removeItem("token");
                localStorage.removeItem("auth:user");
            } else {
                try {
                    setCurrentUser(JSON.parse(stored));
                } catch {
                    localStorage.removeItem("token");
                    localStorage.removeItem("auth:user");
                }
            }
        }
        setLoading(false);
    }, []);

    const syncUser = useCallback(async (token) => {
        try {
            const response = await fetch(`${baseUrl}/api/users/sync`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({}),
            });

            if (response.ok) {
                const data = await response.json();
                if (data?.user?.status === "blocked") {
                    const stored = JSON.parse(localStorage.getItem("auth:user") || "{}");
                    const updated = {
                        ...stored,
                        status: "blocked",
                        blockReason: data.user.blockReason || null,
                        blockedAt: data.user.blockedAt || null,
                    };
                    localStorage.setItem("auth:user", JSON.stringify(updated));
                    setCurrentUser(updated);
                }
            } else if (response.status === 403) {
                localStorage.removeItem("token");
                localStorage.removeItem("auth:user");
                setCurrentUser(null);
                console.warn("User is blocked.");
            }
        } catch (error) {
            console.error("Failed to sync user", error);
        }
    }, [baseUrl]);

    const registerUser = async (name, email, password) => {
        const response = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password }),
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || "Registration failed");
        }
        localStorage.setItem("token", data.token);
        const user = { ...data.user, email: data.user.email };
        localStorage.setItem("auth:user", JSON.stringify(user));
        setCurrentUser(user);
        syncUser(data.token);
        return data;
    };

    const loginUser = async (email, password) => {
        const response = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || "Login failed");
        }
        localStorage.setItem("token", data.token);
        const user = {
            ...data.user,
            email: data.user.email,
            status: data.user.status || "active",
            blockReason: data.user.blockReason || null,
            blockedAt: data.user.blockedAt || null,
        };
        localStorage.setItem("auth:user", JSON.stringify(user));
        setCurrentUser(user);
        syncUser(data.token);
        return data;
    };

    const logout = async () => {
        localStorage.removeItem("token");
        localStorage.removeItem("auth:user");
        setCurrentUser(null);
    };

    const updateCurrentUser = (user) => {
        if (!user) {
            localStorage.removeItem("auth:user");
            setCurrentUser(null);
            return;
        }

        localStorage.setItem("auth:user", JSON.stringify(user));
        setCurrentUser(user);
    };

    const value = {
        currentUser,
        loading,
        registerUser,
        loginUser,
        logout,
        updateCurrentUser,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};
