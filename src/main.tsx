import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The shared styles come first, so that a screen's own styles can build on them.
import './styles/tokens.css';
import './styles/base.css';
import './styles/parts.css';
import App from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
