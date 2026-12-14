import { useRouter } from 'expo-router';
import { Button } from './Button';

/** Returns to the previous in-app screen, or to Mine køb when opened directly. */
export function ReceiptBackButton() {
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      onPress={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/profile');
      }}
    >
      ‹ Tilbage
    </Button>
  );
}
