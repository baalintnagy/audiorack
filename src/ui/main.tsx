import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { HintLayer } from './hints/HintLayer';
import { HintsProvider } from './hints/HintsContext';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <HintsProvider>
            <App />
            <HintLayer />
        </HintsProvider>
    </StrictMode>,
);
