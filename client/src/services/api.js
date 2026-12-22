import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "http://localhost:5000/api");

export const getWsBaseUrl = () => {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL.replace(/\/$/, "");
  }
  if (import.meta.env.DEV && API_BASE_URL.startsWith("/")) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}/ws`;
  }
  try {
    const parsed = new URL(API_BASE_URL, window.location.origin);
    const protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${parsed.host}/ws`;
  } catch {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}/ws`;
  }
};

export const TOKEN_KEY = "krikbuzz_token";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || "";
      if (!url.includes("/auth/login") && !url.includes("/auth/signup")) {
        localStorage.removeItem(TOKEN_KEY);
        window.dispatchEvent(new CustomEvent("krikbuzz:unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export const extractErrorMessage = (err, fallback = "Something went wrong.") => {
  if (err?.response?.data?.reason) {
    return `${err.response.data.error || "Error"}: ${err.response.data.reason}`;
  }
  if (err?.response?.data?.error) {
    return err.response.data.error;
  }
  if (err?.response?.status === 500) {
    return "Backend returned HTTP 500 without a JSON error. Ensure the backend server is running on http://localhost:5000 and check its terminal logs.";
  }
  if (err?.code === "ERR_NETWORK") {
    return "Cannot reach the backend server. Ensure it is running on http://localhost:5000.";
  }
  return err?.message || fallback;
};

export default api;
