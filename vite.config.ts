import { defineConfig } from "vite"
import { resolve } from "node:path"

// Relative base so the build works on GitHub Pages and when embedded elsewhere.
// Two pages: robotsim (index.html) and the radio x-ray (security.html).
export default defineConfig({
    base: "./",
    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, "index.html"),
                security: resolve(__dirname, "security.html"),
            },
        },
    },
})
