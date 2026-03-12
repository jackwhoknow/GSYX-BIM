import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-three': ['three', 'web-ifc', 'three-mesh-bvh'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: {
      // 允许访问 node_modules 中的 web-ifc wasm 文件
      allow: ['..', '../../node_modules', './node_modules'],
    },
  },
  optimizeDeps: {
    exclude: ['web-ifc'],
  },
})
