import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveRuntimeConfig, type AppConfig } from '../config.js';
import type { AppDatabase } from '../db/database.js';
import { listServerSettings } from '../db/serverSettings.js';
import { loadAuth } from './access.js';
import { HttpError } from './errors.js';
import { sendError } from './respond.js';
import { matchRoute, type Route } from './router.js';
import { serveApp, serveStatic } from './static.js';

type HandleDeps = {
  config: AppConfig;
  db: AppDatabase;
  routes: Route[];
};

export async function handleHttpRequest(req: IncomingMessage, res: ServerResponse, deps: HandleDeps): Promise<void> {
  const { config, db, routes } = deps;
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  let effectiveConfig = config;
  try {
    effectiveConfig = resolveRuntimeConfig(config, listServerSettings(db));
  } catch {
    // Settings table unavailable (e.g. fresh bootstrap) — env config still applies.
  }
  if (req.method === 'GET' && !url.pathname.startsWith('/api/') && serveStatic(res, config.publicDir, url.pathname)) return;
  const matched = matchRoute(routes, req.method ?? 'GET', url.pathname);
  if (!matched) {
    if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
      serveApp(res, config.publicDir);
      return;
    }
    throw new HttpError(404, 'Not found');
  }
  await matched.route.handler({
    req,
    res,
    url,
    params: matched.params,
    auth: loadAuth(db, req),
    config: effectiveConfig,
    envConfig: config,
    db,
  });
}

export { sendError };
