import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, ApiError, clearToken, getToken, TOKEN_KEY } from "./apiClient";
import { AuthContext, type AuthUser } from "./authContext";

const USER_KEY = "hedraios.user";

function readUser(): AuthUser | null {
    try {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
        return null;
    }
}

function writeUser(user: AuthUser | null): void {
    if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
        localStorage.removeItem(USER_KEY);
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(() => (getToken() ? readUser() : null));
    const [loading, setLoading] = useState(() => !!getToken() && readUser() === null);

    const refresh = useCallback(async () => {
        if (!getToken()) {
            writeUser(null);
            setUser(null);
            setLoading(false);
            return;
        }

        try {
            const me = await api<AuthUser>("/user");
            writeUser(me);
            setUser(me);
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                clearToken();
                writeUser(null);
                setUser(null);
            }
            // Any other failure (offline, 500) keeps the cached user.
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Checks the login on open. Lint rule silenced below on purpose.
        // oxlint-disable-next-line react/set-state-in-effect
        void refresh();

        function onStorage(event: StorageEvent) {
            if (event.key === TOKEN_KEY) {
                void refresh();
            }
        }

        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, [refresh]);

    return (
        <AuthContext.Provider value={{ user, loading, refresh }}>{children}</AuthContext.Provider>
    );
}
