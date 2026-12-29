import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { DexieTaskRepository } from './storage/dexieTaskRepository';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Не найден корневой элемент #root');
}

const taskRepository = new DexieTaskRepository();

createRoot(rootElement).render(
  <StrictMode>
    <App repository={taskRepository} />
  </StrictMode>,
);
