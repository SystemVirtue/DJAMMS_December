import express from 'express';
import path from 'path';
import cors from 'cors';
import { app as electronApp } from 'electron';

export function createExpressServer() {
  const app = express();
  app.use(cors());

  const staticPath = electronApp.isPackaged
    ? path.join(process.resourcesPath, 'app', 'renderer', 'dist')
    : path.join(__dirname, '../../renderer/dist');

  app.use('/admin', express.static(staticPath));

  app.get('/admin/*', (_req, res) => {
    res.sendFile(path.join(staticPath, 'index.html'));
  });

  const port = process.env.DJAMMS_ADMIN_PORT ? Number(process.env.DJAMMS_ADMIN_PORT) : 3000;
  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`Admin UI available at http://localhost:${port}/admin`);
  });
}

