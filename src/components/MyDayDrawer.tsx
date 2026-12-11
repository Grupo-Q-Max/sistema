import { useEffect, useMemo, useState } from 'react';
import {
  Sun,
  X,
  RefreshCw,
  Search,
  AlertTriangle,
  Flame,
  KeyRound,
  FileCheck2,
  MailWarning,
  ArrowRight,
  MessageCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { API } from '../api';
import { installmentHeaders } from '../config/installments';
import { formatCompanyCode } from '../utils/codeSort';
import type { CurrentUser } from '../types/auth';
import type { MyDayCategory, MyDayItem, MyDayPriority, MyDayResponse } from '../config/myDay';
import './MyDayDrawer.css';

interface MyDayDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: string) => void;
  currentUser?: CurrentUser | null;
  onCountChange?: (criticalCount: number, totalCount: number) => void;
}

type QuickFilter = 'ALL' | 'CRITICAL' | MyDayCategory;

export function MyDayDrawer({
  isOpen,
  onClose,
  onNavigate,
  currentUser,
  onCountChange,
}: MyDayDrawerProps) {
  const [data, setData] = useState<MyDayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [scope, setScope] = useState<'mine' | 'all' | ''>('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<MyDayPriority, boolean>>({
    CRITICAL: false,
    HIGH: false,
    MEDIUM: true,
  });

  const fetchMyDay = async (silent = false, overrideScope?: 'mine' | 'all') => {
    if (!currentUser) return;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const targetScope = overrideScope ?? scope;
      const qs = targetScope ? `?scope=${targetScope}` : '';
      const res = await fetch(`${API}/api/my-day${qs}`, {
        headers: installmentHeaders(currentUser),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar Meu Dia.');
      setData(json);
      if (!targetScope && json.scope) {
        setScope(json.scope);
      }
      onCountChange?.(json.counts?.critical ?? 0, json.counts?.total ?? 0);
    } catch (err: any) {
      if (!silent) {
        setError(err?.message || 'Não foi possível carregar o Meu Dia.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchMyDay(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleRealtime = () => {
      void fetchMyDay(true);
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('app-realtime-update', handleRealtime);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('app-realtime-update', handleRealtime);
    };
  }, [isOpen, scope]);

  const availableSectors = useMemo(() => {
    if (!data?.items) return [];
    const map = new Map<string, string>();
    for (const item of data.items) {
      if (!map.has(item.sector)) map.set(item.sector, item.sectorLabel);
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [data?.items]);

  const filteredItems = useMemo(() => {
    const list = data?.items || [];
    const term = search.trim().toLowerCase();
    return list.filter((item) => {
      if (quickFilter === 'CRITICAL' && item.priority !== 'CRITICAL') return false;
      if (
        quickFilter !== 'ALL' &&
        quickFilter !== 'CRITICAL' &&
        item.category !== quickFilter
      ) {
        return false;
      }
      if (sectorFilter !== 'ALL' && item.sector !== sectorFilter) return false;
      if (!term) return true;
      return (
        item.companyName.toLowerCase().includes(term) ||
        (item.companyCode && item.companyCode.toLowerCase().includes(term)) ||
        item.title.toLowerCase().includes(term) ||
        item.subtitle.toLowerCase().includes(term) ||
        item.sectorLabel.toLowerCase().includes(term)
      );
    });
  }, [data?.items, quickFilter, sectorFilter, search]);

  const grouped = useMemo(() => {
    const groups: Record<MyDayPriority, MyDayItem[]> = {
      CRITICAL: [],
      HIGH: [],
      MEDIUM: [],
    };
    for (const item of filteredItems) {
      groups[item.priority].push(item);
    }
    return groups;
  }, [filteredItems]);

  if (!isOpen) return null;

  const firstName = (currentUser?.name || currentUser?.email || 'Analista').split(' ')[0];

  const handleScopeSwitch = (nextScope: 'mine' | 'all') => {
    setScope(nextScope);
    void fetchMyDay(false, nextScope);
  };

  const handleOpenItem = (item: MyDayItem) => {
    onClose();
    onNavigate(item.targetView);
  };

  const handleWhatsApp = (item: MyDayItem) => {
    if (!item.whatsappMessage) return;
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(item.whatsappMessage)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const toggleGroup = (priority: MyDayPriority) => {
    setCollapsedGroups((prev) => ({ ...prev, [priority]: !prev[priority] }));
  };

  const renderCategoryIcon = (cat: MyDayCategory) => {
    if (cat === 'DTE') return <MailWarning size={14} />;
    if (cat === 'EXPIRATION') return <KeyRound size={14} />;
    if (cat === 'PENDENCY') return <AlertTriangle size={14} />;
    return <FileCheck2 size={14} />;
  };

  const sections: Array<{
    priority: MyDayPriority;
    title: string;
    subtitle: string;
    cls: string;
  }> = [
    {
      priority: 'CRITICAL',
      title: 'Atenção Imediata',
      subtitle: 'Pendências sinalizadas, DTE urgente e vencimentos em até 7 dias',
      cls: 'is-critical',
    },
    {
      priority: 'HIGH',
      title: 'Prioridade Alta',
      subtitle: 'Vencimentos em 8–15 dias e fechamentos ainda não iniciados',
      cls: 'is-high',
    },
    {
      priority: 'MEDIUM',
      title: 'Fechamentos em Andamento',
      subtitle: 'Empresas já iniciadas aguardando conclusão na competência',
      cls: 'is-medium',
    },
  ];

  return (
    <div className="myday-backdrop" onClick={onClose}>
      <aside
        className="myday-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Meu Dia"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="myday-header">
          <div className="myday-header-left">
            <div className="myday-sun-icon">
              <Sun size={20} />
            </div>
            <div>
              <h2>
                Meu Dia · {firstName}
                {data?.period?.label && (
                  <span className="myday-period-pill">{data.period.label}</span>
                )}
              </h2>
              <p>Suas pendências, vencimentos e fechamentos organizados por prioridade</p>
            </div>
          </div>

          <div className="myday-header-actions">
            <button
              type="button"
              className="myday-icon-btn"
              onClick={() => void fetchMyDay(false)}
              disabled={loading}
              title="Atualizar lista"
            >
              <RefreshCw size={16} className={loading ? 'myday-spin' : ''} />
            </button>
            <button
              type="button"
              className="myday-icon-btn"
              onClick={onClose}
              title="Fechar (ESC)"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {data?.canToggleScope && (
          <div className="myday-scope-bar">
            <button
              type="button"
              className={`myday-scope-btn${scope === 'mine' ? ' is-active' : ''}`}
              onClick={() => handleScopeSwitch('mine')}
              disabled={!data.hasAssignedCompanies}
              title={
                data.hasAssignedCompanies
                  ? 'Mostrar apenas empresas onde você é responsável'
                  : 'Você não possui empresas atribuídas diretamente'
              }
            >
              Minhas empresas
            </button>
            <button
              type="button"
              className={`myday-scope-btn${scope === 'all' ? ' is-active' : ''}`}
              onClick={() => handleScopeSwitch('all')}
            >
              Todo o escritório
            </button>
          </div>
        )}

        {/* KPI Cards clicáveis */}
        {data && (
          <div className="myday-kpi-grid">
            <button
              type="button"
              className={`myday-kpi-card is-critical${quickFilter === 'CRITICAL' ? ' is-selected' : ''}`}
              onClick={() => setQuickFilter(quickFilter === 'CRITICAL' ? 'ALL' : 'CRITICAL')}
            >
              <Flame size={15} />
              <strong>{data.counts.critical}</strong>
              <span>Críticos</span>
            </button>
            <button
              type="button"
              className={`myday-kpi-card is-pendency${quickFilter === 'PENDENCY' ? ' is-selected' : ''}`}
              onClick={() => setQuickFilter(quickFilter === 'PENDENCY' ? 'ALL' : 'PENDENCY')}
            >
              <AlertTriangle size={15} />
              <strong>{data.counts.pendencies}</strong>
              <span>Pendências</span>
            </button>
            <button
              type="button"
              className={`myday-kpi-card is-exp${quickFilter === 'EXPIRATION' ? ' is-selected' : ''}`}
              onClick={() => setQuickFilter(quickFilter === 'EXPIRATION' ? 'ALL' : 'EXPIRATION')}
            >
              <KeyRound size={15} />
              <strong>{data.counts.expirations + data.counts.dte}</strong>
              <span>Venc. / DTE</span>
            </button>
            <button
              type="button"
              className={`myday-kpi-card is-closing${quickFilter === 'CLOSING' ? ' is-selected' : ''}`}
              onClick={() => setQuickFilter(quickFilter === 'CLOSING' ? 'ALL' : 'CLOSING')}
            >
              <FileCheck2 size={15} />
              <strong>{data.counts.closings}</strong>
              <span>Fechamentos</span>
            </button>
          </div>
        )}

        {/* Busca + Filtro por Setor */}
        <div className="myday-toolbar">
          <div className="myday-search">
            <Search size={14} />
            <input
              type="text"
              placeholder="Buscar empresa, código ou pendência..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="myday-select"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
          >
            <option value="ALL">Todos os setores</option>
            {availableSectors.map((sec) => (
              <option key={sec.key} value={sec.key}>
                {sec.label}
              </option>
            ))}
          </select>
        </div>

        {/* Lista organizada por prioridade */}
        <div className="myday-content">
          {loading && !data ? (
            <div className="myday-state">Carregando seu resumo do dia...</div>
          ) : error ? (
            <div className="myday-state is-error">{error}</div>
          ) : filteredItems.length === 0 ? (
            <div className="myday-empty">
              <CheckCircle2 size={40} color="#34d399" />
              <h3>Tudo em dia por aqui!</h3>
              <p>
                Nenhuma pendência ou alerta encontrado para os filtros selecionados.
              </p>
              {(quickFilter !== 'ALL' || sectorFilter !== 'ALL' || search) && (
                <button
                  type="button"
                  className="myday-reset-btn"
                  onClick={() => {
                    setQuickFilter('ALL');
                    setSectorFilter('ALL');
                    setSearch('');
                  }}
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            sections.map((section) => {
              const list = grouped[section.priority];
              if (list.length === 0) return null;
              const isCollapsed = collapsedGroups[section.priority];

              return (
                <div key={section.priority} className={`myday-group ${section.cls}`}>
                  <button
                    type="button"
                    className="myday-group-header"
                    onClick={() => toggleGroup(section.priority)}
                  >
                    <div className="myday-group-title">
                      {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                      <div>
                        <strong>{section.title}</strong>
                        <span>{section.subtitle}</span>
                      </div>
                    </div>
                    <span className="myday-group-count">{list.length}</span>
                  </button>

                  {!isCollapsed && (
                    <div className="myday-group-list">
                      {list.slice(0, 50).map((item) => (
                        <div key={item.id} className="myday-item">
                          <div className="myday-item-top">
                            <div className="myday-item-company">
                              {item.companyCode && (
                                <span className="myday-item-code">
                                  {formatCompanyCode(item.companyCode)}
                                </span>
                              )}
                              <strong>{item.companyName}</strong>
                            </div>
                            <span
                              className="myday-sector-tag"
                              style={{
                                borderColor: `${item.sectorColor}55`,
                                background: `${item.sectorColor}1c`,
                                color: item.sectorColor,
                              }}
                            >
                              {renderCategoryIcon(item.category)}
                              {item.sectorLabel}
                            </span>
                          </div>

                          <div className="myday-item-body">
                            <div className="myday-item-text">
                              <span className="myday-item-title">{item.title}</span>
                              <span className="myday-item-sub">{item.subtitle}</span>
                            </div>

                            <div className="myday-item-actions">
                              <span className={`myday-badge is-${item.priority.toLowerCase()}`}>
                                {item.badgeText}
                              </span>
                              {item.whatsappMessage && (
                                <button
                                  type="button"
                                  className="myday-btn-wa"
                                  onClick={() => handleWhatsApp(item)}
                                  title="Cobrar cliente no WhatsApp"
                                >
                                  <MessageCircle size={13} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="myday-btn-open"
                                onClick={() => handleOpenItem(item)}
                                title={`Abrir ${item.sectorLabel}`}
                              >
                                Abrir <ArrowRight size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                      {list.length > 50 && (
                        <div className="myday-more-note">
                          +{list.length - 50} itens adicionais — use a busca ou o filtro de setor acima.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
