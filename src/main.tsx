import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {SmoothScrollProvider} from './motion/SmoothScrollProvider.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <SmoothScrollProvider>
    <App />
  </SmoothScrollProvider>
);
