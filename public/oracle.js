// db/oracle.js
const oracledb = require('oracledb');

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = true; // autocommit for simplicity; adjust for transactions

let pool;

async function initPool(config) {
  if (pool) return pool;
  pool = await oracledb.createPool({
    user: config.user,
    password: config.password,
    connectString: config.connectString,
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

module.exports = {
  initPool,
  getConnection,
  oracledb
};
