import axios, { type AxiosRequestConfig } from "axios";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";
export const TOKEN_KEY = "hedraios.token";

export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

export function getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
    localStorage.removeItem(TOKEN_KEY);
}

const client = axios.create({
    baseURL: `${API_URL}/api`,
    headers: { Accept: "application/json" },
});

client.interceptors.request.use((config) => {
    const token = getToken();
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    return config;
});

export async function api<T>(path: string, config: AxiosRequestConfig = {}): Promise<T> {
    try {
        const response = await client.request<T>({ url: path, ...config });

        // Axios gives "" for an empty body, can be ignored
        return response.status === 204 ? (undefined as T) : response.data;
    } catch (error) {
        if (axios.isAxiosError(error)) {
            const status = error.response?.status ?? 0;

            if (status === 401) clearToken();

            const message =
                (error.response?.data as { message?: string } | undefined)?.message ??
                error.message;

            throw new ApiError(message, status);
        }

        throw error;
    }
}
