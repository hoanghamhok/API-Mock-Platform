import { useEffect } from 'react';
import { useUiStore } from '@/stores/ui-store';

export function useKeyboardShortcuts(onSave?: () => void) {
  const setCommandPaletteOpen = useUiStore((state) => state.setCommandPaletteOpen);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const ctrlOrMeta = event.ctrlKey || event.metaKey;
      if (ctrlOrMeta && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen(true);
      }
      if (ctrlOrMeta && event.key.toLowerCase() === 's' && onSave) {
        event.preventDefault();
        onSave();
      }
    };

    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [onSave, setCommandPaletteOpen]);
}
