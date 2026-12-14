import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { blockPublicDemoLogin, createAuthLimiter } from '../../src/middleware/auth-rate-limit.js';

function makeApp(clock) {
  const app = express();
  app.use(express.json());
  app.post('/login', createAuthLimiter({ max: 5, now: () => clock.value }), blockPublicDemoLogin, (_req, res) => res.status(401).end());
  return app;
}
const publicClient = (ip) => ({ 'X-Madkastellet-Port': '8081', 'X-Madkastellet-Client': ip });

describe('autentifikationsbeskyttelse', () => {
  it('begrænser fem forsøg pr. klient, isolerer klienter og åbner igen efter 15 minutter', async () => {
    const clock = { value: 1000 }; const app = makeApp(clock);
    for (let i = 0; i < 5; i++) expect((await request(app).post('/login').set(publicClient('203.0.113.1'))).status).toBe(401);
    const limited = await request(app).post('/login').set(publicClient('203.0.113.1'));
    expect(limited.status).toBe(429); expect(limited.headers['retry-after']).toBe('900');
    expect((await request(app).post('/login').set(publicClient('203.0.113.2'))).status).toBe(401);
    clock.value += 900001;
    expect((await request(app).post('/login').set(publicClient('203.0.113.1'))).status).toBe(401);
  });
  it('afviser ugyldig tunnelidentitet og ignorerer X-Forwarded-For', async () => {
    const app = makeApp({ value: 0 });
    expect((await request(app).post('/login').set(publicClient('invalid')).set('X-Forwarded-For', '203.0.113.1')).status).toBe(403);
    for (let i = 0; i < 5; i++) await request(app).post('/login').set('X-Forwarded-For', `203.0.113.${i + 1}`);
    expect((await request(app).post('/login').set('X-Forwarded-For', '203.0.113.99')).status).toBe(429);
  });
  it('afviser demokonto gennem tunnel og tillader lokal loginbehandling', async () => {
    const app = makeApp({ value: 0 }); const body = { email: 'ADMIN@DEMO.LOCAL' };
    expect((await request(app).post('/login').set(publicClient('203.0.113.1')).send(body)).status).toBe(403);
    expect((await request(app).post('/login').set('X-Madkastellet-Port', '8080').send(body)).status).toBe(401);
    expect((await request(app).post('/login').set(publicClient('203.0.113.2')).send({ email: 'guest@example.test' })).status).toBe(401);
  });
});
