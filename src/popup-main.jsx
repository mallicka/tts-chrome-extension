import React from 'react';
import { createRoot } from 'react-dom/client';
import { Popup } from './PopupView.jsx';
import { popupApi } from './popup-api.js';

createRoot(document.getElementById('root')).render(
  <Popup api={popupApi()} autoTranslate={location.hash.startsWith('#request=')} />,
);
