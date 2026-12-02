import React, { useState, useEffect, lazy, Suspense } from 'react';
import './index.css';
import { hasSectorAccess } from './components/ClosingSectorTabs';
import { Sidebar } from './components/Sidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { CurrentUser } from './types/auth';
import { API } from './api';
import { AlertCircle, LogIn } from 'lucide-react';
import { ButtonSpinner } from './components/LoadingSkeleton';

// Carregamento sob demanda (Code-Splitting) para máxima performance inicial
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const Closings = lazy(() => import('./components/Closings').then(m => ({ default: m.Closings })));
const PayrollClosings = lazy(() => import('./components/PayrollClosings').then(m => ({ default: m.PayrollClosings })));
const AccountingClosings = lazy(() => import('./components/AccountingClosings').then(m => ({ default: m.AccountingClosings })));
const CushmanClosings = lazy(() => import('./components/CushmanClosings').then(m => ({ default: m.CushmanClosings })));
const BpoClosings = lazy(() => import('./components/BpoClosings').then(m => ({ default: m.BpoClosings })));
const BpoFiscalClosings = lazy(() => import('./components/BpoFiscalClosings').then(m => ({ default: m.BpoFiscalClosings })));
const Companies = lazy(() => import('./components/Companies').then(m => ({ default: m.Companies })));
const Analytics = lazy(() => import('./components/Analytics').then(m => ({ default: m.Analytics })));
const Settings = lazy(() => import('./components/Settings').then(m => ({ default: m.Settings })));
const Certificates = lazy(() => import('./components/Certificates').then(m => ({ default: m.Certificates })));
const SystemLogs = lazy(() => import('./components/SystemLogs').then(m => ({ default: m.SystemLogs })));
const CompanyQuality = lazy(() => import('./components/CompanyQuality').then(m => ({ default: m.CompanyQuality })));
const SuspendedClients = lazy(() => import('./components/SuspendedClients').then(m => ({ default: m.SuspendedClients })));
const InstallmentSettings = lazy(() => import('./components/InstallmentSettings').then(m => ({ default: m.InstallmentSettings })));
const SpotlightSearch = lazy(() => import('./components/SpotlightSearch').then(m => ({ default: m.SpotlightSearch })));
const Company360Modal = lazy(() => import('./components/Company360Modal').then(m => ({ default: m.Company360Modal })));
const WorkloadBalancerModal = lazy(() => import('./components/WorkloadBalancerModal').then(m => ({ default: m.WorkloadBalancerModal })));
const DominioStagingModal = lazy(() => import('./components/DominioStagingModal').then(m => ({ default: m.DominioStagingModal })));
const ClientPortalView = lazy(() => import('./components/ClientPortalView').then(m => ({ default: m.ClientPortalView })));
const DatabaseBackupModal = lazy(() => import('./components/DatabaseBackupModal').then(m => ({ default: m.DatabaseBackupModal })));

const ViewLoading = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', width: '100%', background: '#090d16', color: '#94a3b8' }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <ButtonSpinner />
      <span style={{ fontSize: 13, letterSpacing: '0.02em' }}>Carregando módulo...</span>
    </div>
  </div>
);

function App() {
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const portalToken = urlParams?.get('portal') || (typeof window !== 'undefined' && window.location.pathname.startsWith('/portal/') ? window.location.pathname.split('/portal/')[1] : null);

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [currentView, setCurrentView] = useState<string>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Modais Globais (Spotlight, Raio-X 360, Balanceador de Carga, Aprovação Domínio, Backup)
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [selected360CompanyId, setSelected360CompanyId] = useState<string | null>(null);
  const [isWorkloadOpen, setIsWorkloadOpen] = useState(false);
  const [isDominioStagingOpen, setIsDominioStagingOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName?.toUpperCase();
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(targetTag) || (e.target as HTMLElement)?.isContentEditable;

      const isCtrlK = (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K');
      const isCtrlSpace = (e.ctrlKey || e.metaKey) && (e.code === 'Space' || e.key === ' ');
      const isCtrlB = (e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B');
      const isSlash = e.key === '/' && !isInput;

      if (isCtrlK || isCtrlSpace || isCtrlB || isSlash) {
        e.preventDefault();
        e.stopPropagation();
        setIsSpotlightOpen((prev) => !prev);
      }
    };

    const handleOpenSpotlight = () => setIsSpotlightOpen(true);
    const handleOpenWorkload = () => setIsWorkloadOpen(true);
    const handleOpenDominioStaging = () => setIsDominioStagingOpen(true);
    const handleOpenBackup = () => setIsBackupOpen(true);
    const handleOpen360 = (e: any) => {
      if (e.detail?.companyId) {
        setSelected360CompanyId(e.detail.companyId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-spotlight', handleOpenSpotlight);
    window.addEventListener('open-workload-balancer', handleOpenWorkload);
    window.addEventListener('open-dominio-staging', handleOpenDominioStaging);
    window.addEventListener('open-backup-modal', handleOpenBackup);
    window.addEventListener('open-company-360', handleOpen360);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-spotlight', handleOpenSpotlight);
      window.removeEventListener('open-workload-balancer', handleOpenWorkload);
      window.removeEventListener('open-dominio-staging', handleOpenDominioStaging);
      window.removeEventListener('open-backup-modal', handleOpenBackup);
      window.removeEventListener('open-company-360', handleOpen360);
    };
  }, []);

  // Colaboração em tempo real (SSE - Server-Sent Events)
  useEffect(() => {
    if (!currentUser?.sessionToken) return;
    let eventSource: EventSource | null = null;
    try {
      const sseToken = encodeURIComponent(currentUser.sessionToken);
      eventSource = new EventSource(`${API}/api/events?token=${sseToken}`);
      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data && data.type && data.type !== 'CONNECTED') {
            window.dispatchEvent(new CustomEvent('app-realtime-update', { detail: data }));
          }
        } catch {
          // Keep-alive ping
        }
      };
      eventSource.onerror = () => {
        // EventSource nativo reconecta automaticamente com backoff do navegador
      };
    } catch (e) {
      console.warn('Falha ao inicializar EventSource em tempo real:', e);
    }

    return () => {
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [currentUser]);

  const getDefaultView = (user: CurrentUser) => {
    if (user.role === 'ADMIN' || user.role === 'SOCIO') return 'dashboard';
    if (user.role === 'CADASTRO') return 'companies';
    if (user.role === 'CUSHMAN') return 'closings-cushman';
    if (user.role === 'FINANCEIRO') return 'closings-bpo';
    if (hasSectorAccess(user, 'FISCAL')) return 'closings';
    if (hasSectorAccess(user, 'DP')) return 'closings-dp';
    if (hasSectorAccess(user, 'CONTABIL')) return 'closings-accounting';
    if (hasSectorAccess(user, 'BPO')) return 'closings-bpo';
    if (hasSectorAccess(user, 'BPO_FISCAL')) return 'closings-bpo-fiscal';
    if (hasSectorAccess(user, 'CUSHMAN')) return 'closings-cushman';
    return 'companies';
  };

  const handleNavigate = (view: string) => {
    let target = view;
    const fallbackView = (currentUser?.role === 'CADASTRO' || currentUser?.role === 'CUSHMAN') ? 'companies' : 'dashboard';
    if (target === 'closings' && !hasSectorAccess(currentUser, 'FISCAL')) {
      target = hasSectorAccess(currentUser, 'DP') ? 'closings-dp' 
        : hasSectorAccess(currentUser, 'CONTABIL') ? 'closings-accounting'
        : hasSectorAccess(currentUser, 'CUSHMAN') ? 'closings-cushman'
        : fallbackView;
    } else if (target === 'closings-dp' && !hasSectorAccess(currentUser, 'DP')) {
      target = hasSectorAccess(currentUser, 'FISCAL') ? 'closings'
        : hasSectorAccess(currentUser, 'CONTABIL') ? 'closings-accounting'
        : hasSectorAccess(currentUser, 'CUSHMAN') ? 'closings-cushman'
        : fallbackView;
    } else if (target === 'closings-accounting' && !hasSectorAccess(currentUser, 'CONTABIL')) {
      target = hasSectorAccess(currentUser, 'FISCAL') ? 'closings'
        : hasSectorAccess(currentUser, 'DP') ? 'closings-dp'
        : hasSectorAccess(currentUser, 'CUSHMAN') ? 'closings-cushman'
        : fallbackView;
    } else if (target === 'closings-bpo' && !hasSectorAccess(currentUser, 'BPO')) {
      target = hasSectorAccess(currentUser, 'FISCAL') ? 'closings'
        : hasSectorAccess(currentUser, 'DP') ? 'closings-dp'
        : hasSectorAccess(currentUser, 'CONTABIL') ? 'closings-accounting'
        : hasSectorAccess(currentUser, 'BPO_FISCAL') ? 'closings-bpo-fiscal'
        : hasSectorAccess(currentUser, 'CUSHMAN') ? 'closings-cushman'
        : fallbackView;
    } else if (target === 'closings-bpo-fiscal' && !hasSectorAccess(currentUser, 'BPO_FISCAL')) {
      target = hasSectorAccess(currentUser, 'FISCAL') ? 'closings'
        : hasSectorAccess(currentUser, 'DP') ? 'closings-dp'
        : hasSectorAccess(currentUser, 'CONTABIL') ? 'closings-accounting'
        : hasSectorAccess(currentUser, 'BPO') ? 'closings-bpo'
        : hasSectorAccess(currentUser, 'CUSHMAN') ? 'closings-cushman'
        : fallbackView;
    } else if (target === 'closings-cushman' && !hasSectorAccess(currentUser, 'CUSHMAN')) {
      target = hasSectorAccess(currentUser, 'FISCAL') ? 'closings'
        : hasSectorAccess(currentUser, 'DP') ? 'closings-dp'
        : hasSectorAccess(currentUser, 'CONTABIL') ? 'closings-accounting'
        : fallbackView;
    }
    setCurrentView(target);
  };

  // Pré-carrega os módulos principais em segundo plano logo após autenticar (transição instantânea de telas)
  const preloadMainViews = () => {
    const schedule = typeof window !== 'undefined' && 'requestIdleCallback' in window
      ? (cb: () => void) => (window as any).requestIdleCallback(cb, { timeout: 1500 })
      : (cb: () => void) => window.setTimeout(cb, 250);
    schedule(() => {
      void import('./components/Dashboard');
      void import('./components/Closings');
      void import('./components/PayrollClosings');
      void import('./components/AccountingClosings');
      void import('./components/CushmanClosings');
      void import('./components/Companies');
      void import('./components/Certificates');
      void import('./components/Analytics');
    });
  };

  // Restaura sessão se existir e renova token silenciosamente em segundo plano
  useEffect(() => {
    const saved = localStorage.getItem('fechamento_user');
    if (saved) {
      try {
        const user = JSON.parse(saved);
        setCurrentUser(user);
        setCurrentView(getDefaultView(user));
        preloadMainViews();
        if (user?.id) {
          fetch(`${API}/api/session/refresh`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(user.sessionToken ? { Authorization: `Bearer ${user.sessionToken}` } : {}),
              'X-User-Id': String(user.id),
            },
            body: JSON.stringify({ userId: user.id }),
          })
            .then(async (res) => {
              if (res.status === 403 || res.status === 404) {
                localStorage.removeItem('fechamento_user');
                setCurrentUser(null);
                setCurrentView('login');
                return;
              }
              if (res.ok) {
                const refreshed = await res.json();
                setCurrentUser(refreshed);
                localStorage.setItem('fechamento_user', JSON.stringify(refreshed));
              }
            })
            .catch(() => {
              // Mantém sessão local se estiver momentaneamente offline
            });
        }
      } catch {
        localStorage.removeItem('fechamento_user');
      }
    }
  }, []);

  const handleLogin = async (e?: React.FormEvent, customEmail?: string, customPassword?: string) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const loginEmail = (customEmail || email).trim().toLowerCase();
    const loginPass = customPassword !== undefined ? customPassword : password;

    try {
      const res = await fetch(`${API}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erro ao realizar login');
        return;
      }

      setCurrentUser(data);
      localStorage.setItem('fechamento_user', JSON.stringify(data));
      setCurrentView(getDefaultView(data));
      preloadMainViews();
    } catch (err) {
      console.error(err);
      setErrorMsg('Servidor offline ou inacessível');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (currentUser) {
      try {
        await fetch(`${API}/api/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            userEmail: currentUser.email,
            userName: currentUser.name || currentUser.email,
          }),
        });
      } catch {
        // Ignora erro de rede no logout
      }
    }
    localStorage.removeItem('fechamento_user');
    setCurrentUser(null);
    setCurrentView('login');
    setEmail('');
    setPassword('');
  };

  const renderView = () => {
    if (currentView === 'dashboard') {
      return (
        <Dashboard
          currentView={currentView}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      );
    }

    if (currentView === 'analytics') return <Analytics currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />;

    if (currentView === 'closings-cushman') return <CushmanClosings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout}/>;

    if (currentView === 'closings-bpo') return <BpoClosings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />;

    if (currentView === 'closings-bpo-fiscal') return <BpoFiscalClosings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />;

    if (currentView === 'closings-accounting') return <AccountingClosings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />;

    if (currentView === 'closings-dp') return <ErrorBoundary fallbackTitle="Erro ao carregar o Fechamento DP"><PayrollClosings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} /></ErrorBoundary>;

    if (currentView === 'closings') {
      return (
        <Closings
          currentView={currentView}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      );
    }

    if (currentView === 'companies') {
      return (
        <Companies
          currentView={currentView}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      );
    }

    if (currentView === 'suspended-clients') {
      return (
        <SuspendedClients
          currentView={currentView}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      );
    }

    if (currentView === 'settings-data-quality') return <CompanyQuality currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout}/>;

    if (currentView === 'settings-installments') return <InstallmentSettings currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout}/>;

    if (currentView === 'certificates') {
      return (
        <div style={{ display: 'flex' }}>
          <Sidebar currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />
          <div style={{ flex: 1, height: '100vh', overflowY: 'auto' }}>
            <Certificates currentUser={currentUser} />
          </div>
        </div>
      );
    }

    if (currentView === 'logs') {
      return (
        <div style={{ display: 'flex' }}>
          <Sidebar currentView={currentView} onNavigate={handleNavigate} currentUser={currentUser} onLogout={handleLogout} />
          <div style={{ flex: 1, height: '100vh', overflowY: 'auto' }}>
            <SystemLogs />
          </div>
        </div>
      );
    }

    if (currentView.startsWith('settings')) {
      return (
        <Settings
          currentView={currentView}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onLogout={handleLogout}
        />
      );
    }

    return null;
  };

  if (portalToken) {
    return (
      <Suspense fallback={<ViewLoading />}>
        <ClientPortalView token={portalToken} />
      </Suspense>
    );
  }

  if (currentView !== 'login' && currentUser) {
    return (
      <Suspense fallback={<ViewLoading />}>
        {renderView()}

        {/* BUSCA GLOBAL SPOTLIGHT (Ctrl + K) */}
        <SpotlightSearch
          isOpen={isSpotlightOpen}
          onClose={() => setIsSpotlightOpen(false)}
          onNavigate={(view) => {
            handleNavigate(view);
          }}
          onOpenCompany360={(companyId) => {
            setSelected360CompanyId(companyId);
          }}
        />

        {/* RAIO-X HISTÓRICO ANUAL 360° DA EMPRESA */}
        <Company360Modal
          companyId={selected360CompanyId}
          onClose={() => setSelected360CompanyId(null)}
          onNavigateToCompany={() => {
            handleNavigate('companies');
          }}
          onNavigateToSector={(sector) => {
            handleNavigate(sector === 'dp' ? 'closings-dp' : sector === 'contabil' ? 'closings-accounting' : 'closings');
          }}
        />

        {/* BALANCEADOR VISUAL DE CARGA DA EQUIPE */}
        <WorkloadBalancerModal
          isOpen={isWorkloadOpen}
          onClose={() => setIsWorkloadOpen(false)}
          currentUserId={currentUser.id}
        />

        {/* CENTRAL DE CONCILIAÇÃO E APROVAÇÃO DOMÍNIO */}
        <DominioStagingModal
          isOpen={isDominioStagingOpen}
          onClose={() => setIsDominioStagingOpen(false)}
        />

        {/* BACKUP E SNAPSHOT DO BANCO DE DADOS */}
        <DatabaseBackupModal
          isOpen={isBackupOpen}
          onClose={() => setIsBackupOpen(false)}
        />
      </Suspense>
    );
  }

  return (
    <div className="crm-login">
      <div className="crm-login__card">
        <div className="crm-login__brand">
          Fechamento <span>Pro</span>
        </div>

        {errorMsg && (
          <div className="login-error-alert" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', fontSize: '13px', marginBottom: '16px' }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleLogin}>
          <label htmlFor="email">
            E-mail
            <input
              type="email"
              id="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label htmlFor="password">
            Senha
            <input
              type="password"
              id="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <p className="crm-login__switch" style={{ textAlign: 'right', marginTop: '-4px', marginBottom: '12px' }}>
            <a href="#" onClick={(e) => e.preventDefault()}>Esqueceu a senha?</a>
          </p>

          <button type="submit" disabled={loading} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            {loading ? <ButtonSpinner /> : <LogIn size={16} />}
            <span>{loading ? 'Autenticando...' : 'Entrar no Sistema'}</span>
          </button>
        </form>


      </div>
    </div>
  );
}

export default App;
