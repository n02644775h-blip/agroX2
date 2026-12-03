import React, { createContext, useContext, useEffect, useState } from 'react';

export type FarmBridgeTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'farmbridge_theme';

interface ThemeContextType {
  theme: FarmBridgeTheme;
  isDark: boolean;
  setTheme: (theme: FarmBridgeTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {}
});

function resolveInitialTheme(): FarmBridgeTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

function applyThemeToDocument(theme: FarmBridgeTheme, animate = true) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (animate) {
    root.classList.add('fb-theme-transitioning');
  }

  if (theme === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  root.dataset.theme = theme;

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', theme === 'dark' ? '#101114' : '#F1F3F6');
  }

  if (animate) {
    window.setTimeout(() => {
      root.classList.remove('fb-theme-transitioning');
    }, 320);
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<FarmBridgeTheme>(() => resolveInitialTheme());

  useEffect(() => {
    applyThemeToDocument(theme, false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (!stored) {
          const next: FarmBridgeTheme = e.matches ? 'dark' : 'light';
          setThemeState(next);
          applyThemeToDocument(next, true);
        }
      } catch {
        // ignore
      }
    };
    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  }, []);

  const setTheme = (nextTheme: FarmBridgeTheme) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore
    }
    applyThemeToDocument(nextTheme, true);
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
