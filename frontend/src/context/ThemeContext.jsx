import { createContext, useContext, useEffect, useMemo, useState } from 'react';

/** Light, dark, or whatever the device uses. Remembered on this device. */
const ThemeContext = createContext(null);
const KEY = 'skillbridge.look';
export const THEMES = ['light', 'dark', 'system'];

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(KEY);
    return THEMES.includes(saved) ? saved : 'light';
  });
  const [deviceDark, setDeviceDark] = useState(() => systemDark().matches);
  const isDark = theme === 'dark' || (theme === 'system' && deviceDark);

  useEffect(() => {
    const query = systemDark();
    const onChange = (e) => setDeviceDark(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(KEY, theme);
  }, [theme, isDark]);

  const value = useMemo(
    () => ({ theme, isDark, setTheme, toggleTheme: () => setTheme(isDark ? 'light' : 'dark') }),
    [theme, isDark]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
