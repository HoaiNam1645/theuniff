import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// Import translation files
import enTranslation from './locales/en/translation.json';
import viTranslation from './locales/vi/translation.json';

const resources = {
    en: {
        translation: enTranslation
    },
    vi: {
        translation: viTranslation
    }
};

i18n
    // Detect user language
    .use(LanguageDetector)
    // Pass the i18n instance to react-i18next
    .use(initReactI18next)
    // Init i18next
    .init({
        resources,
        fallbackLng: 'vi',
        supportedLngs: ['vi', 'en'],
        nonExplicitSupportedLngs: true,
        debug: false, // Set to true for debugging

        interpolation: {
            escapeValue: false // React already escapes values
        },

        detection: {
            // Keep an explicit user choice; otherwise start in Vietnamese.
            order: ['localStorage'],
            // Cache user language
            caches: ['localStorage'],
            // Key to use in localStorage
            lookupLocalStorage: 'i18nextLng'
        }
    });

export default i18n;
