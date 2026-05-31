require('dotenv').config();
const oracledb = require('oracledb');

async function test() {
    console.log('Testing connection with config:');
    console.log('User:', process.env.ORACLE_USER);
    console.log('Connect String:', process.env.ORACLE_CONNECT);
    console.log('LibDir:', process.env.ORACLE_LIBDIR || 'Not set');

    try {
        const conn = await oracledb.getConnection({
            user: process.env.ORACLE_USER,
            password: process.env.ORACLE_PASSWORD,
            connectString: process.env.ORACLE_CONNECT
        });
        console.log('✅ Connection successful!');
        await conn.close();
    } catch (err) {
        console.error('❌ Connection failed:', err);
    }
}

test();
