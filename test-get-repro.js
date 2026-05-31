require('dotenv').config();
const oracledb = require('oracledb');
const jwt = require('jsonwebtoken');

async function testGetConfessions() {
    console.log('Testing GET confessions...');

    // Oracle setup
    const libDir = process.env.ORACLE_LIBDIR;
    if (libDir) {
        try {
            oracledb.initOracleClient({ libDir });
        } catch (err) { }
    }
    oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

    let conn;
    try {
        conn = await oracledb.getConnection({
            user: process.env.ORACLE_USER,
            password: process.env.ORACLE_PASSWORD,
            connectString: process.env.ORACLE_CONNECT || 'localhost/XE'
        });
        console.log('Connected to Oracle.');

        // 1. Get a user to simulate auth
        console.log('Fetching a user for auth...');
        const users = await conn.execute('SELECT user_id, username, email FROM users WHERE ROWNUM = 1');
        if (!users.rows || users.rows.length === 0) {
            console.error('No users found in DB. Cannot test authenticated GET.');
            return;
        }
        const user = users.rows[0];
        console.log('Using user:', user);

        // 2. Simulate logic of GET /api/confessions from server-oracle.js
        console.log('Executing query used in GET /api/confessions...');

        try {
            const rows = await conn.execute('SELECT confession_id, user_id, content, username_snapshot, likes_count, created_at FROM confessions ORDER BY created_at DESC');
            console.log(`Found ${rows.rows ? rows.rows.length : 0} confessions.`);

            if (rows.rows && rows.rows.length > 0) {
                console.log('First confession:', rows.rows[0]);
            }

            // Check mapping logic
            const results = (rows.rows || []).map(r => ({
                confessionId: r.CONFESSION_ID,
                userId: r.USER_ID,
                content: r.CONTENT,
                username: r.USERNAME_SNAPSHOT,
                likesCount: r.LIKES_COUNT,
                createdAt: r.CREATED_AT, // ignoring toIsoString for now
            }));
            console.log('Mapped results successfully.');

        } catch (qErr) {
            console.error('Query failed:', qErr);
        }

    } catch (err) {
        console.error('Error:', err);
    } finally {
        if (conn) {
            try { await conn.close(); } catch (e) { }
        }
    }
}

testGetConfessions();
