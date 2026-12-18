import { MotionConfig } from 'motion/react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AppProvider } from './lib/store';
import './styles/base.css';
import './styles/calendar.css';
import './variants/journal.css';

createRoot(document.getElementById('root')!).render(
  // Phones and laptops set to "reduce motion" get fades instead of slides everywhere.
  <MotionConfig reducedMotion="user">
    <AppProvider>
      <App />
    </AppProvider>
  </MotionConfig>,
);
