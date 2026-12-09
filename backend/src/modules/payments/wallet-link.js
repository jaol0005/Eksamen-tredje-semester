// Telefon-linket til den simulerede Apple Pay (FR-017a, C7). Linket bærer et JWT, der kun gælder
// den ene simulerede betaling i 15 minutter. Det har aud = 'simulated-wallet' og intet `sub`, så
// det ikke kan bruges som login (auth.js afviser tokens med aud), og et login-token kan ikke bruges
// som link (det mangler aud). Tiden kommer fra uret, så testene kan styre udløbet.
import jwt from 'jsonwebtoken';
import { GoneError, NotFoundError } from '../../http/errors.js';

export const WALLET_LINK_AUDIENCE = 'simulated-wallet';
export const WALLET_LINK_LIFETIME_S = 15 * 60;

/**
 * @param {{ config: { JWT_SECRET: string, PUBLIC_WEB_URL: string }, clock: { now(): Date } }} deps
 */
export function createWalletLinks({ config, clock }) {
  const nowS = () => Math.floor(clock.now().getTime() / 1000);

  return {
    /** Fuld adresse til arket på telefonen: ${PUBLIC_WEB_URL}/wallet/{token}. */
    urlFor(simulatedPaymentId) {
      const iat = nowS();
      const token = jwt.sign(
        { sim: simulatedPaymentId, iat, exp: iat + WALLET_LINK_LIFETIME_S },
        config.JWT_SECRET,
        { algorithm: 'HS256', audience: WALLET_LINK_AUDIENCE },
      );
      return new URL(`/wallet/${token}`, config.PUBLIC_WEB_URL).toString();
    },

    /** Den simulerede betalings id. 410 LINK_EXPIRED, når linket er udløbet; ellers 404. */
    verify(token) {
      try {
        const payload = jwt.verify(token, config.JWT_SECRET, {
          algorithms: ['HS256'],
          audience: WALLET_LINK_AUDIENCE,
          clockTimestamp: nowS(),
        });
        if (typeof payload.sim !== 'string') throw new Error('Mangler sim');
        return payload.sim;
      } catch (err) {
        if (err?.name === 'TokenExpiredError') {
          throw new GoneError(
            'LINK_EXPIRED',
            'Linket er udløbet. Gå tilbage til appen, og start betalingen igen.',
          );
        }
        throw new NotFoundError('Linket er ugyldigt. Brug linket eller QR-koden fra appen.');
      }
    },
  };
}
