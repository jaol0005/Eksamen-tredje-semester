import React from 'react';
import { Slot } from 'expo-router';
import { TakeawayDraftProvider } from '../../../src/lib/takeawayDraft';

export default function TakeawayLayout() {
  return (
    <TakeawayDraftProvider>
      <Slot />
    </TakeawayDraftProvider>
  );
}
