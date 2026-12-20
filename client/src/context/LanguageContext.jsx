import { createContext, useCallback, useContext, useState } from 'react';
import { translate } from '../utils/i18n';

const LanguageContext = createContext(null);
const LANG_KEY = 'fodder_sense_lang';

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'ta' ? 'ta' : 'en';
  });

  const setLang = useCallback((nextLang) => {
    const safe = nextLang === 'ta' ? 'ta' : 'en';
    setLangState(safe);
    localStorage.setItem(LANG_KEY, safe);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'ta' : 'en');
  }, [lang, setLang]);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
