// Express-appen: REST API under /api, Swagger UI på /api/docs, /api/health (C8, C10).
// Afhængigheder (gateway, menukilde) sprøjtes ind, så testene kan bruge test-adaptere (C8, C11).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { query } from './db/index.js';
import { logger } from './lib/logger.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { errorHandler, notFoundHandler, errors } from './middleware/errors.js';
import { PaymentService } from './modules/payments/payment.service.js';
import { webhookRoutes } from './modules/payments/webhook.routes.js';
import { fakeCheckoutRoutes } from './modules/payments/fake-checkout.routes.js';
import { userRoutes } from './modules/users/routes.js';
import { userAdminRoutes } from './modules/users/admin.routes.js';
import { locationRoutes, locationAdminRoutes } from './modules/locations/routes.js';
import { catalogRoutes, catalogAdminRoutes } from './modules/catalog/routes.js';
import { lunchModule } from './modules/lunch/index.js';
import { takeawayModule } from './modules/takeaway/index.js';
import { menuModule } from './modules/menu/index.js';
import { FakeMenuSource } from './adapters/menu-source/FakeMenuSource.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const openapiPath = path.resolve(here, '../openapi.yaml');

export function loadOpenApi() {
  return YAML.parse(fs.readFileSync(openapiPath, 'utf8'));
}

export function createApp({ cfg, gateway, menuSource = new FakeMenuSource() }) {
  const paymentService = new PaymentService({
    gateway,
    gatewayName: cfg.PAYMENT_GATEWAY,
    publicWebUrl: cfg.PUBLIC_WEB_URL,
    publicApiUrl: cfg.PUBLIC_API_URL,
    webhookAuth: cfg.NETS_WEBHOOK_AUTH,
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  if (cfg.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  }

  const api = express.Router();

  api.get('/health', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', db: 'ok' });
    } catch {
      throw errors.unavailable('Databasen svarer ikke.');
    }
  });

  const spec = loadOpenApi();
  api.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, { customSiteTitle: 'Madkastellet API' }));
  api.get('/openapi.json', (req, res) => res.json(spec));

  api.use(userRoutes());
  api.use(locationRoutes());
  api.use(catalogRoutes());
  api.use(webhookRoutes({ paymentService, webhookAuth: cfg.NETS_WEBHOOK_AUTH }));
  if (cfg.PAYMENT_GATEWAY === 'fake') api.use(fakeCheckoutRoutes({ gateway }));

  // Moduler for frokost og takeaway (fase 3 kan tilføjes på samme måde uden at ændre kernen).
  const menu = menuModule({ menuSource });
  const lunch = lunchModule({ paymentService, menuService: menu.service });
  const takeaway = takeawayModule({ paymentService });
  api.use(menu.routes);
  api.use(lunch.routes);
  api.use(takeaway.routes);

  // Admin og personale bag fælles rollekontrol: 401 uden login, 403 ved forkert rolle (FR-030).
  const admin = express.Router();
  admin.use('/admin', authenticate, requireRole('admin'));
  admin.use(locationAdminRoutes());
  admin.use(catalogAdminRoutes());
  admin.use(userAdminRoutes());
  admin.use(takeaway.adminRoutes);
  admin.use(menu.adminRoutes);
  api.use(admin);

  api.use(notFoundHandler);
  api.use(errorHandler);
  app.use('/api', api);

  return { app, paymentService, modules: { menu, lunch, takeaway } };
}
