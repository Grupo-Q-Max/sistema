import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hasSectorPermission, isUserResponsibleForCompany } from '../src/config/companyPermissions';

describe('CompanyPermissions — Permissões de Setor e Responsável', () => {
  it('libera tudo para ADMIN e SOCIO', () => {
    const admin = { id: 'u1', role: 'ADMIN', active: true };
    const socio = { id: 'u2', role: 'SOCIO', active: true };
    assert.equal(hasSectorPermission(admin, 'BPO_FISCAL', true), true);
    assert.equal(hasSectorPermission(socio, 'BPO', true), true);
  });

  it('bloqueia usuário inativo mesmo se for ADMIN', () => {
    const inactive = { id: 'u1', role: 'ADMIN', active: false };
    assert.equal(hasSectorPermission(inactive, 'FISCAL', false), false);
  });

  it('permite fallback de FISCAL para BPO_FISCAL quando sem permissão explícita', () => {
    const fiscalUser = { id: 'u3', role: 'FISCAL', active: true, sectorPermissions: [] };
    assert.equal(hasSectorPermission(fiscalUser, 'BPO_FISCAL', true), true);
    assert.equal(hasSectorPermission(fiscalUser, 'DP', false), false);
  });

  it('respeita permissão explícita NONE em BPO_FISCAL mesmo para usuário FISCAL', () => {
    const restricted = {
      id: 'u4',
      role: 'FISCAL',
      active: true,
      sectorPermissions: [{ sector: 'BPO_FISCAL', access: 'NONE' }],
    };
    assert.equal(hasSectorPermission(restricted, 'BPO_FISCAL', false), false);
  });

  it('reconhece responsável FISCAL como responsável válido em BPO_FISCAL', () => {
    const user = { id: 'u5', role: 'FISCAL', active: true };
    const company = {
      responsibles: [{ userId: 'u5', sector: 'FISCAL' }],
    };
    assert.equal(isUserResponsibleForCompany(user, company, 'BPO_FISCAL'), true);
    assert.equal(isUserResponsibleForCompany(user, company, 'DP'), false);
  });
});
