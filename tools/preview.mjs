// Preview the same layout as Pages with the local signaling service.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rooms, ROUTE } from '../game/tools/rooms.mjs';

const requireGame = createRequire(new URL('../game/package.json', import.meta.url));
const { preview } = await import(pathToFileURL(requireGame.resolve('vite')).href);
const outDir = fileURLToPath(new URL('../_site/', import.meta.url));
const serve = rooms();
export const server = await preview({
  root: fileURLToPath(new URL('../website/', import.meta.url)), configFile: false, appType: 'mpa', build: {outDir},
  preview: { host:'127.0.0.1', port:Number(process.env.PORT || 5190), strictPort:true, open:false },
  plugins: [{
    name:'noname-soccer-local',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/play' + ROUTE) return next();
        req.url = ROUTE;
        return serve(req, res, next);
      });
    },
  }],
});
server.printUrls();
