require('dotenv').config();
const db = require('./db/oracle');

async function check() {
    try {
        await db.initPool();
        const conn = await db.getConnection();

        console.log('--- DB CHECK START ---');
        // Count
        const countRes = await conn.execute('SELECT COUNT(*) AS cnt FROM confessions');
        console.log('Total Confessions:', countRes.rows[0].CNT);

        // List last 5 (Oracle 10g friendly)
        const rows = await conn.execute('SELECT * FROM (SELECT * FROM confessions ORDER BY created_at DESC) WHERE ROWNUM <= 5');
        console.log('Last 5 rows:', rows.rows);
        console.log('--- DB CHECK END ---');

        await conn.close();
    } catch (err) {
        console.error('DB Check Error:', err);
    }
}

check();
