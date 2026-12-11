import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAccountingDocumentation,
  parseAccountingDocumentation,
} from '../src/config/accountingColumns';

describe('Contábil — Documentação (Onvio / Pendente / Particularidade)', () => {
  it('interpreta corretamente valores vazios e status padrão', () => {
    assert.deepEqual(parseAccountingDocumentation(''), { status: '', note: '' });
    assert.deepEqual(parseAccountingDocumentation(null), { status: '', note: '' });
    assert.deepEqual(parseAccountingDocumentation(undefined), { status: '', note: '' });
    assert.deepEqual(parseAccountingDocumentation('CADASTRADO ONVIO'), {
      status: 'CADASTRADO ONVIO',
      note: '',
    });
    assert.deepEqual(parseAccountingDocumentation('  cadastrado onvio  '), {
      status: 'CADASTRADO ONVIO',
      note: '',
    });
    assert.deepEqual(parseAccountingDocumentation('PENDENTE'), {
      status: 'PENDENTE',
      note: '',
    });
  });

  it('interpreta PARTICULARIDADE com e sem texto e preserva textos legados como observação', () => {
    assert.deepEqual(parseAccountingDocumentation('PARTICULARIDADE'), {
      status: 'PARTICULARIDADE',
      note: '',
    });
    assert.deepEqual(parseAccountingDocumentation('PARTICULARIDADE - Envia via e-mail dia 5'), {
      status: 'PARTICULARIDADE',
      note: 'Envia via e-mail dia 5',
    });
    assert.deepEqual(parseAccountingDocumentation('PARTICULARIDADE: Cobrar sócio diretamente'), {
      status: 'PARTICULARIDADE',
      note: 'Cobrar sócio diretamente',
    });
    // Valor antigo de texto livre da coluna Balancete cai como PARTICULARIDADE com a nota preservada
    assert.deepEqual(parseAccountingDocumentation('Balancete mensal até dia 10'), {
      status: 'PARTICULARIDADE',
      note: 'Balancete mensal até dia 10',
    });
  });

  it('formata corretamente para persistência no banco e faz round-trip sem perda', () => {
    assert.equal(formatAccountingDocumentation(''), '');
    assert.equal(formatAccountingDocumentation('CADASTRADO ONVIO', 'ignorar'), 'CADASTRADO ONVIO');
    assert.equal(formatAccountingDocumentation('PENDENTE', 'ignorar'), 'PENDENTE');
    assert.equal(formatAccountingDocumentation('PARTICULARIDADE', ''), 'PARTICULARIDADE');
    assert.equal(
      formatAccountingDocumentation('PARTICULARIDADE', '  Envia pelo Drive  '),
      'PARTICULARIDADE - Envia pelo Drive'
    );

    const formatted = formatAccountingDocumentation('PARTICULARIDADE', 'Cliente usa portal próprio');
    assert.deepEqual(parseAccountingDocumentation(formatted), {
      status: 'PARTICULARIDADE',
      note: 'Cliente usa portal próprio',
    });
  });
});
