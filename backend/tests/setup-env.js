// Fælles miljø for testene. Testdatabasen er altid en separat database (C10).
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'test-jwt-secret-0123456789';
process.env.DAILY_THEME_SECRET ??= 'test-daily-theme-secret';
process.env.PAYMENT_GATEWAY = 'fake';
process.env.NETS_WEBHOOK_AUTH ??= 'test-webhook-auth';
process.env.RUN_JOBS = 'false';
process.env.SEED_ON_START = 'false';
process.env.LOG_LEVEL ??= 'silent';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://madkastellet:madkastellet@localhost:5432/madkastellet_test';
