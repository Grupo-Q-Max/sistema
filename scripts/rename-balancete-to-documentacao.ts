import 'dotenv/config';
import mariadb from 'mariadb';

async function main() {
  const u = new URL(process.env.DATABASE_URL!);
  const conn = await mariadb.createConnection({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    ssl: { rejectUnauthorized: false },
  });

  try {
    const res = await conn.query(
      "UPDATE departmentcolumn SET name = 'Documentação', columnKey = 'cont_balancete' WHERE department = 'CONTABIL' AND (columnKey = 'cont_balancete' OR LOWER(TRIM(name)) = 'balancete')"
    );
    console.log('Colunas atualizadas no banco:', res.affectedRows);

    const check = await conn.query(
      "SELECT id, department, name, columnKey, inputType, isActive FROM departmentcolumn WHERE department = 'CONTABIL' AND columnKey = 'cont_balancete'"
    );
    console.table(check);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
