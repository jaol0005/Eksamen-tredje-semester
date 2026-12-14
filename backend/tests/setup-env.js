process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgres://madkastellet:localtest@127.0.0.1:5432/madkastellet_test';
process.env.JWT_SECRET ??= 'test-only-jwt-secret-at-least-32-characters';
process.env.DAILY_THEME_SECRET ??= 'test-only-daily-theme-secret-at-least-32-characters';
process.env.PAYMENT_GATEWAY ??= 'fake';
