import { createContext } from "react";

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    email_verified_at: string | null;
}

export interface AuthContextValue {
    user: AuthUser | null;
    loading: boolean;
    refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue>({
    user: null,
    loading: true,
    refresh: async () => {},
});
