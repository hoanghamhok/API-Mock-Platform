import { useCallback, useState } from 'react';

export function useResizablePanels(initialLeft = 280, initialRight = 360) {
  const [leftWidth, setLeftWidth] = useState(initialLeft);
  const [rightWidth, setRightWidth] = useState(initialRight);

  const startResize = useCallback((side: 'left' | 'right') => {
    const onMove = (event: MouseEvent) => {
      if (side === 'left') {
        setLeftWidth(Math.min(440, Math.max(220, event.clientX)));
      } else {
        setRightWidth(Math.min(520, Math.max(300, window.innerWidth - event.clientX)));
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  return { leftWidth, rightWidth, startResize };
}
