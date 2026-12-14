/** Browser sessions are HttpOnly cookies. JavaScript intentionally never reads or stores the JWT. */
export const tokenStorage = {
  async get() { return null; },
  async set(_token: string) { throw new Error('Web-sessioner bruger HttpOnly-cookie.'); },
  async clear() { /* Server logout revokes the cookie session. */ },
};
