import { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  FileSignature,
  MessageCircle,
  Copy,
  ChevronDown,
  ChevronUp,
  Search,
  ExternalLink,
} from 'lucide-react';
import { API } from '../api';
import type { CurrentUser } from '../types/auth';
import { canUserViewCompany } from '../config/companyPermissions';
import { formatCompanyCode } from '../utils/codeSort';
import { showToast } from '../utils/toast';
import {
  buildExpirationWhatsAppMessage,
  collectExpirationAlerts,
  type ExpirationAlertItem,
  type ExpirationBucket,
  type ExpirationCategory,
} from '../config/expirationAlerts';
import './ExpirationAlertsWidget.css';

interface ExpirationAlertsWidgetProps {
  currentUser?: CurrentUser | null;
  onNavigate: (view: string) => void;
}

type BucketFilter = 'ALL' | ExpirationBucket;
type CategoryFilter = 'ALL' | ExpirationCategory;

export function ExpirationAlertsWidget({ currentUser, onNavigate }: ExpirationAlertsWidgetProps) {
  const [companies, setCompanies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [search, setSearch] = useState('');

  const fetchCompanies = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${API}/api/companies`);
      if (res.ok) {
        const data = await res.json();
        setCompanies(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Erro ao carregar vencimentos de certificados/procurações:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCompanies(false);
  }, []);

  useEffect(() => {
    const handleRealtime = (e: any) => {
      const detail = e.detail;
      if (!detail) return;
      if (
        detail.type === 'COMPANY_CREATED' ||
        detail.type === 'COMPANY_UPDATED' ||
        detail.type === 'COMPANY_DELETED' ||
        detail.type === 'COMPANY_RESTORED'
      ) {
        void fetchCompanies(true);
      }
    };
    window.addEventListener('app-realtime-update', handleRealtime);
    return () => window.removeEventListener('app-realtime-update', handleRealtime);
  }, []);

  const visibleCompanies = useMemo(() => {
    return companies.filter((c) => canUserViewCompany(currentUser, c, null));
  }, [companies, currentUser]);

  const summary = useMemo(() => collectExpirationAlerts(visibleCompanies), [visibleCompanies]);

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    const digits = term.replace(/\D/g, '');
    return summary.items.filter((item) => {
      if (bucketFilter !== 'ALL' && item.bucket !== bucketFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        item.companyName.toLowerCase().includes(term) ||
        item.documentLabel.toLowerCase().includes(term) ||
        item.companyCode.toLowerCase().includes(term) ||
        (digits.length >= 3 && item.cnpj.replace(/\D/g, '').includes(digits))
      );
    });
  }, [summary.items, bucketFilter, categoryFilter, search]);

  const handleOpenBucket = (bucket: BucketFilter) => {
    setBucketFilter(bucket);
    setExpanded(true);
  };

  const handleWhatsApp = (item: ExpirationAlertItem) => {
    const msg = buildExpirationWhatsAppMessage(item);
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCopyMessage = async (item: ExpirationAlertItem) => {
    const msg = buildExpirationWhatsAppMessage(item);
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Mensagem de cobrança copiada (${item.companyName})`, 'success');
    } catch {
      showToast('Não foi possível copiar a mensagem.', 'error');
    }
  };

  const formatUrgencyBadge = (item: ExpirationAlertItem) => {
    if (item.daysRemaining < 0) {
      const abs = Math.abs(item.daysRemaining);
      return { text: `Vencido há ${abs}d`, cls: 'is-expired' };
    }
    if (item.daysRemaining === 0) {
      return { text: 'Vence hoje', cls: 'is-7d' };
    }
    if (item.daysRemaining <= 7) {
      return { text: `Vence em ${item.daysRemaining}d`, cls: 'is-7d' };
    }
    if (item.daysRemaining <= 15) {
      return { text: `Vence em ${item.daysRemaining}d`, cls: 'is-15d' };
    }
    return { text: `Vence em ${item.daysRemaining}d`, cls: 'is-30d' };
  };

  if (loading) return null;

  return (
    <section className="exp-alerts-card">
      <div className="exp-alerts-header">
        <div
          className="exp-alerts-title-block"
          role="button"
          tabIndex={0}
          onClick={() => setExpanded((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded((prev) => !prev);
            }
          }}
        >
          <div className="exp-alerts-icon">
            <ShieldAlert size={20} />
          </div>
          <div>
            <h3>
              Alertas de Vencimento · Certificados & Procurações
              <span className="exp-alerts-total-pill">{summary.total}</span>
            </h3>
            <p>Monitoramento automático de vencidos e próximos 30 dias com cobrança rápida no WhatsApp</p>
          </div>
        </div>

        <div className="exp-alerts-header-actions">
          <div className="exp-alerts-pills">
            <button
              type="button"
              className={`exp-pill is-expired${expanded && bucketFilter === 'EXPIRED' ? ' is-selected' : ''}`}
              onClick={() => handleOpenBucket('EXPIRED')}
              title="Ver documentos já vencidos"
            >
              <strong>{summary.expired}</strong>
              <span>Vencidos</span>
            </button>
            <button
              type="button"
              className={`exp-pill is-7d${expanded && bucketFilter === 'DAYS_7' ? ' is-selected' : ''}`}
              onClick={() => handleOpenBucket('DAYS_7')}
              title="Ver documentos vencendo em até 7 dias"
            >
              <strong>{summary.days7}</strong>
              <span>≤ 7 dias</span>
            </button>
            <button
              type="button"
              className={`exp-pill is-15d${expanded && bucketFilter === 'DAYS_15' ? ' is-selected' : ''}`}
              onClick={() => handleOpenBucket('DAYS_15')}
              title="Ver documentos vencendo entre 8 e 15 dias"
            >
              <strong>{summary.days15}</strong>
              <span>8–15 dias</span>
            </button>
            <button
              type="button"
              className={`exp-pill is-30d${expanded && bucketFilter === 'DAYS_30' ? ' is-selected' : ''}`}
              onClick={() => handleOpenBucket('DAYS_30')}
              title="Ver documentos vencendo entre 16 e 30 dias"
            >
              <strong>{summary.days30}</strong>
              <span>16–30 dias</span>
            </button>
          </div>

          <button
            type="button"
            className="exp-alerts-link-btn"
            onClick={() => onNavigate('certificates')}
            title="Abrir tela completa de Certificados e Procurações"
          >
            <ExternalLink size={14} />
            <span>Tela completa</span>
          </button>

          <button
            type="button"
            className="exp-alerts-toggle-btn"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            title={expanded ? 'Recolher lista' : 'Expandir lista'}
          >
            {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="exp-alerts-body">
          <div className="exp-alerts-toolbar">
            <div className="exp-alerts-search">
              <Search size={14} />
              <input
                type="text"
                placeholder="Buscar empresa, código, CNPJ ou documento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="exp-alerts-filters">
              <select
                value={bucketFilter}
                onChange={(e) => setBucketFilter(e.target.value as BucketFilter)}
                className="exp-alerts-select"
              >
                <option value="ALL">Todas as faixas ({summary.total})</option>
                <option value="EXPIRED">Vencidos ({summary.expired})</option>
                <option value="DAYS_7">Até 7 dias ({summary.days7})</option>
                <option value="DAYS_15">8 a 15 dias ({summary.days15})</option>
                <option value="DAYS_30">16 a 30 dias ({summary.days30})</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                className="exp-alerts-select"
              >
                <option value="ALL">Certificados + Procurações</option>
                <option value="CERTIFICADO">Apenas Certificados</option>
                <option value="PROCURACAO">Apenas Procurações</option>
              </select>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="exp-alerts-empty">
              Nenhum certificado ou procuração encontrado nesta faixa.
            </div>
          ) : (
            <div className="exp-alerts-list">
              {filteredItems.slice(0, 60).map((item) => {
                const badge = formatUrgencyBadge(item);
                return (
                  <div key={item.id} className="exp-alert-row">
                    <div className="exp-alert-company">
                      {item.companyCode && (
                        <span className="exp-alert-code">{formatCompanyCode(item.companyCode)}</span>
                      )}
                      <div className="exp-alert-company-info">
                        <strong>{item.companyName}</strong>
                        <span className="exp-alert-doc">
                          {item.category === 'CERTIFICADO' ? (
                            <KeyRound size={12} />
                          ) : (
                            <FileSignature size={12} />
                          )}
                          {item.documentLabel}
                        </span>
                      </div>
                    </div>

                    <div className="exp-alert-meta">
                      <span className="exp-alert-date">Venc.: {item.expirationDateBr}</span>
                      <span className={`exp-urgency-badge ${badge.cls}`}>{badge.text}</span>
                    </div>

                    <div className="exp-alert-actions">
                      <button
                        type="button"
                        className="exp-btn-copy"
                        onClick={() => void handleCopyMessage(item)}
                        title="Copiar mensagem de cobrança"
                      >
                        <Copy size={13} />
                        <span>Copiar</span>
                      </button>
                      <button
                        type="button"
                        className="exp-btn-whatsapp"
                        onClick={() => handleWhatsApp(item)}
                        title="Abrir WhatsApp com mensagem pronta para cobrar o cliente"
                      >
                        <MessageCircle size={13} />
                        <span>Cobrar no WhatsApp</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredItems.length > 60 && (
                <div className="exp-alerts-more">
                  Exibindo os 60 mais urgentes de {filteredItems.length}.{' '}
                  <button type="button" onClick={() => onNavigate('certificates')}>
                    Abrir tela completa
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
