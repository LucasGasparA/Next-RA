import { useCallback, useState } from 'react';

type Theme = 'dark' | 'light';

function current(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);
  const toggle = useCallback(() => {
    const next: Theme = current() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('nextRaTheme', next);
    } catch {
      /* sem storage */
    }
    setTheme(next);
  }, []);
  return { theme, toggle };
}
