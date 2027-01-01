import { defineConfig } from 'vite'

export default defineConfig({
    resolve: {
        // noa-engine (linked from ../noa) has its own copy of Babylon installed,
        // so force a single copy of @babylonjs/core in the bundle
        dedupe: ['@babylonjs/core'],
    },
    server: {
        host: '127.0.0.1',
        port: 5173,
    },
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 3000,
    },
})
