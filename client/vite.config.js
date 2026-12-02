import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API and the client share ../shared/policy.json, which lives outside the
// Vite root; allow the parent folder so dev imports keep working.
export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
})
