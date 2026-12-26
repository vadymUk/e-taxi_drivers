import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Whether the on-screen keyboard is open. It then covers the system bar, so a
 * bottom bar must drop its safe-area padding or a gap stays above the keyboard.
 */
export function useKeyboardShown() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return shown;
}
