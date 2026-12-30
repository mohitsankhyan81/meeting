import { io } from "socket.io-client";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export function createSocket(token) {
  return io(API_URL, {
    autoConnect: false,
    auth: { token },
    transports: ["websocket", "polling"],
  });
}