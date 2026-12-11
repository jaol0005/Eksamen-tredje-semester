import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import pinoHttp from 'pino-http';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { errorHandler } from './lib/errors.js';
import { pingDatabase } from './db/index.js';
import userRoutes from './modules/users/routes.js';
import userAdminRoutes from './modules/users/admin.routes.js';
import catalogAdminRoutes from './modules/catalog/admin.routes.js';
import locationRoutes from './modules/locations/routes.js';
import lunchRoutes from './modules/lunch/guest.routes.js';
import takeawayRoutes from './modules/takeaway/routes.js';
import webhookRoutes from './modules/payments/webhook.routes.js';
import pendingRoutes from './modules/payments/pending.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.locals.logger = logger;
app.use(pinoHttp({ logger, redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers.x-csrf-token'] }));
app.use(helmet({ contentSecurityPolicy: config.NODE_ENV === 'development' ? false : undefined }));
app.use(express.json({ limit: '128kb' }));

app.get('/api/health', async (_request, response) => {
  try { await pingDatabase(); return response.json({ status: 'ok', db: 'ok' }); }
  catch { return response.status(503).json({ status: 'error', db: 'unavailable' }); }
});
app.get('/api/payment-config', (_request, response) => response.json({ gateway: config.PAYMENT_GATEWAY, testMode: true }));

const contractPath = path.resolve(__dirname, '../openapi.yaml');
const openapi = YAML.parse(await readFile(contractPath, 'utf8'));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { explorer: true }));
app.get('/api/openapi.json', (_request, response) => response.json(openapi));
app.use('/api/auth', userRoutes);
app.use('/api', userRoutes);
app.use('/api', userAdminRoutes);
app.use('/api', catalogAdminRoutes);
app.use('/api', locationRoutes);
app.use('/api', lunchRoutes);
app.use('/api', takeawayRoutes);
app.use('/api', webhookRoutes);
app.use('/api', pendingRoutes);
app.use((_request, _response, next) => next(Object.assign(new Error('Endpointet findes ikke.'), { status: 404, code: 'NOT_FOUND' })));
app.use(errorHandler);

export default app;
