import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteFilterPreset,
  loadFilterPresets,
  presetMatchesFilters,
  saveFilterPreset,
} from '../src/utils/filterPresets';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Filtros Salvos (Presets de 1 clique)', () => {
  it('salva, carrega, atualiza pelo mesmo nome e remove presets isolados por usuário e tela', () => {
    const store = createMemoryStorage();

    const afterSave = saveFilterPreset(
      'companies',
      'user-1',
      'Simples Nacional sem cert',
      { filterRegime: 'SIMPLES_NACIONAL', filterCert: 'NAO' },
      store
    );
    assert.equal(afterSave.length, 1);
    assert.equal(afterSave[0].name, 'Simples Nacional sem cert');

    // Outro usuário não enxerga presets do user-1
    assert.equal(loadFilterPresets('companies', 'user-2', store).length, 0);

    // Salvar com mesmo nome (case-insensitive) atualiza em vez de duplicar
    const afterUpdate = saveFilterPreset(
      'companies',
      'user-1',
      'simples nacional sem cert',
      { filterRegime: 'SIMPLES_NACIONAL', filterCert: 'SIM' },
      store
    );
    assert.equal(afterUpdate.length, 1);
    assert.equal(afterUpdate[0].filters.filterCert, 'SIM');

    // Match exato de filtros ativos
    assert.equal(
      presetMatchesFilters(afterUpdate[0].filters, { filterRegime: 'SIMPLES_NACIONAL', filterCert: 'SIM' }),
      true
    );
    assert.equal(
      presetMatchesFilters(afterUpdate[0].filters, { filterRegime: 'MEI', filterCert: 'SIM' }),
      false
    );

    // Remoção
    const afterDelete = deleteFilterPreset('companies', 'user-1', afterUpdate[0].id, store);
    assert.equal(afterDelete.length, 0);
  });
});
