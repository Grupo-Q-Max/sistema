import { useEffect, useMemo, useRef, useState } from 'react';
import { FileCheck2, FileWarning, FileText } from 'lucide-react';
import {
  formatAccountingDocumentation,
  parseAccountingDocumentation,
  type AccountingDocumentationStatus,
} from '../config/accountingColumns';

interface Props {
  value: any;
  disabled?: boolean;
  onSave: (nextVal: string) => Promise<void>;
  ariaLabel?: string;
}

export function AccountingDocumentationInput({ value, disabled, onSave, ariaLabel }: Props) {
  const parsed = useMemo(() => parseAccountingDocumentation(value), [value]);
  const [status, setStatus] = useState<AccountingDocumentationStatus>(parsed.status);
  const [noteDraft, setNoteDraft] = useState(parsed.note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const lastSavedVal = useRef<string>(formatAccountingDocumentation(parsed.status, parsed.note));

  useEffect(() => {
    setStatus(parsed.status);
    setNoteDraft(parsed.note);
    lastSavedVal.current = formatAccountingDocumentation(parsed.status, parsed.note);
  }, [value, parsed.status, parsed.note]);

  async function persist(nextStatus: AccountingDocumentationStatus, nextNote: string) {
    const finalVal = formatAccountingDocumentation(
      nextStatus,
      nextStatus === 'PARTICULARIDADE' ? nextNote : ''
    );
    if (finalVal === lastSavedVal.current) return;
    lastSavedVal.current = finalVal;
    setSaving(true);
    setError('');
    try {
      await onSave(finalVal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar documentação');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(nextRaw: string) {
    const nextStatus = (
      ['CADASTRADO ONVIO', 'PENDENTE', 'PARTICULARIDADE'].includes(nextRaw) ? nextRaw : ''
    ) as AccountingDocumentationStatus;
    setStatus(nextStatus);

    if (nextStatus !== 'PARTICULARIDADE') {
      setNoteDraft('');
      await persist(nextStatus, '');
      return;
    }

    await persist(nextStatus, noteDraft);
    requestAnimationFrame(() => noteInputRef.current?.focus());
  }

  async function handleNoteBlur(targetNote: string) {
    if (status !== 'PARTICULARIDADE') return;
    await persist('PARTICULARIDADE', targetNote);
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
          onChange={(e) => void handleStatusChange(e.target.value)}
        >
          <option value="">Selecione...</option>
          <option value="CADASTRADO ONVIO">CADASTRADO ONVIO</option>
          <option value="PENDENTE">PENDENTE</option>
          <option value="PARTICULARIDADE">PARTICULARIDADE</option>
        </select>
      </div>

      {status === 'PARTICULARIDADE' && (
        <div className="accounting-doc-note-box">
          <textarea
            ref={noteInputRef}
            rows={2}
            className="accounting-doc-note-textarea"
            value={noteDraft}
            placeholder="Descreva a particularidade..."
            disabled={disabled || saving}
            onChange={(e) => setNoteDraft(e.target.value)}
            onBlur={(e) => void handleNoteBlur(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.currentTarget.blur();
              }
            }}
            title={noteDraft || 'Informe a particularidade desta empresa'}
          />
        </div>
      )}

      {saving && <span className="accounting-input-hint saving">Salvando...</span>}
      {error && (
        <span className="accounting-input-hint error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
