import { createContext, useContext, type ReactNode } from 'react';
import {
  getTranslation,
  getStoredUiLanguage,
  setStoredUiLanguage,
  type AppTranslations,
  type UiLanguage,
} from './translations';

interface LanguageContextValue {
  language: UiLanguage;
  isEnglish: boolean;
  setLanguage: (lang: UiLanguage) => void;
  t: AppTranslations;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'id',
  isEnglish: false,
  setLanguage: setStoredUiLanguage,
  t: getTranslation('id'),
});

export interface LanguageProviderProps {
  language?: UiLanguage;
  onChangeLanguage?: (lang: UiLanguage) => void;
  children: ReactNode;
}

export function LanguageProvider({
  language,
  onChangeLanguage,
  children,
}: LanguageProviderProps) {
  const activeLanguage: UiLanguage = language ?? getStoredUiLanguage();
  const handleSetLanguage = (next: UiLanguage) => {
    setStoredUiLanguage(next);
    onChangeLanguage?.(next);
  };

  return (
    <LanguageContext.Provider
      value={{
        language: activeLanguage,
        isEnglish: activeLanguage === 'en',
        setLanguage: handleSetLanguage,
        t: getTranslation(activeLanguage),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
