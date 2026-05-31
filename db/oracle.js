const oracledb = require('oracledb');

const libDir = process.env.ORACLE_LIBDIR;
if (libDir) {
  try {
    oracledb.initOracleClient({ libDir });
  } catch (err) {
    console.warn('initOracleClient warning:', err.message || err);
  }
}

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = true;
oracledb.fetchAsString = [oracledb.CLOB];

let pool;

async function initPool() {
  if (pool) return pool;
  pool = await oracledb.createPool({
    user: process.env.ORACLE_USER,
    password: process.env.ORACLE_PASSWORD,
    connectString: process.env.ORACLE_CONNECT || 'localhost/XE',
    poolMin: 1,
    poolMax: 10,
    poolIncrement: 1
  });
  return pool;
}

async function getConnection() {
  if (!pool) throw new Error('Pool not initialized. Call initPool first.');
  return await pool.getConnection();
}

module.exports = { initPool, getConnection, oracledb };
