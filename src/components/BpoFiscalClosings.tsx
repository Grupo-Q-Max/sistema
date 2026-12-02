import { Fragment, useState, useEffect, useMemo } from 'react';
import {
  Receipt,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  PauseCircle,
  ExternalLink,
  Users,
  Plus,
  Trash2,
  X,
  Save,
  Copy,
  Check,
  Download,
  DollarSign,
  MessageCircle,
  Printer,
  BarChart3,
} from 'lucide-react';
import { API } from '../api';
import { installmentHeaders } from '../config/installments';
import {
  computeBpoFiscalItemAmount,
  computeBpoFiscalTotals,
  formatBrl,
  type BpoFiscalItem,
} from '../config/bpoFiscal';
import { ClosingSectorTabs, hasSectorAccess } from './ClosingSectorTabs';
import { BulkAssignResponsibleModal } from './BulkAssignResponsibleModal';
import { CompanyDetailsModal } from './CompanyDetailsModal';
import { Sidebar } from './Sidebar';
import { showToast } from '../utils/toast';
import type { CurrentUser } from '../types/auth';
import './BpoClosings.css';
import './BpoFiscalClosings.css';

interface Props {
  currentView: string;
  onNavigate: (view: string) => void;
  currentUser?: CurrentUser | null;
  onLogout?: () => void;
}

interface BpoFiscalPrevMonth {
  items: BpoFiscalItem[];
  totalQuantity: number;
  totalAmount: number;
}

interface BpoFiscalHistoryPoint {
  year: number;
  month: number;
  label: string;
  totalAmount: number;
  totalQuantity: number;
}

interface BpoFiscalRow {
  id: string;
  closingId?: string;
  companyId: string;
  company: any;
  responsible: any;
  status: string;
  columnsData: {
    items: BpoFiscalItem[];
    notes?: string;
  };
  totalQuantity: number;
  totalAmount: number;
  prevMonth?: BpoFiscalPrevMonth | null;
  isSuspended?: boolean;
  suspendedReason?: string | null;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function BpoFiscalClosings({ currentView, onNavigate, currentUser, onLogout }: Props) {
  const today = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(today.getUTCFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getUTCMonth() + 1);

  const isCurrentMonth =
    selectedYear === today.getUTCFullYear() && selectedMonth === today.getUTCMonth() + 1;

  const [rows, setRows] = useState<BpoFiscalRow[]>([]);
  const [history6m, setHistory6m] = useState<BpoFiscalHistoryPoint[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);
  const [isBulkResponsibleOpen, setIsBulkResponsibleOpen] = useState(false);
  const [viewCompanyDetails, setViewCompanyDetails] = useState<any | null>(null);

  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);
  const [dirtyRowIds, setDirtyRowIds] = useState<Record<string, boolean>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);

  const canEdit = useMemo(() => {
    return hasSectorAccess(currentUser, 'BPO_FISCAL', true);
  }, [currentUser]);

  const fetchClosings = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `${API}/api/bpo-fiscal-closings?year=${selectedYear}&month=${selectedMonth}`,
        { headers: installmentHeaders(currentUser) }
      );
      if (!res.ok) {
        throw new Error('Falha ao carregar fechamento BPO Fiscal.');
      }
      const data = await res.json();
      const loadedRows: BpoFiscalRow[] = data.rows || [];
      setRows(loadedRows);
      setHistory6m(Array.isArray(data.history6m) ? data.history6m : []);
      setUsers(data.users || []);
      setDirtyRowIds({});
      setExpandedRowIds([]);
    } catch (err) {
      console.error('Erro ao buscar fechamentos BPO Fiscal:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClosings();
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    const onRealtime = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.type === 'COMPANY_UPDATED' || detail?.type === 'BPO_FISCAL_CLOSING_UPDATED') {
        const hasDirty = Object.values(dirtyRowIds).some(Boolean);
        if (!hasDirty) {
          fetchClosings();
        }
      }
    };
    window.addEventListener('app-realtime-update', onRealtime);
    return () => window.removeEventListener('app-realtime-update', onRealtime);
  }, [selectedYear, selectedMonth, dirtyRowIds]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleGoToCurrentMonth = () => {
    setSelectedYear(today.getUTCFullYear());
    setSelectedMonth(today.getUTCMonth() + 1);
  };

  const saveRow = async (
    row: BpoFiscalRow,
    override?: { items?: BpoFiscalItem[]; notes?: string; status?: string }
  ) => {
    const closingId = row.closingId || row.id;
    const nextItems = override?.items ?? row.columnsData.items;
    const nextNotes = override?.notes ?? row.columnsData.notes ?? '';
    const nextStatus = override?.status ?? row.status;

    setSavingRowId(row.id);
    try {
      const res = await fetch(`${API}/api/bpo-fiscal-closings/${closingId}`, {
        method: 'PUT',
        headers: {
          ...installmentHeaders(currentUser),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: nextItems,
          notes: nextNotes,
          status: nextStatus,
          syncConfig: true,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Falha ao salvar fechamento BPO Fiscal.');
      }
      const data = await res.json();
      const updatedItems: BpoFiscalItem[] = data.closing?.columnsData?.items || nextItems;
      const totals = computeBpoFiscalTotals(updatedItems);

      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                status: data.closing?.status || nextStatus,
                columnsData: {
                  ...r.columnsData,
                  items: updatedItems,
                  notes: data.closing?.columnsData?.notes ?? nextNotes,
                },
                totalQuantity: totals.totalQuantity,
                totalAmount: totals.totalAmount,
              }
            : r
        )
      );
      setDirtyRowIds((prev) => ({ ...prev, [row.id]: false }));
      showToast('Fechamento BPO Fiscal salvo com sucesso!', 'success', 2500);
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar alteração.', 'error');
    } finally {
      setSavingRowId(null);
    }
  };

  const updateRowItemsLocal = (rowId: string, updater: (items: BpoFiscalItem[]) => BpoFiscalItem[]) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const nextItems = updater(r.columnsData.items || []);
        const totals = computeBpoFiscalTotals(nextItems);
        return {
          ...r,
          columnsData: { ...r.columnsData, items: nextItems },
          totalQuantity: totals.totalQuantity,
          totalAmount: totals.totalAmount,
        };
      })
    );
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
  };

  const updateRowNotesLocal = (rowId: string, notes: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? { ...r, columnsData: { ...r.columnsData, notes } }
          : r
      )
    );
    setDirtyRowIds((prev) => ({ ...prev, [rowId]: true }));
  };

  const handleResponsibleChange = async (companyId: string, userId: string) => {
    try {
      const res = await fetch(`${API}/api/companies/${companyId}/responsible`, {
        method: 'PUT',
        headers: {
          ...installmentHeaders(currentUser),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          sector: 'BPO_FISCAL',
          actorId: currentUser?.id,
          actorEmail: currentUser?.email,
          actorName: currentUser?.name || currentUser?.email,
        }),
      });
      if (res.ok) {
        const targetUser = users.find((u) => u.id === userId);
        setRows((prev) =>
          prev.map((r) => (r.companyId === companyId ? { ...r, responsible: targetUser || null } : r))
        );
      }
    } catch (err) {
      console.error('Erro ao atualizar responsável:', err);
    }
  };

  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase();
    return rows.filter((r) => {
      const name = (r.company?.name || '').toLowerCase();
      const trade = (r.company?.tradeName || '').toLowerCase();
      const code = (r.company?.code || '').toLowerCase();
      const cnpj = (r.company?.cnpj || '').replace(/\D/g, '');
      const resp = (r.responsible?.name || '').toLowerCase();
      return (
        name.includes(term) ||
        trade.includes(term) ||
        code.includes(term) ||
        cnpj.includes(term) ||
        resp.includes(term)
      );
    });
  }, [rows, searchTerm]);

  const kpis = useMemo(() => {
    const total = rows.length;
    const completed = rows.filter((r) => r.status === 'COMPLETED').length;
    const inProgress = rows.filter((r) => r.status === 'IN_PROGRESS').length;
    const pending = total - completed - inProgress;
    const suspended = rows.filter((r) => r.isSuspended).length;
    const grandTotalAmount = rows.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
    const grandTotalQuantity = rows.reduce((sum, r) => sum + (r.totalQuantity || 0), 0);
    return { total, completed, inProgress, pending, suspended, grandTotalAmount, grandTotalQuantity };
  }, [rows]);

  const toggleExpandRow = (rowId: string) => {
    setExpandedRowIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  };

  const toggleExpandAll = () => {
    if (expandedRowIds.length === filteredRows.length && filteredRows.length > 0) {
      setExpandedRowIds([]);
    } else {
      setExpandedRowIds(filteredRows.map((r) => r.id));
    }
  };

  const toggleSelectRow = (companyId: string) => {
    setSelectedCompanyIds((prev) =>
      prev.includes(companyId) ? prev.filter((id) => id !== companyId) : [...prev, companyId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedCompanyIds.length === filteredRows.length) {
      setSelectedCompanyIds([]);
    } else {
      setSelectedCompanyIds(filteredRows.map((r) => r.companyId));
    }
  };

  const buildBillingMessage = (row: BpoFiscalRow) => {
    const comp = row.company;
    const monthLabel = `${MONTH_NAMES[selectedMonth - 1]}/${selectedYear}`;
    const lines = [
      `*DEMONSTRATIVO BPO FISCAL — ${monthLabel}*`,
      `Empresa: *${comp.name}*${comp.code ? ` (Cód. ${comp.code})` : ''}`,
      comp.cnpj ? `CNPJ: ${comp.cnpj}` : '',
      ``,
      ...row.columnsData.items.map((item) => {
        const amount = computeBpoFiscalItemAmount(item);
        const unitLabel = item.isFixed ? 'Fixo' : `${formatBrl(item.unitValue)}/un.`;
        return `• *${item.description}*: Qtde ${item.quantity} (${unitLabel}) → *${formatBrl(amount)}*`;
      }),
      ``,
      `*TOTAL MÊS:* ${row.totalQuantity} unid. | *Valor a Cobrar: ${formatBrl(row.totalAmount)}*`,
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
    if (row.columnsData.notes) {
      lines.push(`Obs.: ${row.columnsData.notes}`);
    }
    return lines.join('\n');
  };

  const handleCopySummary = (row: BpoFiscalRow) => {
    navigator.clipboard.writeText(buildBillingMessage(row).replace(/\*/g, ''));
    setCopiedRowId(row.id);
    showToast('Resumo copiado para a área de transferência!', 'success', 2000);
    setTimeout(() => setCopiedRowId(null), 2000);
  };

  const handleSendWhatsApp = (row: BpoFiscalRow) => {
    const text = encodeURIComponent(buildBillingMessage(row));
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handlePrintPdf = (row: BpoFiscalRow) => {
    const comp = row.company;
    const monthLabel = `${MONTH_NAMES[selectedMonth - 1]}/${selectedYear}`;
    const escapeHtml = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml = row.columnsData.items
      .map((item) => {
        const amount = computeBpoFiscalItemAmount(item);
        return `
          <tr>
            <td>${escapeHtml(item.description)}</td>
            <td>${item.isFixed ? 'Valor Fixo' : 'Unitário'}</td>
            <td style="text-align:center;font-weight:600">${item.quantity}</td>
            <td style="text-align:right">${item.isFixed ? '—' : formatBrl(item.unitValue)}</td>
            <td style="text-align:right;font-weight:700">${formatBrl(amount)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Demonstrativo BPO Fiscal — ${escapeHtml(comp.name)} (${monthLabel})</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 36px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #059669; padding-bottom: 14px; margin-bottom: 22px; }
    .title { font-size: 20px; font-weight: 800; color: #065f46; margin: 0; }
    .subtitle { font-size: 13px; color: #475569; margin-top: 4px; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    .company-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; }
    .company-box strong { font-size: 15px; display: block; color: #0f172a; }
    .company-box span { font-size: 12px; color: #475569; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #ecfdf5; color: #065f46; text-align: left; padding: 10px; border-bottom: 2px solid #10b981; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    td { padding: 10px; border-bottom: 1px solid #e2e8f0; }
    tfoot td { background: #065f46; color: #fff; font-weight: 800; font-size: 14px; border-bottom: none; }
    .notes { margin-top: 18px; padding: 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; font-size: 12px; color: #78350f; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Demonstrativo de Fechamento — BPO Fiscal</h1>
      <div class="subtitle">Competência: <strong>${escapeHtml(monthLabel)}</strong></div>
    </div>
    <div class="meta">
      Emitido em ${new Date().toLocaleDateString('pt-BR')}
    </div>
  </div>
  <div class="company-box">
    <strong>${escapeHtml(comp.name)}${comp.code ? ` (Cód. ${escapeHtml(comp.code)})` : ''}</strong>
    <span>CNPJ: ${escapeHtml(comp.cnpj || '—')}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>Descrição</th>
        <th>Tipo</th>
        <th style="text-align:center">Qtde</th>
        <th style="text-align:right">Valor Unitário</th>
        <th style="text-align:right">Valor a Cobrar</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="2">TOTAL MÊS</td>
        <td style="text-align:center">${row.totalQuantity}</td>
        <td></td>
        <td style="text-align:right">${formatBrl(row.totalAmount)}</td>
      </tr>
    </tfoot>
  </table>
  ${row.columnsData.notes ? `<div class="notes"><strong>Observações:</strong> ${escapeHtml(row.columnsData.notes)}</div>` : ''}
  <div class="footer">Documento gerado pelo Sistema de Fechamento — BPO Fiscal</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=860,height=680');
    if (!win) {
      showToast('Permita pop-ups no navegador para gerar o PDF.', 'warning');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const getPrevItemQty = (row: BpoFiscalRow, item: BpoFiscalItem): number | null => {
    const prevItems = row.prevMonth?.items;
    if (!Array.isArray(prevItems) || prevItems.length === 0) return null;
    const normDesc = item.description.trim().toUpperCase();
    const match =
      prevItems.find((p) => p.id === item.id) ||
      prevItems.find((p) => p.description.trim().toUpperCase() === normDesc);
    return match ? match.quantity : null;
  };

  const handleExportCsv = () => {
    const header = [
      'Código',
      'Empresa',
      'CNPJ',
      'Competência',
      'Status',
      'Descrição',
      'Tipo',
      'Qtde',
      'Valor Unitário',
      'Valor a Cobrar',
    ];
    const compLabel = `${String(selectedMonth).padStart(2, '0')}/${selectedYear}`;
    const csvRows: string[][] = [header];

    for (const r of filteredRows) {
      const comp = r.company;
      for (const item of r.columnsData.items) {
        const amount = computeBpoFiscalItemAmount(item);
        csvRows.push([
          comp.code || '',
          comp.name || '',
          comp.cnpj || '',
          compLabel,
          r.status,
          item.description,
          item.isFixed ? 'FIXO' : 'UNITÁRIO',
          String(item.quantity).replace('.', ','),
          (item.isFixed ? 0 : item.unitValue).toFixed(2).replace('.', ','),
          amount.toFixed(2).replace('.', ','),
        ]);
      }
      csvRows.push([
        comp.code || '',
        comp.name || '',
        comp.cnpj || '',
        compLabel,
        r.status,
        'TOTAL MÊS',
        '',
        String(r.totalQuantity).replace('.', ','),
        '',
        r.totalAmount.toFixed(2).replace('.', ','),
      ]);
    }

    const csvContent =
      '\uFEFF' +
      csvRows
        .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
        .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fechamento-bpo-fiscal-${selectedYear}-${String(selectedMonth).padStart(2, '0')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bpo-closings-page">
      <Sidebar
        currentView={currentView}
        onNavigate={onNavigate}
        currentUser={currentUser}
        onLogout={onLogout}
      />

      <main className="bpo-closings-container">
        <header className="bpo-header">
          <div className="bpo-header-top">
            <div className="bpo-title-group">
              <div className="bpo-fiscal-title-icon">
                <Receipt size={24} />
              </div>
              <div>
                <h1>Fechamento BPO Fiscal</h1>
                <p>Controle mensal de quantidades, valores unitários fixos e total a cobrar por empresa</p>
              </div>
            </div>

            <div className="bpo-competence-selector">
              <button
                type="button"
                className="bpo-competence-btn"
                onClick={handlePrevMonth}
                title="Mês Anterior"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="bpo-competence-text">
                {MONTH_NAMES[selectedMonth - 1]} / {selectedYear}
                {isCurrentMonth && <span className="bpo-current-month-badge">Mês Atual</span>}
              </div>

              <button
                type="button"
                className="bpo-competence-btn"
                onClick={handleNextMonth}
                title="Próximo Mês"
              >
                <ChevronRight size={18} />
              </button>

              {!isCurrentMonth && (
                <button
                  type="button"
                  className="bpo-btn-icon"
                  style={{ marginLeft: '6px' }}
                  onClick={handleGoToCurrentMonth}
                  title="Ir para o mês atual"
                >
                  <Calendar size={13} />
                  <span>Hoje</span>
                </button>
              )}
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <ClosingSectorTabs sector="BPO_FISCAL" currentUser={currentUser} onNavigate={onNavigate} />
          </div>

          <div className="bpo-kpi-grid">
            <div className="bpo-kpi-card">
              <div className="bpo-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                <Building2 size={20} />
              </div>
              <div className="bpo-kpi-info">
                <strong>{kpis.total}</strong>
                <span>Empresas BPO Fiscal</span>
              </div>
            </div>

            <div className="bpo-kpi-card">
              <div className="bpo-kpi-icon" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
                <CheckCircle2 size={20} />
              </div>
              <div className="bpo-kpi-info">
                <strong>{kpis.completed}</strong>
                <span>Concluídos</span>
              </div>
            </div>

            <div className="bpo-kpi-card">
              <div className="bpo-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                <Clock size={20} />
              </div>
              <div className="bpo-kpi-info">
                <strong>{kpis.inProgress + kpis.pending}</strong>
                <span>Pendentes / Em Progresso</span>
              </div>
            </div>

            <div className="bpo-kpi-card">
              <div className="bpo-kpi-icon" style={{ background: 'rgba(6, 182, 212, 0.15)', color: '#22d3ee' }}>
                <DollarSign size={20} />
              </div>
              <div className="bpo-kpi-info">
                <strong style={{ color: '#34d399' }}>{formatBrl(kpis.grandTotalAmount)}</strong>
                <span>Total a Cobrar ({kpis.grandTotalQuantity} unid.)</span>
              </div>
            </div>
          </div>

          <div className="bpo-toolbar" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div className="bpo-search-box">
              <Search size={16} color="#64748b" />
              <input
                type="text"
                placeholder="Buscar por código, razão social, CNPJ ou responsável..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="bpo-fiscal-toolbar-actions">
              <button
                type="button"
                className="bpo-fiscal-action-btn"
                onClick={() => setShowHistory((v) => !v)}
                style={showHistory ? { borderColor: 'rgba(16, 185, 129, 0.55)', color: '#6ee7b7' } : undefined}
              >
                <BarChart3 size={14} />
                <span>{showHistory ? 'Ocultar Histórico 6M' : 'Histórico 6 Meses'}</span>
              </button>

              <button
                type="button"
                className="bpo-fiscal-action-btn"
                onClick={toggleExpandAll}
                disabled={filteredRows.length === 0}
              >
                {expandedRowIds.length === filteredRows.length && filteredRows.length > 0 ? (
                  <>
                    <ChevronUp size={14} />
                    <span>Recolher Quadros</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} />
                    <span>Expandir Todos</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className="bpo-fiscal-action-btn bpo-fiscal-action-btn--primary"
                onClick={handleExportCsv}
                disabled={filteredRows.length === 0}
              >
                <Download size={14} />
                <span>Exportar Excel (CSV)</span>
              </button>
            </div>
          </div>
        </header>

        {showHistory && history6m.length > 0 && (
          <div className="bpo-fiscal-history-card">
            <div className="bpo-fiscal-history-header">
              <div className="bpo-fiscal-history-title">
                <BarChart3 size={15} color="#34d399" />
                <span>Evolução de Faturamento BPO Fiscal — Últimos 6 Meses</span>
              </div>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Acumulado 6M:{' '}
                <strong style={{ color: '#34d399' }}>
                  {formatBrl(history6m.reduce((s, h) => s + h.totalAmount, 0))}
                </strong>
                {' · '}Clique em um mês para abrir
              </span>
            </div>
            <div className="bpo-fiscal-history-bars">
              {(() => {
                const maxAmount = Math.max(...history6m.map((h) => h.totalAmount), 1);
                return history6m.map((h) => {
                  const isActive = h.year === selectedYear && h.month === selectedMonth;
                  const pct = Math.max(8, Math.round((h.totalAmount / maxAmount) * 100));
                  return (
                    <button
                      key={`${h.year}-${h.month}`}
                      type="button"
                      className={`bpo-fiscal-history-col ${isActive ? 'bpo-fiscal-history-col--active' : ''}`}
                      onClick={() => {
                        setSelectedYear(h.year);
                        setSelectedMonth(h.month);
                      }}
                      title={`${h.label}: ${formatBrl(h.totalAmount)} (${h.totalQuantity} unid.)`}
                    >
                      <span className="bpo-fiscal-history-amount">{formatBrl(h.totalAmount)}</span>
                      <div className="bpo-fiscal-history-track">
                        <div className="bpo-fiscal-history-bar" style={{ height: `${h.totalAmount > 0 ? pct : 6}%` }} />
                      </div>
                      <span className="bpo-fiscal-history-label">{h.label}</span>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {selectedCompanyIds.length > 0 && (
          <div className="bpo-selection-bar">
            <span className="bpo-badge-count">{selectedCompanyIds.length}</span>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>empresa(s) selecionada(s)</span>
            <button
              type="button"
              className="bpo-btn-icon"
              onClick={() => setSelectedCompanyIds([])}
            >
              Desmarcar
            </button>
            <button
              type="button"
              className="bpo-btn-icon"
              style={{ background: '#3b82f6', color: '#fff', borderColor: '#2563eb' }}
              onClick={() => setIsBulkResponsibleOpen(true)}
            >
              <Users size={14} />
              <span>Transferir Responsável</span>
            </button>
          </div>
        )}

        <div className="bpo-table-wrapper">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
              <Clock size={32} style={{ animation: 'spin 1s linear infinite', marginBottom: '12px' }} />
              <p>Carregando fechamento do BPO Fiscal...</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
              <Receipt size={36} style={{ opacity: 0.4, marginBottom: '12px' }} />
              <p>Nenhuma empresa com BPO Fiscal encontrada.</p>
              <p style={{ fontSize: '12px', color: '#64748b' }}>
                Ative a opção <strong>BPO Fiscal</strong> no cadastro da empresa na aba Empresas.
              </p>
            </div>
          ) : (
            <table className="bpo-table">
              <thead>
                <tr>
                  <th style={{ width: '40px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={selectedCompanyIds.length === filteredRows.length && filteredRows.length > 0}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th style={{ width: '80px' }}>Código</th>
                  <th>Empresa</th>
                  <th style={{ width: '170px' }}>Responsável</th>
                  <th>Quadro de Cobrança</th>
                  <th style={{ width: '100px', textAlign: 'center' }}>Qtde Total</th>
                  <th style={{ width: '140px', textAlign: 'right' }}>Total a Cobrar</th>
                  <th style={{ width: '140px', textAlign: 'center' }}>Status</th>
                  <th style={{ width: '125px', textAlign: 'center' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => {
                  const comp = r.company;
                  const isSusp = Boolean(r.isSuspended);
                  const isEditable = canEdit && !isSusp;
                  const isSelected = selectedCompanyIds.includes(comp.id);
                  const isExpanded = expandedRowIds.includes(r.id);
                  const isDirty = Boolean(dirtyRowIds[r.id]);
                  const isSaving = savingRowId === r.id;

                  return (
                    <Fragment key={r.id}>
                      <tr
                        className={isSusp ? 'bpo-row-suspended' : isSelected ? 'bpo-row-selected' : ''}
                      >
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(comp.id)}
                          />
                        </td>

                        <td style={{ fontWeight: 700, color: '#38bdf8' }}>{comp.code || '—'}</td>

                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <strong style={{ color: '#f8fafc' }}>{comp.name}</strong>
                              {isSusp && (
                                <span className="badge-suspended" title={r.suspendedReason || 'Serviços suspensos'}>
                                  <PauseCircle size={10} /> SUSPENSO
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                className="btn-link"
                                style={{
                                  fontSize: '11px',
                                  color: '#38bdf8',
                                  padding: 0,
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                }}
                                onClick={() => setViewCompanyDetails(comp)}
                              >
                                Ver Dados <ExternalLink size={10} />
                              </button>
                              <span style={{ fontSize: '11px', color: '#64748b' }}>{comp.cnpj}</span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <select
                            value={r.responsible?.id || ''}
                            onChange={(e) => handleResponsibleChange(comp.id, e.target.value)}
                            disabled={!isEditable}
                            style={{
                              background: 'rgba(30, 41, 59, 0.8)',
                              border: '1px solid rgba(255, 255, 255, 0.1)',
                              borderRadius: '6px',
                              color: '#fff',
                              padding: '6px 8px',
                              fontSize: '12px',
                              width: '100%',
                              cursor: isEditable ? 'pointer' : 'not-allowed',
                            }}
                          >
                            <option value="">Sem Responsável</option>
                            {users.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name || u.email}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td>
                          <div className="bpo-fiscal-summary-chips">
                            {(r.columnsData.items || []).map((item) => (
                              <span key={item.id} className="bpo-fiscal-chip">
                                {item.description}: <strong>{item.quantity}</strong>
                              </span>
                            ))}
                          </div>
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <span className="bpo-fiscal-qty-badge">{r.totalQuantity}</span>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <span className="bpo-fiscal-amount-badge">{formatBrl(r.totalAmount)}</span>
                          {r.prevMonth && (
                            (() => {
                              const diff = Math.round((r.totalAmount - r.prevMonth.totalAmount + Number.EPSILON) * 100) / 100;
                              const cls =
                                diff > 0
                                  ? 'bpo-fiscal-delta bpo-fiscal-delta--up'
                                  : diff < 0
                                    ? 'bpo-fiscal-delta bpo-fiscal-delta--down'
                                    : 'bpo-fiscal-delta bpo-fiscal-delta--flat';
                              return (
                                <span className={cls} title={`Mês anterior: ${formatBrl(r.prevMonth.totalAmount)}`}>
                                  {diff > 0 ? `+${formatBrl(diff)}` : diff < 0 ? formatBrl(diff) : '= mês ant.'}
                                </span>
                              );
                            })()
                          )}
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <select
                            value={r.status}
                            disabled={!isEditable || isSaving}
                            onChange={(e) => saveRow(r, { status: e.target.value })}
                            style={{
                              background:
                                r.status === 'COMPLETED'
                                  ? 'rgba(16, 185, 129, 0.2)'
                                  : r.status === 'IN_PROGRESS'
                                    ? 'rgba(245, 158, 11, 0.2)'
                                    : 'rgba(148, 163, 184, 0.18)',
                              color:
                                r.status === 'COMPLETED'
                                  ? '#86efac'
                                  : r.status === 'IN_PROGRESS'
                                    ? '#fcd34d'
                                    : '#cbd5e1',
                              border: '1px solid rgba(255, 255, 255, 0.1)',
                              borderRadius: '6px',
                              padding: '5px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: isEditable ? 'pointer' : 'not-allowed',
                            }}
                          >
                            <option value="PENDING">PENDENTE</option>
                            <option value="IN_PROGRESS">EM PROGRESSO</option>
                            <option value="COMPLETED">CONCLUÍDO</option>
                          </select>
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="bpo-btn-icon"
                            onClick={() => toggleExpandRow(r.id)}
                            style={{
                              background: isExpanded
                                ? 'rgba(16, 185, 129, 0.2)'
                                : 'rgba(255, 255, 255, 0.06)',
                              borderColor: isExpanded
                                ? 'rgba(16, 185, 129, 0.45)'
                                : 'rgba(255, 255, 255, 0.12)',
                              color: isExpanded ? '#6ee7b7' : '#e2e8f0',
                            }}
                          >
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            <span>{isExpanded ? 'Fechar' : 'Quadro'}</span>
                            {isDirty && <span className="bpo-fiscal-dirty-dot" title="Alterações não salvas" />}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr key={`${r.id}-expanded`} className="bpo-fiscal-expanded-row">
                          <td colSpan={9}>
                            <div className="bpo-fiscal-sheet-card">
                              <div className="bpo-fiscal-sheet-header">
                                <div className="bpo-fiscal-sheet-title">
                                  <Receipt size={15} />
                                  <span>
                                    Quadro de Fechamento BPO Fiscal — {comp.name} ({MONTH_NAMES[selectedMonth - 1]}/{selectedYear})
                                  </span>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="bpo-fiscal-action-btn"
                                    onClick={() => handleCopySummary(r)}
                                  >
                                    {copiedRowId === r.id ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                                    <span>{copiedRowId === r.id ? 'Copiado!' : 'Copiar'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="bpo-fiscal-action-btn bpo-fiscal-action-btn--whatsapp"
                                    onClick={() => handleSendWhatsApp(r)}
                                    title="Abrir cobrança formatada no WhatsApp"
                                  >
                                    <MessageCircle size={13} />
                                    <span>WhatsApp</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="bpo-fiscal-action-btn"
                                    onClick={() => handlePrintPdf(r)}
                                    title="Gerar demonstrativo em PDF para enviar ao cliente"
                                  >
                                    <Printer size={13} />
                                    <span>PDF</span>
                                  </button>

                                  {isEditable && (
                                    <button
                                      type="button"
                                      className="bpo-fiscal-action-btn"
                                      onClick={() =>
                                        updateRowItemsLocal(r.id, (items) => [
                                          ...items,
                                          {
                                            id: `item-${Date.now()}`,
                                            description: 'NOVO ITEM',
                                            quantity: 0,
                                            unitValue: 0,
                                            isFixed: false,
                                            fixedValue: 0,
                                          },
                                        ])
                                      }
                                    >
                                      <Plus size={13} />
                                      <span>Adicionar Linha</span>
                                    </button>
                                  )}

                                  {isEditable && (
                                    <button
                                      type="button"
                                      className="bpo-fiscal-action-btn bpo-fiscal-action-btn--primary"
                                      disabled={isSaving}
                                      onClick={() => saveRow(r)}
                                    >
                                      <Save size={13} />
                                      <span>{isSaving ? 'Salvando...' : isDirty ? 'Salvar Alterações' : 'Salvo'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              <table className="bpo-fiscal-sheet-table">
                                <thead>
                                  <tr>
                                    <th style={{ width: '28%' }}>DESCRIÇÃO</th>
                                    <th style={{ width: '15%' }}>TIPO</th>
                                    <th style={{ width: '10%', textAlign: 'center' }} title="Quantidade registrada na competência anterior">MÊS ANT.</th>
                                    <th style={{ width: '12%', textAlign: 'center' }}>QTDE</th>
                                    <th style={{ width: '15%', textAlign: 'right' }}>VALOR UNITÁRIO</th>
                                    <th style={{ width: '15%', textAlign: 'right' }}>VALOR A COBRAR</th>
                                    {isEditable && <th style={{ width: '5%', textAlign: 'center' }} />}
                                  </tr>
                                </thead>
                                <tbody>
                                  {(r.columnsData.items || []).map((item, idx) => {
                                    const amount = computeBpoFiscalItemAmount(item);
                                    const prevQty = getPrevItemQty(r, item);
                                    return (
                                      <tr key={item.id || idx}>
                                        <td>
                                          <input
                                            type="text"
                                            className="bpo-fiscal-input"
                                            value={item.description}
                                            disabled={!isEditable}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              updateRowItemsLocal(r.id, (items) =>
                                                items.map((it, i) =>
                                                  i === idx ? { ...it, description: val } : it
                                                )
                                              );
                                            }}
                                          />
                                        </td>

                                        <td>
                                          <select
                                            className="bpo-fiscal-input"
                                            value={item.isFixed ? 'FIXED' : 'UNIT'}
                                            disabled={!isEditable}
                                            onChange={(e) => {
                                              const isFixed = e.target.value === 'FIXED';
                                              updateRowItemsLocal(r.id, (items) =>
                                                items.map((it, i) =>
                                                  i === idx
                                                    ? {
                                                        ...it,
                                                        isFixed,
                                                        fixedValue: isFixed ? (it.fixedValue || it.unitValue) : 0,
                                                        unitValue: isFixed ? 0 : (it.unitValue || it.fixedValue),
                                                      }
                                                    : it
                                                )
                                              );
                                            }}
                                          >
                                            <option value="FIXED">Valor Fixo</option>
                                            <option value="UNIT">Unitário (× Qtde)</option>
                                          </select>
                                        </td>

                                        <td style={{ textAlign: 'center' }}>
                                          <span className="bpo-fiscal-prev-badge">
                                            {prevQty !== null ? prevQty : '—'}
                                          </span>
                                        </td>

                                        <td>
                                          <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            className="bpo-fiscal-input bpo-fiscal-input--qty"
                                            value={item.quantity}
                                            disabled={!isEditable}
                                            onChange={(e) => {
                                              const val = Math.max(0, Number(e.target.value) || 0);
                                              updateRowItemsLocal(r.id, (items) =>
                                                items.map((it, i) =>
                                                  i === idx ? { ...it, quantity: val } : it
                                                )
                                              );
                                            }}
                                          />
                                        </td>

                                        <td>
                                          {item.isFixed ? (
                                            <input
                                              type="number"
                                              className="bpo-fiscal-input bpo-fiscal-input--money"
                                              value={0}
                                              disabled
                                              title="Item de valor fixo mensal (ex: Contrato)"
                                            />
                                          ) : (
                                            <input
                                              type="number"
                                              min="0"
                                              step="0.01"
                                              className="bpo-fiscal-input bpo-fiscal-input--money"
                                              value={item.unitValue}
                                              disabled={!isEditable}
                                              onChange={(e) => {
                                                const val = Math.max(0, Number(e.target.value) || 0);
                                                updateRowItemsLocal(r.id, (items) =>
                                                  items.map((it, i) =>
                                                    i === idx ? { ...it, unitValue: val } : it
                                                  )
                                                );
                                              }}
                                            />
                                          )}
                                        </td>

                                        <td style={{ textAlign: 'right' }}>
                                          {item.isFixed ? (
                                            <input
                                              type="number"
                                              min="0"
                                              step="0.01"
                                              className="bpo-fiscal-input bpo-fiscal-input--money"
                                              style={{ fontWeight: 700, color: '#34d399' }}
                                              value={item.fixedValue}
                                              disabled={!isEditable}
                                              onChange={(e) => {
                                                const val = Math.max(0, Number(e.target.value) || 0);
                                                updateRowItemsLocal(r.id, (items) =>
                                                  items.map((it, i) =>
                                                    i === idx ? { ...it, fixedValue: val } : it
                                                  )
                                                );
                                              }}
                                            />
                                          ) : (
                                            <strong style={{ color: '#34d399', fontVariantNumeric: 'tabular-nums' }}>
                                              {formatBrl(amount)}
                                            </strong>
                                          )}
                                        </td>

                                        {isEditable && (
                                          <td style={{ textAlign: 'center' }}>
                                            <button
                                              type="button"
                                              disabled={(r.columnsData.items || []).length <= 1}
                                              onClick={() =>
                                                updateRowItemsLocal(r.id, (items) =>
                                                  items.filter((_, i) => i !== idx)
                                                )
                                              }
                                              style={{
                                                background: 'none',
                                                border: 'none',
                                                color:
                                                  (r.columnsData.items || []).length <= 1
                                                    ? '#475569'
                                                    : '#ef4444',
                                                cursor:
                                                  (r.columnsData.items || []).length <= 1
                                                    ? 'not-allowed'
                                                    : 'pointer',
                                              }}
                                              title="Remover linha"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                                <tfoot>
                                  <tr>
                                    <td colSpan={2}>TOTAL MÊS</td>
                                    <td style={{ textAlign: 'center', color: '#94a3b8' }}>
                                      {r.prevMonth ? r.prevMonth.totalQuantity : '—'}
                                    </td>
                                    <td style={{ textAlign: 'center', color: '#7dd3fc' }}>{r.totalQuantity}</td>
                                    <td style={{ textAlign: 'right', fontSize: '11px', color: '#94a3b8', fontWeight: 500 }}>
                                      {r.prevMonth ? `Ant.: ${formatBrl(r.prevMonth.totalAmount)}` : ''}
                                    </td>
                                    <td style={{ textAlign: 'right', color: '#34d399', fontSize: '15px' }}>
                                      {formatBrl(r.totalAmount)}
                                    </td>
                                    {isEditable && <td />}
                                  </tr>
                                </tfoot>
                              </table>

                              <div className="bpo-fiscal-sheet-footer">
                                <input
                                  type="text"
                                  className="bpo-fiscal-notes-input"
                                  placeholder="Observações do mês para esta empresa (opcional)..."
                                  value={r.columnsData.notes || ''}
                                  disabled={!isEditable}
                                  onChange={(e) => updateRowNotesLocal(r.id, e.target.value)}
                                />
                                <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                                  Ao salvar, os valores fixos e unitários ficam gravados como padrão para os próximos meses.
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>

      {isBulkResponsibleOpen && (
        <BulkAssignResponsibleModal
          isOpen={isBulkResponsibleOpen}
          onClose={() => setIsBulkResponsibleOpen(false)}
          selectedCompanyIds={selectedCompanyIds}
          companies={rows.map((r) => r.company)}
          users={users}
          defaultSector="BPO_FISCAL"
          currentUser={currentUser}
          onSuccess={() => {
            setIsBulkResponsibleOpen(false);
            setSelectedCompanyIds([]);
            fetchClosings();
          }}
        />
      )}

      {viewCompanyDetails && (
        <CompanyDetailsModal
          company={viewCompanyDetails}
          onClose={() => setViewCompanyDetails(null)}
        />
      )}
    </div>
  );
}
