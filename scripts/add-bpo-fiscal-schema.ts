import 'dotenv/config';
import mariadb from 'mariadb';

async function main() {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error('DATABASE_URL não definida no .env');
  }
  const url = new URL(rawUrl);
  const database = url.pathname.replace(/^\//, '');

  const conn = await mariadb.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // 1. Descobrir nomes exatos das tabelas
    const tableRows: Array<{ TABLE_NAME: string }> = await conn.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?`,
      [database]
    );
    const tableByLower = new Map<string, string>(
      tableRows.map((r) => [r.TABLE_NAME.toLowerCase(), r.TABLE_NAME])
    );

    const companyTable = tableByLower.get('company');
    if (!companyTable) throw new Error('Tabela Company não encontrada');

    // 2. Adicionar hasBpoFiscal e bpoFiscalConfig em Company se não existirem
    const companyCols: Array<{ Field: string; Type: string }> = await conn.query(
      `SHOW COLUMNS FROM \`${companyTable}\``
    );
    const colNames = new Set(companyCols.map((c) => c.Field));

    if (!colNames.has('hasBpoFiscal')) {
      console.log(`Adicionando coluna hasBpoFiscal em ${companyTable}...`);
      await conn.query(
        `ALTER TABLE \`${companyTable}\` ADD COLUMN \`hasBpoFiscal\` BOOLEAN NOT NULL DEFAULT FALSE`
      );
    } else {
      console.log(`Coluna hasBpoFiscal já existe em ${companyTable}.`);
    }

    if (!colNames.has('bpoFiscalConfig')) {
      console.log(`Adicionando coluna bpoFiscalConfig em ${companyTable}...`);
      await conn.query(
        `ALTER TABLE \`${companyTable}\` ADD COLUMN \`bpoFiscalConfig\` JSON NULL`
      );
    } else {
      console.log(`Coluna bpoFiscalConfig já existe em ${companyTable}.`);
    }

    // 3. Atualizar ENUMs de ClosingType nas tabelas relacionadas
    const enumTargets: Array<{ tableKey: string; column: string }> = [
      { tableKey: 'closing', column: 'type' },
      { tableKey: 'usersectorpermission', column: 'sector' },
      { tableKey: 'companyresponsible', column: 'sector' },
      { tableKey: 'departmentcolumn', column: 'department' },
    ];

    for (const target of enumTargets) {
      const tbl = tableByLower.get(target.tableKey);
      if (!tbl) continue;

      const cols: Array<{ Field: string; Type: string; Null: string; Default: string | null }> =
        await conn.query(`SHOW COLUMNS FROM \`${tbl}\` LIKE ?`, [target.column]);

      if (!cols.length) continue;
      const col = cols[0];
      const typeStr = String(col.Type || '');

      if (typeStr.toLowerCase().startsWith('enum(') && !typeStr.includes("'BPO_FISCAL'")) {
        const newEnum = typeStr.replace(/\)$/, ",'BPO_FISCAL')");
        const nullClause = col.Null === 'YES' ? 'NULL' : 'NOT NULL';
        const defaultClause = col.Default !== null ? `DEFAULT '${col.Default}'` : '';
        const sql = `ALTER TABLE \`${tbl}\` MODIFY COLUMN \`${target.column}\` ${newEnum} ${nullClause} ${defaultClause}`.trim();
        console.log(`Atualizando ENUM em ${tbl}.${target.column}...`);
        await conn.query(sql);
      } else {
        console.log(`ENUM em ${tbl}.${target.column} já atualizado (${typeStr}).`);
      }
    }

    console.log('Migração BPO Fiscal concluída com sucesso!');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Erro na migração BPO Fiscal:', err);
  process.exit(1);
});
