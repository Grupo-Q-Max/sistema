import { useMemo, useState } from 'react';
import { FileCheck2, FileWarning, FileText, NotebookPen } from 'lucide-react';
import {
  DOCUMENTATION_OPTIONS,
  parseAccountingDocumentation,
  type AccountingDocumentationStatus,
} from '../config/accountingColumns';

interface Props {
  value: unknown;
  disabled?: boolean;
  onSave: (nextVal: string) => Promise<void>;
  onOpenNote: (note: string) => void;
  ariaLabel?: string;
}

export function AccountingDocumentationInput({ value, disabled, onSave, onOpenNote, ariaLabel }: Props) {
  const parsed = useMemo(() => parseAccountingDocumentation(value), [value]);
  const [savingStatus, setSavingStatus] = useState<AccountingDocumentationStatus | null>(null);
  const [error, setError] = useState('');
  const saving = savingStatus !== null;
  const status = savingStatus ?? parsed.status;

  function openNote() {
    setError('');
    onOpenNote(parsed.note);
  }

  async function handleStatusChange(nextStatus: AccountingDocumentationStatus) {
    if (nextStatus === 'PARTICULARIDADE') {
      openNote();
      return;
    }
    if (nextStatus === parsed.status) return;

    setSavingStatus(nextStatus);
    setError('');
    try {
      await onSave(nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar documentação');
    } finally {
      setSavingStatus(null);
    }
  }

  const statusClass =
    status === 'CADASTRADO ONVIO'
      ? 'doc-status-onvio'
      : status === 'PENDENTE'
        ? 'doc-status-pending'
        : status === 'PARTICULARIDADE'
          ? 'doc-status-particularidade'
          : 'doc-status-none';

  const renderIcon = () => {
    if (status === 'CADASTRADO ONVIO') return <FileCheck2 size={13} className="doc-status-icon" />;
    if (status === 'PENDENTE') return <FileWarning size={13} className="doc-status-icon" />;
    return <FileText size={13} className="doc-status-icon" />;
  };

  return (
    <div className={`accounting-doc-cell ${statusClass} notranslate`}>
      <div className="accounting-doc-select-row">
        {renderIcon()}
        <select
          className={`accounting-doc-dropdown ${statusClass}`}
          value={status}
          disabled={disabled || saving}
          aria-label={ariaLabel || 'Documentação'}
          onChange={(e) => void handleStatusChange(e.target.value as AccountingDocumentationStatus)}
        >
          <option value="">Selecione...</option>
          {DOCUMENTATION_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
        {status === 'PARTICULARIDADE' && (
          <button
            type="button"
            className="copy-badge-btn accounting-doc-note-button"
            aria-label="Abrir particularidade"
            aria-haspopup="dialog"
            title="Abrir particularidade"
            disabled={saving}
            onClick={openNote}
          >
            <NotebookPen size={15} />
          </button>
        )}
      </div>

      {saving && <span className="accounting-input-hint saving">Salvando...</span>}
      {error && (
        <span className="accounting-input-hint error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
