import { canConfigureInstallments, installmentHeaders } from '../config/installments';
import { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  FileCheck,
  Users,
  Building2,
  Settings as SettingsIcon,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Columns3,
  Menu,
  X,
  AlertTriangle,
  Activity,
  BarChart3,
  KeyRound,
  Scale,
  ListChecks,
  Sparkles,
  Search,
  PauseCircle,
  DollarSign,
  Receipt,
  Sun,
} from 'lucide-react';
import type { CurrentUser } from '../types/auth';
import { ChangePasswordModal } from './ChangePasswordModal';
import { WhatsNewModal } from './WhatsNewModal';
import { NotificationCenter } from './NotificationCenter';
import { OnlineUsersWidget } from './OnlineUsersWidget';
import { MyDayDrawer } from './MyDayDrawer';
import './Dashboard.css';
import './Sidebar.css';
import './CompanyQuality.css';
import { hasSectorAccess } from './ClosingSectorTabs';
import { API } from '../api';

let cachedQualitySummary: { count: number; ts: number } | null = null;
let cachedMyDaySummary: { userId: string; critical: number; ts: number } | null = null;
const WHATS_NEW_VERSION = 'v2.4-nov-2026';

interface SidebarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  currentUser?: CurrentUser | null;
  onLogout?: () => void;
}

export function Sidebar({ currentView, onNavigate, currentUser, onLogout }: SidebarProps) {
  const [mobileOpen,setMobileOpen]=useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(() => {
    try {
      return localStorage.getItem('fechamento_whats_new_seen') !== WHATS_NEW_VERSION;
    } catch {
      return false;
    }
  });
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('fechamento_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('fechamento_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (collapsed) {
      document.body.classList.add('sidebar-collapsed');
    } else {
      document.body.classList.remove('sidebar-collapsed');
    }
  }, [collapsed]);
  const menuButton=useRef<HTMLButtonElement>(null);
  const sidebar=useRef<HTMLElement>(null);
  const closeButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{setMobileOpen(false);},[currentView]);
  useEffect(()=>{
    const media=window.matchMedia('(max-width: 1023px)');
    const resize=()=>{if(!media.matches)setMobileOpen(false);};
    media.addEventListener('change',resize);return()=>media.removeEventListener('change',resize);
  },[]);
  useEffect(()=>{
    if(!mobileOpen)return;
    const overflow=document.body.style.overflow;
    const main=document.querySelector<HTMLElement>('.crm-main');const wasInert=main?.inert;
    document.body.style.overflow='hidden';if(main)main.inert=true;
    closeButton.current?.focus();
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();setMobileOpen(false);}
      if(event.key==='Tab'){
        const controls=Array.from(sidebar.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled])')||[]).filter(element=>element.getClientRects().length>0);
        const first=controls[0],last=controls[controls.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',keyboard);
    return()=>{document.body.style.overflow=overflow;if(main)main.inert=wasInert||false;document.removeEventListener('keydown',keyboard);menuButton.current?.focus();};
  },[mobileOpen]);
  const navigate = (view: string) => {
    setMobileOpen(false);
    onNavigate(view);
  };
  const isClosingsActive = ['closings','closings-dp','closings-accounting','closings-bpo','closings-bpo-fiscal','closings-cushman'].includes(currentView);
  const [isClosingsOpen,setIsClosingsOpen] = useState(isClosingsActive);
  const isSettingsActive = currentView.startsWith('settings');
  const [isSettingsOpen, setIsSettingsOpen] = useState(isSettingsActive);

  // Verificação de permissões de tela
  const isPrivileged = currentUser?.role === 'ADMIN' || currentUser?.role === 'SOCIO';

  const canAccessScreen = (screenId: string, defaultAllowed = false) => {
    if (!currentUser) return false;
    if (isPrivileged) return true;
    const perm = currentUser.screenPermissions?.find((p) => p.screen === screenId);
    return perm ? perm.allowed : defaultAllowed;
  };

  const [qualityCount,setQualityCount]=useState(()=>cachedQualitySummary?.count||0);
  const [dominioPendingCount, setDominioPendingCount] = useState(0);

  const fetchDominioSummary = async () => {
    try {
      const res = await fetch(`${API}/api/dominio-staging/summary`);
      if (res.ok) {
        const data = await res.json();
        setDominioPendingCount(data.pendingCount || 0);
      }
    } catch {}
  };

  const [suspendedCount, setSuspendedCount] = useState(0);
  const [isMyDayOpen, setIsMyDayOpen] = useState(false);
  const [myDayCriticalCount, setMyDayCriticalCount] = useState(() =>
    cachedMyDaySummary && cachedMyDaySummary.userId === currentUser?.id ? cachedMyDaySummary.critical : 0
  );

  useEffect(() => {
    if (!currentUser?.id) return;
    if (cachedMyDaySummary && cachedMyDaySummary.userId === currentUser.id && Date.now() - cachedMyDaySummary.ts < 120_000) {
      setMyDayCriticalCount(cachedMyDaySummary.critical);
      return;
    }
    let cancelled = false;
    fetch(`${API}/api/my-day`, { headers: installmentHeaders(currentUser) })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.counts) return;
        const critical = Number(json.counts.critical || 0);
        cachedMyDaySummary = { userId: currentUser.id, critical, ts: Date.now() };
        setMyDayCriticalCount(critical);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);
  const fetchSuspendedCount = async () => {
    try {
      const res = await fetch(`${API}/api/companies/suspended`);
      if (res.ok) {
        const data = await res.json();
        setSuspendedCount(Array.isArray(data) ? data.length : 0);
      }
    } catch {}
  };

  useEffect(() => {
    fetchDominioSummary();
    fetchSuspendedCount();
    const interval = setInterval(() => {
      fetchDominioSummary();
      fetchSuspendedCount();
    }, 30000);
    const handleUpdate = () => {
      fetchDominioSummary();
      fetchSuspendedCount();
    };
    window.addEventListener('dominio-staging-updated', handleUpdate);
    window.addEventListener('company-suspended-updated', handleUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('dominio-staging-updated', handleUpdate);
      window.removeEventListener('company-suspended-updated', handleUpdate);
    };
  }, []);
  useEffect(()=>{
    if(!isPrivileged||(!currentUser?.sessionToken&&!currentUser?.id))return;
    const controller=new AbortController();
    const refresh=(force=false)=>{
      if(!force&&cachedQualitySummary&&Date.now()-cachedQualitySummary.ts<60_000){
        setQualityCount(cachedQualitySummary.count);
        return;
      }
      fetch(`${API}/api/admin/company-quality?summary=1`,{headers:installmentHeaders(currentUser),signal:controller.signal}).then(async response=>{if(response.ok){const data=await response.json();const next=data.summary?.affected||0;cachedQualitySummary={count:next,ts:Date.now()};setQualityCount(next);}}).catch(()=>{});
    };
    refresh(currentView==='company-quality');
    const timer=window.setInterval(()=>refresh(true),60000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[isPrivileged,currentUser?.sessionToken,currentUser?.id,currentView]);
  const showDashboard = canAccessScreen('dashboard', true);
  const showAnalytics = canAccessScreen('analytics', showDashboard);
  const showClosings = canAccessScreen('closings');
  const closingItems = [
    {view:'closings',label:'Fiscal',sector:'FISCAL' as const,Icon:FileCheck},
    {view:'closings-dp',label:'DP',sector:'DP' as const,Icon:Users},
    {view:'closings-accounting',label:'Contábil',sector:'CONTABIL' as const,Icon:FileCheck},
    {view:'closings-bpo',label:'BPO Financeiro',sector:'BPO' as const,Icon:DollarSign},
    {view:'closings-bpo-fiscal',label:'BPO Fiscal',sector:'BPO_FISCAL' as const,Icon:Receipt},
    {view:'closings-cushman',label:'Cushman',sector:'CUSHMAN' as const,Icon:Building2},
  ].filter(item => showClosings && hasSectorAccess(currentUser,item.sector));
  const showCompanies = canAccessScreen('companies');
  const showCertificates = canAccessScreen('certificates', showCompanies);
  const showDataQuality = canAccessScreen('settings-data-quality', false);
  const showLogs = canAccessScreen('logs', false);
  const showPermissions = canAccessScreen('settings-permissions');
  const showColumns = canAccessScreen('settings-columns');
  const showSettingsGroup = showPermissions || showColumns || showLogs || canConfigureInstallments(currentUser);

  const roleLabelMap: Record<string, string> = {
    ADMIN: 'Administrador',
    SOCIO: 'Sócio',
    FISCAL: 'Fiscal',
    DP: 'DP',
    CONTABIL: 'Contábil',
    FINANCEIRO: 'Financeiro',
    CADASTRO: 'Cadastro',
    CUSHMAN: 'Cushman',
  };

  return (
    <>
      <header className="mobile-app-header">
        <button type="button" ref={menuButton} aria-label="Abrir menu de navegação" aria-expanded={mobileOpen} aria-controls="main-sidebar" onClick={()=>setMobileOpen(true)}><Menu size={22}/></button>
        <span>Fechamento <strong>Pro</strong></span>
      </header>
      {mobileOpen&&<button type="button" className="mobile-sidebar-backdrop" aria-label="Fechar menu de navegação" onClick={()=>setMobileOpen(false)}/>}
      <aside ref={sidebar} id="main-sidebar" aria-label="Navegação principal" className={`crm-sidebar ${mobileOpen?'is-mobile-open':''} ${collapsed ? 'collapsed' : ''}`}>
      <button type="button" ref={closeButton} className="mobile-sidebar-close" aria-label="Fechar menu" onClick={()=>setMobileOpen(false)}><X size={22}/></button>
      <div className="crm-sidebar__brand">
        {!collapsed ? (
          <span className="brand-text">Fechamento <strong>Pro</strong></span>
        ) : (
          <span className="brand-collapsed" title="Fechamento Pro">F<strong>P</strong></span>
        )}
        <button
          type="button"
          className="sidebar-toggle-btn"
          title={collapsed ? "Expandir menu" : "Recolher menu"}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          onClick={toggleCollapse}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <button
        type="button"
        className="sidebar-search-trigger"
        onClick={() => window.dispatchEvent(new CustomEvent('open-spotlight'))}
        title="Buscar empresas, ferramentas ou atalhos (Ctrl + Espaço ou /)"
      >
        <Search size={16} />
        {!collapsed && (
          <>
            <span>Buscar...</span>
            <kbd>Ctrl Espaço</kbd>
          </>
        )}
      </button>

      <nav className="crm-sidebar__nav">
        {currentUser && (
          <button
            type="button"
            className="nav-item"
            title="Meu Dia · Pendências e vencimentos"
            onClick={() => {
              setMobileOpen(false);
              setIsMyDayOpen(true);
            }}
            style={{
              width: '100%',
              background: 'linear-gradient(90deg, rgba(245, 158, 11, 0.12), rgba(217, 15, 129, 0.08))',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              marginBottom: '6px',
            }}
          >
            <Sun size={20} color="#fbbf24" />
            <span className="nav-item-label" style={{ fontWeight: 700, color: '#fde68a' }}>
              Meu Dia
            </span>
            {!collapsed && myDayCriticalCount > 0 && (
              <span
                className="quality-sidebar-badge"
                style={{
                  background: 'rgba(239, 68, 68, 0.25)',
                  color: '#fca5a5',
                  borderColor: 'rgba(239, 68, 68, 0.45)',
                }}
                title={`${myDayCriticalCount} item(ns) crítico(s) hoje`}
              >
                {myDayCriticalCount}
              </span>
            )}
          </button>
        )}

        {showDashboard && (
          <a
            href="#"
            className={`nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
            title="Visão Geral"
            onClick={(e) => {
              e.preventDefault();
              navigate('dashboard');
            }}
          >
            <LayoutDashboard size={20} />
            <span className="nav-item-label">Visão Geral</span>
          </a>
        )}

        {showAnalytics && (
          <a
            href="#"
            id="nav-analytics"
            className={`nav-item ${currentView === 'analytics' ? 'active' : ''}`}
            title="Gráficos"
            onClick={(e) => {
              e.preventDefault();
              navigate('analytics');
            }}
          >
            <BarChart3 size={20} />
            <span className="nav-item-label">Gráficos</span>
          </a>
        )}

        {closingItems.length > 0 && (
          <div className="nav-item-group">
            <button
              type="button"
              className={`nav-item sidebar-group-toggle ${isClosingsActive ? 'active' : ''}`}
              title="Fechamentos"
              aria-expanded={isClosingsOpen}
              aria-controls="sidebar-closings-menu"
              onClick={() => {
                if (collapsed) {
                  setCollapsed(false);
                  setIsClosingsOpen(true);
                } else {
                  setIsClosingsOpen(open => !open);
                }
              }}
            >
              <span className="sidebar-group-label"><FileCheck size={20} /><span className="nav-item-label">Fechamentos</span></span>
              {!collapsed && (isClosingsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />)}
            </button>
            {isClosingsOpen && (
              <div className="nav-submenu" id="sidebar-closings-menu">
                {closingItems.map(({ view, label, Icon }) => (
                  <a
                    key={view}
                    href="#"
                    className={`nav-subitem ${currentView === view ? 'active' : ''}`}
                    title={label}
                    aria-current={currentView === view ? 'page' : undefined}
                    onClick={event => {
                      event.preventDefault();
                      navigate(view);
                    }}
                  >
                    <Icon size={16} />
                    <span className="nav-item-label">{label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {showCompanies && (
          <a
            href="#"
            className={`nav-item ${currentView === 'companies' ? 'active' : ''}`}
            title="Empresas"
            onClick={(e) => {
              e.preventDefault();
              navigate('companies');
            }}
          >
            <Building2 size={20} />
            <span className="nav-item-label">Empresas</span>
          </a>
        )}

        {showCompanies && (
          <a
            href="#"
            className={`nav-item ${currentView === 'suspended-clients' ? 'active' : ''}`}
            title="Clientes com Serviços Suspensos"
            onClick={(e) => {
              e.preventDefault();
              navigate('suspended-clients');
            }}
          >
            <PauseCircle size={20} />
            <span className="nav-item-label">Clientes Suspensos</span>
            {suspendedCount > 0 && (
              <span className="quality-nav-count" style={{ background: '#f59e0b', color: '#0f172a' }}>
                {suspendedCount}
              </span>
            )}
          </a>
        )}

        {showCertificates && (
          <a
            href="#"
            className={`nav-item ${currentView === 'certificates' ? 'active' : ''}`}
            title="Certificados/Proc."
            onClick={(e) => {
              e.preventDefault();
              navigate('certificates');
            }}
          >
            <ShieldCheck size={20} />
            <span className="nav-item-label">Certificados/Proc.</span>
          </a>
        )}

        {showDataQuality && (
          <a
            href="#"
            className={`nav-item ${currentView === 'settings-data-quality' ? 'active' : ''}`}
            title="Avisos de cadastro"
            onClick={(event) => {
              event.preventDefault();
              navigate('settings-data-quality');
            }}
          >
            <AlertTriangle size={20} />
            <span className="nav-item-label">Avisos de cadastro</span>
            {qualityCount > 0 && <span className="quality-nav-count">{qualityCount}</span>}
          </a>
        )}

        {isPrivileged && (
          <a
            href="#"
            className="nav-item"
            title="Balanceador de Carga da Equipe"
            onClick={(e) => {
              e.preventDefault();
              window.dispatchEvent(new CustomEvent('open-workload-balancer'));
            }}
          >
            <Scale size={20} />
            <span className="nav-item-label">Balanceador de Carga</span>
          </a>
        )}

        <a
          href="#"
          className="nav-item nav-item--dominio"
          title="Central de Aprovação do Sistema Domínio"
          onClick={(e) => {
            e.preventDefault();
            window.dispatchEvent(new CustomEvent('open-dominio-staging'));
          }}
        >
          <Sparkles size={20} className={dominioPendingCount > 0 ? 'text-amber-400' : ''} />
          <span className="nav-item-label">Aprovação Domínio</span>
          {dominioPendingCount > 0 && (
            <span
              style={{
                background: '#f59e0b',
                color: '#000',
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 999,
                marginLeft: 'auto',
                boxShadow: '0 0 10px rgba(245, 158, 11, 0.5)'
              }}
            >
              {dominioPendingCount}
            </span>
          )}
        </a>
        {showSettingsGroup && (
          <>
            <div className="nav-divider"></div>

            <div className="nav-item-group">
              <a
                href="#"
                className={`nav-item ${isSettingsActive ? 'active' : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  setIsSettingsOpen(!isSettingsOpen);
                  if (!isSettingsOpen && !isSettingsActive) {
                    navigate(showPermissions ? 'settings-permissions' : 'settings-columns');
                  }
                }}
                style={{ justifyContent: 'space-between' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <SettingsIcon size={20} />
                  Configurações
                </div>
                {isSettingsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </a>

              {isSettingsOpen && (
                <div className="nav-submenu">
                  {showPermissions && (
                    <a
                      href="#"
                      className={`nav-subitem ${currentView === 'settings-permissions' ? 'active' : ''}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('settings-permissions');
                      }}
                    >
                      <ShieldCheck size={16} />
                      Permissões
                    </a>
                  )}
                  {showColumns && (
                    <>
                      <a
                        href="#"
                        className={`nav-subitem ${currentView === 'settings-columns' ? 'active' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('settings-columns');
                        }}
                      >
                        <Columns3 size={16} />
                        Colunas & Setores
                      </a>
                      <a
                        href="#"
                        className={`nav-subitem ${currentView === 'settings-fiscal-rules' ? 'active' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('settings-fiscal-rules');
                        }}
                      >
                        <Scale size={16} />
                        Regras Fiscais
                      </a>
                      <a
                        href="#"
                        className={`nav-subitem ${currentView === 'settings-catalogs' ? 'active' : ''}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('settings-catalogs');
                        }}
                      >
                        <ListChecks size={16} />
                        Listas de Cadastro
                      </a>
                    </>
                  )}
                  {canConfigureInstallments(currentUser)&&<a href="#" className={`nav-subitem ${currentView==='settings-installments'?'active':''}`} onClick={event=>{event.preventDefault();navigate('settings-installments');}}><FileCheck size={16}/>Parcelamentos</a>}
                  {showLogs && (
                    <a
                      href="#"
                      className={`nav-subitem ${currentView === 'logs' ? 'active' : ''}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate('logs');
                      }}
                    >
                      <Activity size={16} />
                      Logs do Sistema
                    </a>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </nav>

      {isPrivileged&&qualityCount>0&&currentView!=='settings-data-quality'&&<a href="#" className="quality-sidebar-alert" role="status" onClick={event=>{event.preventDefault();navigate('settings-data-quality');}}><strong>{qualityCount} empresa(s) com avisos</strong><span>Revise datas, certificados e cadastro</span></a>}

      {/* Usuários Online em Tempo Real */}
      <OnlineUsersWidget currentView={currentView} currentUser={currentUser} collapsed={collapsed} />

      {/* Botão de Novidades do Sistema */}
      <div className="sidebar-whats-new-container">
        <button
          type="button"
          className="sidebar-whats-new-btn"
          onClick={() => setIsWhatsNewOpen(true)}
          title="Ver o que há de novo e melhorias do sistema"
        >
          <Sparkles size={16} className="sparkles-icon" />
          {!collapsed && <span>O que há de novo?</span>}
          <span className="whats-new-pill">Novidades</span>
        </button>
      </div>

      {/* User profile footer in sidebar */}
      {currentUser && (
        <div className="sidebar-footer">
          <div className="user-profile-badge" title={`${currentUser.name || currentUser.email} (${roleLabelMap[currentUser.role] || currentUser.role})`}>
            <div className="user-avatar-small">
              {(currentUser.name || currentUser.email)[0].toUpperCase()}
            </div>
            {!collapsed && (
              <div className="user-profile-details">
                <strong>{currentUser.name || currentUser.email.split('@')[0]}</strong>
                <span>{roleLabelMap[currentUser.role] || currentUser.role}</span>
              </div>
            )}
          </div>
          <div className="sidebar-footer-actions">
            <NotificationCenter />
            <button
              type="button"
              className="change-password-btn"
              title="Alterar minha senha"
              aria-label="Alterar minha senha"
              onClick={() => setIsPasswordModalOpen(true)}
            >
              <KeyRound size={15} />
            </button>
            {onLogout && (
              <button type="button" className="logout-btn" title="Encerrar sessão" aria-label="Sair do sistema" onClick={onLogout}>
                <LogOut size={16} />{!collapsed && <span>Sair</span>}
              </button>
            )}
          </div>
        </div>
      )}
    </aside>

    {currentUser && (
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        currentUser={currentUser}
      />
    )}

    <WhatsNewModal
      isOpen={isWhatsNewOpen}
      onClose={() => setIsWhatsNewOpen(false)}
      versionKey={WHATS_NEW_VERSION}
    />

    {currentUser && (
      <MyDayDrawer
        isOpen={isMyDayOpen}
        onClose={() => setIsMyDayOpen(false)}
        onNavigate={navigate}
        currentUser={currentUser}
        onCountChange={(critical) => {
          cachedMyDaySummary = { userId: currentUser.id, critical, ts: Date.now() };
          setMyDayCriticalCount(critical);
        }}
      />
    )}
    </>
  );
}
