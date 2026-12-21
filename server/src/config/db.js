import mysql from 'mysql2/promise';

function toPostgresSql(source) {
  let output = '';
  let parameter = 1;
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === "'") {
      output += char;
      if (quoted && source[index + 1] === "'") {
        output += source[index + 1];
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === '`') {
      output += '"';
    } else if (!quoted && char === '?') {
      output += `$${parameter}`;
      parameter += 1;
    } else {
      output += char;
    }
  }
  return output;
}

function createPostgresFacade(pool) {
  async function run(client, source, params = []) {
    let sql = toPostgresSql(source);
    const insert = sql.match(/^\s*INSERT\s+INTO\s+"?([a-z_]+)"?/i);
    if (insert && insert[1] !== 'stored_file' && !/\bRETURNING\b/i.test(sql)) {
      sql += ' RETURNING id';
    }

    const result = await client.query(sql, params);
    const command = sql.trimStart().split(/\s+/, 1)[0].toUpperCase();
    if (['SELECT', 'SHOW', 'WITH'].includes(command)) {
      return [result.rows, result.fields || []];
    }
    return [{
      affectedRows: result.rowCount || 0,
      insertId: result.rows?.[0]?.id,
    }, result.fields || []];
  }

  return {
    execute(sql, params) {
      return run(pool, sql, params);
    },
    query(sql, params) {
      return run(pool, sql, params);
    },
    async getConnection() {
      const client = await pool.connect();
      return {
        execute(sql, params) {
          return run(client, sql, params);
        },
        query(sql, params) {
          return run(client, sql, params);
        },
        beginTransaction: () => client.query('BEGIN'),
        commit: () => client.query('COMMIT'),
        rollback: () => client.query('ROLLBACK'),
        release: () => client.release(),
      };
    },
  };
}

let database;
if (process.env.NETLIFY_DB_URL) {
  const { getDatabase } = await import('@netlify/database');
  database = createPostgresFacade(getDatabase().pool);
} else {
  // 本地开发继续使用原 MySQL；Netlify 生产环境使用平台注入的 PostgreSQL。
  database = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sign_language_learning',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    timezone: 'Z',
    dateStrings: true,
    ssl: process.env.DB_SSL === 'true'
      ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
      : undefined,
  });
}

export const db = database;
