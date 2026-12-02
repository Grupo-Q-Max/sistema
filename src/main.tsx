import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ToastContainer } from './components/ToastContainer.tsx'
import './ui-theme.css'
import { API } from './api'

// Blindagem contra extensões de tradução do navegador (Google Translate) que modificam o DOM
// e causam o erro: NotFoundError: Failed to execute 'insertBefore' on 'Node'
if (typeof window !== 'undefined') {
  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(node: T, child: Node | null): T {
    if (child && child.parentNode !== this) {
      console.warn('Proteção de DOM: child não é filho direto deste nó. Usando appendChild.', node, child, this);
      return this.appendChild(node) as T;
    }
    return originalInsertBefore.call(this, node, child) as T;
  };

  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child && child.parentNode !== this) {
      console.warn('Proteção de DOM: child não é filho direto deste nó. Ignorando removeChild.', child, this);
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  // Interceptor global de fetch: anexa automaticamente o Authorization Bearer
  // apenas para requisições destinadas à nossa própria API (nunca vaza token para domínios externos)
  const originalFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    try {
      const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const isRelative = targetUrl.startsWith('/');
      const isSameOrigin = targetUrl.startsWith(window.location.origin);
      const isConfiguredApi = Boolean(API) && targetUrl.startsWith(API);

      if (isRelative || isSameOrigin || isConfiguredApi) {
        const rawUser = localStorage.getItem('fechamento_user');
        if (rawUser) {
          const user = JSON.parse(rawUser);
          if (user?.sessionToken) {
            const reqHeaders = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
            if (!reqHeaders.has('Authorization')) {
              reqHeaders.set('Authorization', `Bearer ${user.sessionToken}`);
            }
            init = { ...init, headers: reqHeaders };
          }
        }
      }
    } catch {
      // Ignora falhas de parse de localStorage
    }
    return originalFetch.call(this, input, init);
  };
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Falha ao registrar Service Worker do PWA:', err);
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ToastContainer />
  </StrictMode>,
)
