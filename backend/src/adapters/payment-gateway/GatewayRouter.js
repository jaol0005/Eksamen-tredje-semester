// Vælger kanal og gateway ud fra betalingsmetoden (plan.md, "Adapter-interfaces"; FR-017, R3).
//   card      → nets_test (NetsGateway, eller FakeNetsGateway når CARD_GATEWAY=fake)
//   mobilepay → nets_test når MOBILEPAY_MODE=nets, ellers simulated
//   apple_pay → altid simulated

/**
 * @param {{
 *   config: { CARD_GATEWAY: 'nets' | 'fake', MOBILEPAY_MODE: 'nets' | 'simulated' },
 *   gateways: { nets?: import('./PaymentGateway.js').PaymentGateway, fake?: import('./PaymentGateway.js').PaymentGateway, simulated?: import('./PaymentGateway.js').PaymentGateway },
 * }} deps
 */
export function createGatewayRouter({ config, gateways }) {
  function channelFor(method) {
    switch (method) {
      case 'card':
        return 'nets_test';
      case 'mobilepay':
        return config.MOBILEPAY_MODE === 'nets' ? 'nets_test' : 'simulated';
      case 'apple_pay':
        return 'simulated';
      default:
        throw new Error(`Ukendt betalingsmetode: ${method}`);
    }
  }

  function byChannel(channel) {
    const gateway =
      channel === 'nets_test'
        ? config.CARD_GATEWAY === 'fake'
          ? gateways.fake
          : gateways.nets
        : channel === 'simulated'
          ? gateways.simulated
          : undefined;
    if (!gateway) throw new Error(`Ingen gateway er konfigureret for kanalen ${channel}`);
    return gateway;
  }

  return {
    channelFor,
    byChannel,
    /** @returns {{ channel: 'nets_test' | 'simulated', gateway: import('./PaymentGateway.js').PaymentGateway }} */
    for(method) {
      const channel = channelFor(method);
      return { channel, gateway: byChannel(channel) };
    },
  };
}
