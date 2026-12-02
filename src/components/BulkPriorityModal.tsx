import { useState, useEffect, type FormEvent } from 'react';
import { Flag, X, Check, AlertCircle, Building2, Clock } from 'lucide-react';
import { API_URL as API } from '../api';
import { installmentHeaders } from '../config/installments';
import {
  formatAccountingPriority,
  parseAccountingPriority,
} from '../config/accountingColumns';
import { ButtonSpinner } from './LoadingSkeleton';
import type { CurrentUser } from '../types/auth';
import './BulkAssignResponsibleModal.css';

export interface BulkPriorityRowItem {
  closingId: string;
  company: { id: string; name: string; code?: string | null };
  columnsData: Record<string, any>;
}

export interface BulkPriorityModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedRows: BulkPriorityRowItem[];
  skippedCount?: number;
  currentUser?: CurrentUser | null;
  onSuccess: (
    updatedMap: Map<string, { columnsData: Record<string, any>; calculatedStatus: string; progressPercent: number }>,
    levelLabel: string
  ) => void;
}

const PRIORITY_LEVEL_OPTIONS: Array<{ value: '' | '3' | '2' | '1'; label: string }> = [
  { value: '3', label: 'Nível 3 (Máxima)' },
  { value: '2', label: 'Nível 2 (Média)' },
  { value: '1', label: 'Nível 1 (Normal)' },
  { value: '', label: 'Sem prioridade (Remover)' },
];

export function BulkPriorityModal({
  isOpen,
  onClose,
  selectedRows,
  skippedCount = 0,
  currentUser,
  onSuccess,
}: BulkPriorityModalProps) {
  const [level, setLevel] = useState<'' | '3' | '2' | '1'>('3');
  const [noteMode, setNoteMode] = useState<'KEEP' | 'SET' | 'CLEAR'>('KEEP');
  const [noteText, setNoteText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setProgress({ done: 0, total: 0 });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedRows.length === 0) {
      setError('Nenhuma empresa editável selecionada.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setProgress({ done: 0, total: selectedRows.length });

    const updatedMap = new Map<
      string,
      { columnsData: Record<string, any>; calculatedStatus: string; progressPercent: number }
    >();
    const failures: string[] = [];

    try {
      const BATCH_SIZE = 5;
      for (let i = 0; i < selectedRows.length; i += BATCH_SIZE) {
        const batch = selectedRows.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (row) => {
            const existing = parseAccountingPriority(row.columnsData?.cont_prioridade);
            let finalNote = '';
            if (level) {
              if (noteMode === 'KEEP') {
                finalNote = existing.note;
              } else if (noteMode === 'SET') {
                finalNote = noteText.trim();
              } else {
                finalNote = '';
              }
            }
            const nextValue = formatAccountingPriority(level, finalNote);

            const res = await fetch(`${API}/closings/${row.closingId}/column`, {
              method: 'PUT',
              headers: installmentHeaders(currentUser),
              body: JSON.stringify({
                columnKey: 'cont_prioridade',
                columnValue: nextValue,
                userId: currentUser?.id,
                userName: currentUser?.name,
                userEmail: currentUser?.email,
              }),
            });

            const rawText = await res.text();
            let data: any = {};
            try {
              data = rawText ? JSON.parse(rawText) : {};
            } catch {
              data = {};
            }

            if (!res.ok) {
              failures.push(`${row.company.name}: ${data.error || `HTTP ${res.status}`}`);
            } else if (data.closing) {
              updatedMap.set(row.closingId, {
                columnsData: data.closing.columnsData,
                calculatedStatus: data.calculatedStatus,
                progressPercent: data.progressPercent,
              });
            }
            setProgress((prev) => ({ ...prev, done: prev.done + 1 }));
          })
        );
      }

      if (failures.length > 0 && updatedMap.size === 0) {
        throw new Error(failures[0]);
      }

      const label =
        level === '3'
          ? 'Nível 3'
          : level === '2'
          ? 'Nível 2'
          : level === '1'
          ? 'Nível 1'
          : 'Sem prioridade';

      onSuccess(updatedMap, label);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar prioridades em massa.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bulk-assign-backdrop" onClick={() => { if (!submitting) onClose(); }} role="dialog" aria-modal="true">
      <div className="bulk-assign-modal" onClick={(e) => e.stopPropagation()}>
        <div className="bulk-assign-header">
          <div className="bulk-assign-title-group">
            <div className="bulk-assign-icon-box">
              <Flag size={20} />
            </div>
            <div>
              <h3>Alterar Prioridade em Massa</h3>
              <p className="bulk-assign-subtitle">
                Defina a prioridade de <strong>{selectedRows.length}</strong> empresa(s) simultaneamente
              </p>
            </div>
          </div>
          <button
            type="button"
            className="bulk-assign-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="bulk-assign-body">
            {error && (
              <div className="bulk-assign-error">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {skippedCount > 0 && (
              <div
                className="bulk-assign-error"
                style={{
                  background: 'rgba(245, 158, 11, 0.14)',
                  borderColor: 'rgba(251, 191, 36, 0.4)',
                  color: '#fde68a',
                }}
              >
                <AlertCircle size={18} />
                <span>
                  {skippedCount} empresa(s) selecionada(s) não podem ser editadas (suspensas ou sem permissão) e serão ignoradas.
                </span>
              </div>
            )}

            <div className="bulk-form-group">
              <label htmlFor="bulk-priority-level">Nova Prioridade</label>
              <select
                id="bulk-priority-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as '' | '3' | '2' | '1')}
                disabled={submitting}
              >
                {PRIORITY_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value || 'NONE'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {level && (
              <div className="bulk-form-group">
                <label htmlFor="bulk-priority-note-mode" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} />
                  <span>Prazo / Observação da Prioridade</span>
                </label>
                <select
                  id="bulk-priority-note-mode"
                  value={noteMode}
                  onChange={(e) => setNoteMode(e.target.value as 'KEEP' | 'SET' | 'CLEAR')}
                  disabled={submitting}
                >
                  <option value="KEEP">Manter observação atual de cada empresa</option>
                  <option value="SET">Definir mesma observação/prazo para todas</option>
                  <option value="CLEAR">Limpar observação de todas</option>
                </select>
                {noteMode === 'SET' && (
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    disabled={submitting}
                    placeholder="Ex: Entregar até dia 10..."
                    style={{
                      marginTop: 8,
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      background: 'rgba(15, 23, 42, 0.7)',
                      color: '#f8fafc',
                      fontSize: 13,
                    }}
                  />
                )}
              </div>
            )}

            <div className="bulk-companies-preview">
              <div className="preview-header">
                <span>Empresas que serão atualizadas:</span>
                <span className="preview-badge">{selectedRows.length}</span>
              </div>
              <div className="preview-scroll-list">
                {selectedRows.map((r) => (
                  <div key={r.company.id} className="preview-company-chip">
                    <Building2 size={12} />
                    {r.company.code && <span className="preview-code">{r.company.code}</span>}
                    <span className="preview-name">{r.company.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bulk-assign-footer">
            <button type="button" className="btn-cancel" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn-confirm" disabled={submitting || selectedRows.length === 0}>
              {submitting ? (
                <>
                  <ButtonSpinner />
                  <span>
                    Aplicando ({progress.done}/{progress.total})...
                  </span>
                </>
              ) : (
                <>
                  <Check size={16} />
                  <span>Aplicar Prioridade ({selectedRows.length})</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
