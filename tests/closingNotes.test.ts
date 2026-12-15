import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legacySectorNote, projectClosingNote } from '../server/closingNotes';
import { replicatedData } from '../server/monthRollover';

test('só recupera a observação do cadastro quando ela pertence ao setor da aba', () => {
  const payroll = { notes: 'Conferir folha', notesScope: 'DP' };
  const general = { notes: 'Lembrete cadastral', notesScope: 'GERAL' };
  const fiscal = { notes: 'Revisar apuração', notesScope: 'FISCAL' };

  assert.equal(projectClosingNote(undefined, payroll, 'DP'), 'Conferir folha');
  assert.equal(projectClosingNote(undefined, payroll, 'CONTABIL'), '');
  assert.equal(projectClosingNote('', general, 'CONTABIL'), '');
  assert.equal(projectClosingNote(undefined, general, 'DP'), '');
  assert.equal(legacySectorNote(payroll, 'FISCAL'), '');
  assert.equal(legacySectorNote(fiscal, 'FISCAL'), 'Revisar apuração');
  assert.equal(legacySectorNote(general, 'FISCAL'), '');
});

test('o texto salvo no fechamento tem prioridade e a exclusão permanece na leitura', () => {
  const oldPayroll = { notes: 'Observação antiga do DP', notesScope: 'DP' };
  const oldAccounting = { notes: 'Observação antiga do Contábil', notesScope: 'CONTABIL' };

  assert.equal(projectClosingNote('Texto atual', oldPayroll, 'DP'), 'Texto atual');
  assert.equal(projectClosingNote('Texto atual', oldAccounting, 'CONTABIL'), 'Texto atual');
  assert.equal(projectClosingNote('', oldAccounting, 'CONTABIL'), oldAccounting.notes);
  assert.equal(projectClosingNote(null, oldPayroll, 'DP'), '');
  assert.equal(projectClosingNote(null, oldAccounting, 'CONTABIL'), '');
});

test('a virada do DP preserva a exclusão e a replica para competências novas', () => {
  const columns = [{ id: '1', columnKey: 'dp_observacao', inputType: 'TEXTAREA', replicates: true }];
  const period = new Date(Date.UTC(2026, 11, 1));
  const oldNote = { dp_observacao: 'Observação anterior' };
  const cleared = { dp_observacao: null };

  assert.deepEqual(replicatedData(columns, oldNote, {}, period), oldNote);
  assert.deepEqual(replicatedData(columns, oldNote, cleared, period), {});
  assert.deepEqual(replicatedData(columns, cleared, {}, period), cleared);
  assert.deepEqual(replicatedData(columns, cleared, oldNote, period), {});
});
