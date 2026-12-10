// Express-appen som en fabrik med injicerbare adaptere (gateways, mail, ur og logger),
// så testene kan bruge FakeNetsGateway og et falsk ur (C8, C10, C11).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { createGatewayRouter } from './adapters/payment-gateway/GatewayRouter.js';
import { SimulatedWalletGateway } from './adapters/payment-gateway/SimulatedWalletGateway.js';
import { createAuth } from './http/auth.js';
import { errorHandler, notFoundHandler } from './http/errors.js';
import { requestId } from './http/request-id.js';
import { systemClock } from './lib/clock.js';
import { createCatalogAdminRoutes } from './modules/catalog/admin.routes.js';
import { createCatalogService } from './modules/catalog/catalog.service.js';
import { createCatalogRoutes } from './modules/catalog/routes.js';
import { createLocationAdminRoutes } from './modules/locations/admin.routes.js';
import { createLocationService } from './modules/locations/location.service.js';
import { createLocationRoutes } from './modules/locations/routes.js';
import { createLunchRoutes } from './modules/lunch/guest.routes.js';
import { createLunchService } from './modules/lunch/lunch.service.js';
import { createPaymentRoutes } from './modules/payments/payment.routes.js';
import { createPaymentService } from './modules/payments/payment.service.js';
import { createTakeawayModule } from './modules/takeaway/index.js';
import { createSimulatedRoutes } from './modules/payments/simulated.routes.js';
import { createWalletLinks } from './modules/payments/wallet-link.js';
import { createWebhookRoutes } from './modules/payments/webhook.routes.js';
import { createUserAdminRoutes } from './modules/users/admin.routes.js';
import { createAuthRoutes } from './modules/users/auth.routes.js';
import { createMeRoutes } from './modules/users/me.routes.js';
import { createUserService } from './modules/users/user.service.js';
import { createWorkEmailService } from './modules/users/work-email.service.js';

const here = dirname(fileURLToPath(import.meta.url));
const openapiDocument = parse(readFileSync(resolve(here, '../openapi.yaml'), 'utf8'));

/**
 * @param {{
 *   config: ReturnType<typeof import('./config.js').loadConfig>,
 *   db: ReturnType<typeof import('./db/index.js').createDb>,
 *   logger: import('pino').Logger,
 *   clock?: { now(): Date },
 *   gateways?: { nets?: any, fake?: any, simulated?: any },
 *   mail?: { send(mail: { to: string, subject: string, text: string }): Promise<void> },
 *   bcryptCost?: number,
 * }} deps
 */
export function createApp({
  config,
  db,
  logger,
  clock = systemClock,
  gateways = {},
  mail,
  bcryptCost,
}) {
  // Services (modulerne kalder kun hinandens services; plan.md, "Moduler og grænser")
  const auth = createAuth({ db, config });
  const locations = createLocationService({ db });
  const catalog = createCatalogService({ db, clock });
  const users = createUserService({ db, locations, auth, bcryptCost });
  const workEmail = createWorkEmailService({ db, clock, mail, config, logger });
  // Den simulerede gateway (Apple Pay og simuleret MobilePay) gemmer sin tilstand i databasen.
  const simulated = gateways.simulated ?? new SimulatedWalletGateway({ db });
  const gatewayRouter = createGatewayRouter({ config, gateways: { ...gateways, simulated } });
  const payments = createPaymentService({ db, router: gatewayRouter, clock, logger, config });
  const lunch = createLunchService({
    db,
    clock,
    config,
    locations,
    catalog,
    payments,
    gatewayRouter,
  });

  // Fase 2: takeaway registrerer sin formålshandler i betalingskernen.
  const takeawayModule = createTakeawayModule({
    db,
    clock,
    config,
    logger,
    auth,
    catalog,
    payments,
    gatewayRouter,
  });

  const services = {
    auth,
    locations,
    catalog,
    users,
    workEmail,
    gatewayRouter,
    payments,
    lunch,
    takeaway: takeawayModule.takeaway,
    takeawayJobs: takeawayModule.jobs,
    simulated,
    mail,
    clock,
  };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, uniquelocal');

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customProps: (req) => ({ requestId: req.id }),
      // Healthchecks fylder ikke loggen.
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url, headers: req.headers }),
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();

  api.get('/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', db: 'ok' });
    } catch (err) {
      res.status(503).json({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Databasen svarer ikke. Vent et øjeblik, og prøv igen.',
        requestId: _req.id,
      });
      logger.error({ err, requestId: _req.id }, 'Healthcheck: databasen svarer ikke');
    }
  });

  api.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiDocument, { customSiteTitle: 'Madkastellet API' }),
  );

  api.use(createAuthRoutes({ users }));
  api.use(createMeRoutes({ auth, users, workEmail }));
  api.use(createLocationRoutes({ locations, auth }));
  api.use(createCatalogRoutes({ catalog, auth }));
  api.use(createLunchRoutes({ lunch, auth }));
  api.use(createWebhookRoutes({ db, payments, config }));
  const walletLinks = createWalletLinks({ config, clock });
  api.use(createSimulatedRoutes({ db, auth, payments, simulated, walletLinks }));
  api.use(createPaymentRoutes({ db, auth }));
  api.use(createLocationAdminRoutes({ db, auth }));
  api.use(createCatalogAdminRoutes({ db, auth, clock }));
  api.use(createUserAdminRoutes({ db, auth }));
  for (const router of takeawayModule.routers) api.use(router);

  api.use(notFoundHandler);
  app.use('/api', api);
  app.use(errorHandler);

  return { app, services };
}
