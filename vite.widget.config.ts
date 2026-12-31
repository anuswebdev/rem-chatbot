import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    lib: {
      entry: 'src/widget/standalone.tsx',
      name: 'RemChatWidget',
      formats: ['iife'],
      fileName: () => 'chat-widget.js',
    },
    outDir: 'dist/widget',
    emptyOutDir: true,
    cssCodeSplit: false,
  },
})
