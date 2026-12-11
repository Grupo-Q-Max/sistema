import { useEffect, useMemo, useState } from 'react';
import {
  History,
  RefreshCw,
  User,
  Building2,
  FileCheck2,
  PauseCircle,
  PlayCircle,
  Edit3,
  PlusCircle,
  MessageSquare,
} from 'lucide-react';
import { API } from '../api';
import './CompanyHistoryTimeline.css';

export interface CompanyHistoryEvent {
  id: string;
  userName?: string | null;
  userEmail?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  details?: any;
  createdAt: string;
}

interface CompanyHistoryTimelineProps {
  companyId: string;
  companyName?: string;
}

const ACTION_META: Record<
  string,
  { label: string; tone: 'blue' | 'green' | 'amber' | 'red' | 'purple' }
> = {
  CRIOU_EMPRESA: { label: 'Empresa cadastrada', tone: 'green' },
  ATUALIZOU_EMPRESA: { label: 'Cadastro atualizado', tone: 'blue' },
  SUSPENDEU_EMPRESA: { label: 'Serviços suspensos', tone: 'amber' },
  REATIVOU_EMPRESA: { label: 'Empresa reativada', tone: 'green' },
  RESTAUROU_EMPRESA: { label: 'Empresa restaurada', tone: 'green' },
  EXCLUIU_EMPRESA: { label: 'Saída / Inativação', tone: 'red' },
  ATUALIZOU_RESPONSAVEL: { label: 'Responsável alterado', tone: 'purple' },
  ATRIBUIU_RESPONSAVEL_EM_MASSA: { label: 'Responsável atribuído em lote', tone: 'purple' },
  ATUALIZOU_OBSERVACAO: { label: 'Observação atualizada', tone: 'blue' },
  ATUALIZOU_FECHAMENTO: { label: 'Fechamento atualizado', tone: 'green' },
  ATUALIZOU_COLUNA_FECHAMENTO: { label: 'Coluna de fechamento alterada', tone: 'green' },
  ATUALIZOU_BPO_FISCAL: { label: 'BPO Fiscal atualizado', tone: 'green' },
  ATUALIZOU_BPO: { label: 'BPO Financeiro atualizado', tone: 'green' },
};

function formatActionLabel(action: string): { label: string; tone: 'blue' | 'green' | 'amber' | 'red' | 'purple' } {
  const key = String(action || '').toUpperCase();
  if (ACTION_META[key]) return ACTION_META[key];
  const clean = key.replace(/_/g, ' ').toLowerCase();
  return {
    label: clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Alteração registrada',
    tone: 'blue',
  };
}

function summarizeDetails(details: any): string[] {
  if (!details || typeof details !== 'object') return [];
  const lines: string[] = [];

  if (details.columnKey) {
    const newVal =
      typeof details.newValue === 'object' && details.newValue !== null
        ? details.newValue.status || JSON.stringify(details.newValue)
        : details.newValue;
    lines.push(`Coluna "${details.columnKey}" → ${newVal || '(vazio)'}`);
  }
  if (details.sector) lines.push(`Setor: ${details.sector}`);
  if (details.reason) lines.push(`Motivo: ${details.reason}`);
  if (details.taxRegime) lines.push(`Regime: ${details.taxRegime}`);
  if (details.exitDate) lines.push(`Data de saída: ${details.exitDate}`);
  if (Array.isArray(details.changedFields) && details.changedFields.length > 0) {
    lines.push(`Campos alterados: ${details.changedFields.slice(0, 8).join(', ')}`);
  }
  if (details.notes && typeof details.notes === 'string') {
    lines.push(`Obs.: ${details.notes.slice(0, 140)}${details.notes.length > 140 ? '…' : ''}`);
  }
  return lines;
}

export function CompanyHistoryTimeline({ companyId }: CompanyHistoryTimelineProps) {
  const [events, setEvents] = useState<CompanyHistoryEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterScope, setFilterScope] = useState<'ALL' | 'CADASTRO' | 'FECHAMENTO'>('ALL');

  const fetchHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API}/api/companies/${companyId}/history`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível carregar o histórico.');
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch (err: any) {
      setError(err?.message || 'Erro ao carregar histórico.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (companyId) void fetchHistory();
  }, [companyId]);

  const filteredEvents = useMemo(() => {
    if (filterScope === 'ALL') return events;
    return events.filter((ev) => {
      const isClosing =
        ev.entityId !== companyId ||
        String(ev.entity || '').toUpperCase().includes('FECHAMENTO') ||
        String(ev.action || '').toUpperCase().includes('FECHAMENTO') ||
        String(ev.action || '').toUpperCase().includes('BPO');
      return filterScope === 'FECHAMENTO' ? isClosing : !isClosing;
    });
  }, [events, filterScope, companyId]);

  const renderIcon = (action: string) => {
    const up = String(action || '').toUpperCase();
    if (up.includes('SUSPEND')) return <PauseCircle size={14} />;
    if (up.includes('REATIV') || up.includes('RESTAUR')) return <PlayCircle size={14} />;
    if (up.includes('CRIOU')) return <PlusCircle size={14} />;
    if (up.includes('FECHAMENTO') || up.includes('COLUNA') || up.includes('BPO')) return <FileCheck2 size={14} />;
    if (up.includes('OBSERV')) return <MessageSquare size={14} />;
    if (up.includes('EMPRESA')) return <Building2 size={14} />;
    return <Edit3 size={14} />;
  };

  return (
    <div className="company-timeline-wrap">
      <div className="company-timeline-toolbar">
        <div className="company-timeline-pills">
          <button
            type="button"
            className={`ct-pill${filterScope === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setFilterScope('ALL')}
          >
            Todos ({events.length})
          </button>
          <button
            type="button"
            className={`ct-pill${filterScope === 'CADASTRO' ? ' is-active' : ''}`}
            onClick={() => setFilterScope('CADASTRO')}
          >
            Cadastro
          </button>
          <button
            type="button"
            className={`ct-pill${filterScope === 'FECHAMENTO' ? ' is-active' : ''}`}
            onClick={() => setFilterScope('FECHAMENTO')}
          >
            Fechamentos
          </button>
        </div>

        <button
          type="button"
          className="ct-refresh-btn"
          onClick={() => void fetchHistory()}
          disabled={loading}
          title="Atualizar histórico"
        >
          <RefreshCw size={13} className={loading ? 'ct-spin' : ''} />
          Atualizar
        </button>
      </div>

      {loading ? (
        <div className="company-timeline-state">Carregando linha do tempo...</div>
      ) : error ? (
        <div className="company-timeline-state is-error">{error}</div>
      ) : filteredEvents.length === 0 ? (
        <div className="company-timeline-state">
          <History size={28} style={{ opacity: 0.35, marginBottom: 6 }} />
          <div>Nenhuma alteração registrada ainda para este filtro.</div>
        </div>
      ) : (
        <ol className="company-timeline-list">
          {filteredEvents.map((ev) => {
            const meta = formatActionLabel(ev.action);
            const lines = summarizeDetails(ev.details);
            const dt = new Date(ev.createdAt);
            const formattedDate = isNaN(dt.getTime())
              ? ''
              : dt.toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

            return (
              <li key={ev.id} className="company-timeline-item">
                <div className={`ct-dot is-${meta.tone}`}>{renderIcon(ev.action)}</div>
                <div className="ct-card">
                  <div className="ct-card-top">
                    <strong className={`ct-action is-${meta.tone}`}>{meta.label}</strong>
                    <span className="ct-date">{formattedDate}</span>
                  </div>
                  <div className="ct-actor">
                    <User size={12} />
                    <span>{ev.userName || ev.userEmail || 'Sistema'}</span>
                  </div>
                  {lines.length > 0 && (
                    <div className="ct-details">
                      {lines.map((line, idx) => (
                        <div key={idx} className="ct-detail-line">
                          {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
