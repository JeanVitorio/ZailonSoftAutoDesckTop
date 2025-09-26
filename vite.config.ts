// vite.config.ts

import { defineConfig } from 'vite'
import path from 'node:path' // Importa o módulo 'path' do Node.js
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
      },
      preload: {
        input: path.join(__dirname, 'electron/preload.ts'),
      },
      renderer: {},
    }),
    tsconfigPaths(), // Adiciona este plugin que lê as configurações do tsconfig.json
  ],
})