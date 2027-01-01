import { defineConfig } from 'vite';
import gamePackage from './package.json' with { type: 'json' };
import { roomService } from './tools/rooms.mjs';
import { wireVersion } from './tools/wire.ts';
export default defineConfig({
  base: './',
  define: { 'import.meta.env.GAME_VERSION': JSON.stringify(gamePackage.version) },
  plugins: [roomService(), wireVersion()],
  // art/cache holds hundreds of thousands of files, including old test HTML copies: never watch or scan them.
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/art/cache/**'] } },
  optimizeDeps: { entries: ['index.html'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});
