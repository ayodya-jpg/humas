import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const ngrokDomain =
    'demibastioned-teressa-distichously.ngrok-free.dev';

const proxyConfig = {
    '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
    },

    '/storage': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
    },
};

export default defineConfig({

    plugins: [
        react(),
    ],

    server: {

        host: '127.0.0.1',

        port: 5173,

        strictPort: true,

        allowedHosts: [
            ngrokDomain,
        ],

        proxy: proxyConfig,

    },

    preview: {

        host: '127.0.0.1',

        port: 5173,

        strictPort: true,

        allowedHosts: [
            ngrokDomain,
        ],

        proxy: proxyConfig,

    },

});