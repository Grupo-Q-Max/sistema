import { useState, useEffect, useMemo, useRef } from 'react';
import { Clock, Flag } from 'lucide-react';
import {
  parseAccountingPriority,
  formatAccountingPriority,
} from '../config/accountingColumns';

interface Props {
  value: any;
  disabled?: boolean;
  onSave: (nextVal: string) => Promise<void>;
  ariaLabel?: string;
}

export function AccountingPriorityInput({ value, disabled, onSave, ariaLabel }: Props) {
  const parsed = useMemo(() => parseAccountingPriority(value), [value]);
  const [level, setLevel] = useState<'' | '1' | '2' | '3'>(parsed.level);
  const [noteDraft, setNoteDraft] = useState(parsed.note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const noteInputRef = useRef<HTMLInputElement>(null);
  const lastSavedVal = useRef<string>(formatAccountingPriority(parsed.level, parsed.note));

  useEffect(() => {
    setLevel(parsed.level);
    setNoteDraft(parsed.note);
    lastSavedVal.current = formatAccountingPriority(parsed.level, parsed.note);
  }, [value, parsed.level, parsed.note]);

  async function persist(nextLevel: '' | '1' | '2' | '3', nextNote: string) {
    const finalVal = formatAccountingPriority(nextLevel, nextLevel ? nextNote : '');
    if (finalVal === lastSavedVal.current) return;
    lastSavedVal.current = finalVal;
    setSaving(true);
    setError('');
    try {
      await onSave(finalVal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar prioridade');
    } finally {
      setSaving(false);
    }
  }

  async function handleLevelChange(nextRaw: string) {
    const nextLevel = (['1', '2', '3'].includes(nextRaw) ? nextRaw : '') as '' | '1' | '2' | '3';
    setLevel(nextLevel);
    if (!nextLevel) {
      setNoteDraft('');
      await persist('', '');
      return;
    }
    await persist(nextLevel, noteDraft);
    // Foca automaticamente o campo de prazo/observação quando o usuário define um nível pela primeira vez
    if (!noteDraft) {
      requestAnimationFrame(() => noteInputRef.current?.focus());
    }
  }

  async function handleNoteBlur(targetNote: string) {
    if (!level) return;
    await persist(level, targetNote);
  }

  const levelClass =
    level === '3'
      ? 'priority-level-3'
      : level === '2'
      ? 'priority-level-2'
      : level === '1'
      ? 'priority-level-1'
      : 'priority-none';

  return (
    <div className={`accounting-priority-cell ${levelClass} notranslate`}>
      <div className="accounting-priority-select-row">
        <Flag size={13} className="priority-flag-icon" />
        <select
          className={`accounting-priority-dropdown ${levelClass}`}
          value={level}
          disabled={disabled || saving}
          aria-label={ariaLabel || 'Prioridade Contábil'}
          onChange={e => void handleLevelChange(e.target.value)}
        >
          <option value="">Sem prioridade</option>
          <option value="3">Nível 3</option>
          <option value="2">Nível 2</option>
          <option value="1">Nível 1</option>
        </select>
      </div>

      {level && (
        <div className="accounting-priority-note-panel">
          <Clock size={12} className="priority-note-icon" />
          <input
            ref={noteInputRef}
            type="text"
            className="accounting-priority-note-input"
            value={noteDraft}
            placeholder="Prazo ou obs. (ex: até dia 10)..."
            disabled={disabled || saving}
            onChange={e => setNoteDraft(e.target.value)}
            onBlur={e => void handleNoteBlur(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            title={noteDraft || 'Informe um prazo ou observação para esta prioridade'}
          />
        </div>
      )}

      {saving && <span className="accounting-input-hint saving">Salvando...</span>}
      {error && <span className="accounting-input-hint error" role="alert">{error}</span>}
    </div>
  );
}
