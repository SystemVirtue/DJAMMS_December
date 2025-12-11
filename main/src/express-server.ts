import express from 'express';
import path from 'path';
import cors from 'cors';
import { app as electronApp } from 'electron';
import { createServer } from 'http';

export async function createExpressServer() {
  const app = express();
  app.use(cors());

  const staticPath = electronApp.isPackaged
    ? path.join(process.resourcesPath, 'app', 'renderer', 'dist')
    : path.join(__dirname, '../../renderer/dist');

  app.use('/admin', express.static(staticPath));

  app.get('/admin/*', (_req, res) => {
    res.sendFile(path.join(staticPath, 'index.html'));
  });

  const preferredPort = process.env.DJAMMS_ADMIN_PORT ? Number(process.env.DJAMMS_ADMIN_PORT) : 3000;

  const server = createServer(app);

  const start = (port: number) =>
    new Promise<number>((resolve, reject) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        reject(err);
      });
      server.listen(port, () => resolve(port));
    });

  let boundPort = preferredPort;
  try {
    boundPort = await start(preferredPort);
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code === 'EADDRINUSE') {
      boundPort = await start(0); // let OS pick a free port
    } else {
      throw err;
    }
  }

  // eslint-disable-next-line no-console
  console.log(`Admin UI available at http://localhost:${boundPort}/admin`);
  return { app, server, port: boundPort };
}

