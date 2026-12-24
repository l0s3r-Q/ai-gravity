import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk';
import './styles.css';
import App from './App.jsx';
import { I18nProvider } from './lib/i18n.jsx';
import { ToastProvider } from './lib/toast.jsx';
import { AuthProvider } from './lib/auth.jsx';

createRoot(document.getElementById('root')).render(
  <I18nProvider>
    <ToastProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ToastProvider>
  </I18nProvider>,
);
