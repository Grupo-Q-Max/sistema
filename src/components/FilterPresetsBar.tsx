import { useEffect, useState } from 'react';
import { Bookmark, Plus, X, Check } from 'lucide-react';
import {
  deleteFilterPreset,
  loadFilterPresets,
  presetMatchesFilters,
  saveFilterPreset,
  type FilterPreset,
} from '../utils/filterPresets';
import { showToast } from '../utils/toast';
import './FilterPresetsBar.css';

interface FilterPresetsBarProps<T extends Record<string, any>> {
  screenKey: string;
  userId?: string | null;
  currentFilters: T;
  onApply: (filters: T) => void;
}

export function FilterPresetsBar<T extends Record<string, any>>({
  screenKey,
  userId,
  currentFilters,
  onApply,
}: FilterPresetsBarProps<T>) {
  const [presets, setPresets] = useState<FilterPreset<T>[]>(() =>
    loadFilterPresets<T>(screenKey, userId)
  );
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');

  useEffect(() => {
    setPresets(loadFilterPresets<T>(screenKey, userId));
  }, [screenKey, userId]);

  const handleSave = () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      showToast('Digite um nome para o filtro salvo.', 'warning');
      return;
    }
    const updated = saveFilterPreset(screenKey, userId, trimmed, currentFilters);
    setPresets(updated);
    setDraftName('');
    setAdding(false);
    showToast(`Filtro "${trimmed}" salvo!`, 'success');
  };

  const handleDelete = (preset: FilterPreset<T>) => {
    const updated = deleteFilterPreset<T>(screenKey, userId, preset.id);
    setPresets(updated);
    showToast(`Filtro "${preset.name}" removido.`, 'info');
  };

  return (
    <div className="filter-presets-bar">
      <span className="filter-presets-label" title="Atalhos salvos para esta tela">
        <Bookmark size={13} />
        <span>Filtros salvos:</span>
      </span>

      <div className="filter-presets-pills">
        {presets.map((preset) => {
          const isActive = presetMatchesFilters(preset.filters, currentFilters);
          return (
            <div key={preset.id} className={`filter-preset-chip${isActive ? ' is-active' : ''}`}>
              <button
                type="button"
                className="filter-preset-apply"
                onClick={() => onApply(preset.filters)}
                title={`Aplicar filtro salvo: ${preset.name}`}
              >
                {preset.name}
              </button>
              <button
                type="button"
                className="filter-preset-del"
                onClick={() => handleDelete(preset)}
                title={`Remover "${preset.name}"`}
                aria-label={`Remover filtro ${preset.name}`}
              >
                <X size={11} />
              </button>
            </div>
          );
        })}

        {adding ? (
          <div className="filter-preset-form">
            <input
              type="text"
              placeholder="Nome do filtro (ex: Simples pendentes)"
              value={draftName}
              maxLength={40}
              autoFocus
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === 'Escape') {
                  setAdding(false);
                  setDraftName('');
                }
              }}
            />
            <button
              type="button"
              className="filter-preset-confirm"
              onClick={handleSave}
              title="Salvar filtro"
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              className="filter-preset-cancel"
              onClick={() => {
                setAdding(false);
                setDraftName('');
              }}
              title="Cancelar"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="filter-preset-add-btn"
            onClick={() => setAdding(true)}
            title="Salvar combinação atual de filtros como atalho de 1 clique"
          >
            <Plus size={12} />
            <span>Salvar filtro atual</span>
          </button>
        )}
      </div>
    </div>
  );
}
