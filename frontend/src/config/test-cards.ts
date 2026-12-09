// Nets' testkort til testmiljøet (FR-017a, R15). Offentlige testdata, ikke secrets.
// Kilde: Nexi Checkout, "Test card processing" → "Sample credit cards"
//   https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-card-processing/
// Læst 2026-12-09. Siden siger: udløbsdatoen kan være enhver dato fra i dag og frem, og CVC
// kan være tre vilkårlige cifre. Numrene tjekkes igen mod siden ved afprøvningen i T058.

export const TEST_CARDS_SOURCE =
  'https://developer.nexigroup.com/nexi-checkout/en-EU/docs/test-card-processing/';
export const TEST_CARDS_READ_ON = '2026-12-09';

export type TestCard = {
  id: 'visa' | 'mastercard' | 'decline';
  /** Teksten på valget øverst i panelet. */
  option: string;
  brand: string;
  number: string;
  outcome: 'approved' | 'declined';
  description: string;
};

export const TEST_CARDS: TestCard[] = [
  {
    id: 'visa',
    option: 'Visa – godkendes',
    brand: 'Visa',
    number: '4268270087374847',
    outcome: 'approved',
    description: 'Nets godkender betalingen.',
  },
  {
    id: 'mastercard',
    option: 'Mastercard – godkendes',
    brand: 'Mastercard',
    number: '5213199803453465',
    outcome: 'approved',
    description: 'Nets godkender betalingen.',
  },
  {
    id: 'decline',
    option: 'Afvis betaling',
    brand: 'Visa',
    number: '4925000000000087',
    outcome: 'declined',
    description:
      'Nets afviser reservationen ("Reservation will fail"). Afvisningen kommer fra Nets.',
  },
];

export const TEST_CVC = '123';

/** En udløbsdato i fremtiden (MM/ÅÅ): samme måned om to år. */
export function testExpiry(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String((now.getFullYear() + 2) % 100).padStart(2, '0');
  return `${month}/${year}`;
}

/** Kortnummer i grupper af fire til visning (kopieres uden mellemrum). */
export function formatCardNumber(number: string): string {
  return number.replace(/(.{4})/g, '$1 ').trim();
}
