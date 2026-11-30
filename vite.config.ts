import { defineConfig } from "vite"
import { resolve } from "node:path"

// Relative base so the build works on GitHub Pages and when embedded elsewhere.
// Pages: robotsim (index.html), the radio x-ray (security.html) and tutorial checkpoints (checkpoints.html).
export default defineConfig({
    base: "./",
    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, "index.html"),
                security: resolve(__dirname, "security.html"),
                checkpoints: resolve(__dirname, "checkpoints.html"),
            },
        },
    },
})
