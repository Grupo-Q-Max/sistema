import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isColumnReplicable,
  isNotApplicable,
  replicatedData,
} from '../server/monthRollover';

describe('Virada de Competência — Replicação N/A e N/TEM', () => {
  it('identifica N/A e N/TEM tanto em strings quanto em objetos com status', () => {
    assert.equal(isNotApplicable('N/A'), true);
    assert.equal(isNotApplicable(' n/tem '), true);
    assert.equal(isNotApplicable('NÃO TEM'), true);
    assert.equal(isNotApplicable('NAO TEM'), true);
    assert.equal(isNotApplicable({ status: 'N/A' }), true);
    assert.equal(isNotApplicable({ status: 'N/TEM' }), true);

    assert.equal(isNotApplicable('OK'), false);
    assert.equal(isNotApplicable('CONCLUIDO'), false);
    assert.equal(isNotApplicable({ status: 'OK' }), false);
    assert.equal(isNotApplicable({ status: 'PENDENCIA' }), false);
    assert.equal(isNotApplicable(''), false);
    assert.equal(isNotApplicable(null), false);
  });

  it('replica N/A e N/TEM, mas NÃO replica OK/CONCLUIDO quando coluna tem replicates=false', () => {
    const period = new Date(Date.UTC(2026, 11, 1)); // 12/2026
    const columns = [
      { id: 'c1', columnKey: 'cush_col_1', name: 'Coluna 1', department: 'CUSHMAN', replicates: false, inputType: 'TEXT' },
      { id: 'c2', columnKey: 'cush_col_2', name: 'Coluna 2', department: 'CUSHMAN', replicates: false, inputType: 'TEXT' },
      { id: 'c3', columnKey: 'cush_col_3', name: 'Coluna 3', department: 'CUSHMAN', replicates: false, inputType: 'TEXT' },
      { id: 'c4', columnKey: 'cush_col_4', name: 'Coluna 4', department: 'CUSHMAN', replicates: true, inputType: 'TEXT' },
    ];

    const source = {
      cush_col_1: 'N/A',
      cush_col_2: { status: 'N/TEM' },
      cush_col_3: 'OK',
      cush_col_4: 'Valor configurado para replicar',
    };

    const copied = replicatedData(columns, source, {}, period, false);

    assert.equal(copied.cush_col_1, 'N/A');
    assert.deepEqual(copied.cush_col_2, { status: 'N/TEM' });
    assert.equal(copied.cush_col_3, undefined, 'OK não deve ser replicado quando replicates=false');
    assert.equal(copied.cush_col_4, 'Valor configurado para replicar');
  });

  it('não sobrescreve valor já preenchido no destino quando overwriteReplicating=false', () => {
    const period = new Date(Date.UTC(2026, 11, 1));
    const columns = [
      { id: 'c1', columnKey: 'cush_col_1', name: 'Coluna 1', department: 'CUSHMAN', replicates: false, inputType: 'TEXT' },
    ];

    const source = { cush_col_1: 'N/A' };
    const target = { cush_col_1: '10/12/2026' };

    const copied = replicatedData(columns, source, target, period, false);
    assert.deepEqual(copied, {});
  });

  it('reconhece colunas estruturais conhecidas (ex.: dp_qtde_funcionarios) como replicáveis', () => {
    assert.equal(isColumnReplicable({ columnKey: 'dp_qtde_funcionarios', replicates: false }), true);
    assert.equal(isColumnReplicable({ columnKey: 'cush_observacao', replicates: false }), true);
    assert.equal(isColumnReplicable({ columnKey: 'cush_iss', replicates: false }, 'cush_iss', 'OK'), false);
    assert.equal(isColumnReplicable({ columnKey: 'cush_iss', replicates: false }, 'cush_iss', 'N/TEM'), true);
  });
});
