import express from 'express';
import { isOriginAllowed } from '../domain/deployment.ts';
import { registerApiRoutes } from './routes.ts';

export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Strict origin-checked CORS policy for API endpoints (no wildcard '*' in production)
  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const requestHost = req.get('host');
    const allowed = isOriginAllowed(origin, process.env, requestHost);

    if (origin && !allowed) {
      return res.status(403).json({
        error: 'Origin not allowed by CORS policy.',
        code: 'CORS_FORBIDDEN',
      });
    }

    if (origin && allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Kasuku-Signature'
      );
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    return next();
  });

  registerApiRoutes(app);

  return app;
}
