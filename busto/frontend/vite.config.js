import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "admin-entry-redirect",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.split("?")[0] === "/frontend/admin.html") {
            const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
            res.statusCode = 302;
            res.setHeader("Location", `/admin.html${query}`);
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3001" },
  },
  build: {
    rollupOptions: {
      input: { user: "index.html", admin: "admin.html" },
    },
  },
});
