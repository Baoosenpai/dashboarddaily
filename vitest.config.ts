import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      // Next resolves this marker to an empty module on the server.
      'server-only': 'next/dist/compiled/server-only/empty.js',
      '@': path.resolve(__dirname, './src'),
    },
  },
});
