import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on("error", (err, _req, res) => {
            if (!res || res.headersSent || typeof res.writeHead !== "function") return;
            res.writeHead(502, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                error:
                  "Backend API is unreachable on http://localhost:5000. Start it with `npm run dev` in server/.",
                reason: err.code || err.message,
              })
            );
          });
        },
      },
      "/ws": {
        target: "ws://localhost:5000",
        ws: true,
      },
    },
  },
});
