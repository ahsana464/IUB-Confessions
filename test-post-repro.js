require('dotenv').config();
const oracledb = require('oracledb');

async function testConfessionPost() {
    console.log('Starting confession post reproduction (FIXED BINDS)...');

    // Oracle setup
    const libDir = process.env.ORACLE_LIBDIR;
    if (libDir) {
        try {
            oracledb.initOracleClient({ libDir });
        } catch (err) {
            // ignore if already init
        }
    }
    oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
    oracledb.autoCommit = true;

    let conn;
    try {
        conn = await oracledb.getConnection({
            user: process.env.ORACLE_USER,
            password: process.env.ORACLE_PASSWORD,
            connectString: process.env.ORACLE_CONNECT || 'localhost/XE'
        });
        console.log('Connected to Oracle.');

        // Re-use or create user
        const testUserEmail = `test_${Date.now()}@example.com`;
        const testUsername = `tester_${Date.now()}`;

        const seqUser = await conn.execute('SELECT seq_users.NEXTVAL AS id FROM dual');
        const userId = seqUser.rows[0].ID;

        await conn.execute(
            'INSERT INTO users (user_id, email, username, password, created_at) VALUES (:u_id, :email, :username, :pwd, SYSDATE)',
            { u_id: userId, email: testUserEmail, username: testUsername, pwd: 'hash_placeholder' }
        );
        console.log(`User created with ID: ${userId}`);

        // Post confession
        const content = "Fixed bind variables test.";
        const displayUsername = false;
        const snapshot = displayUsername ? testUsername : 'Anonymous';

        const seqConf = await conn.execute('SELECT seq_confessions.NEXTVAL AS id FROM dual');
        const confId = seqConf.rows[0].ID;

        // FIXED BIND NAMES: :id -> :cid, :uid -> :uid_val
        // Actually, let's just use very distinct names
        console.log('Executing INSERT statement with safe bind names...');
        await conn.execute(
            'INSERT INTO confessions (confession_id, user_id, content, display_username, username_snapshot, likes_count, created_at) VALUES (:cid, :userid, :content, :disp, :snapshot, 0, SYSDATE)',
            {
                cid: confId,
                userid: userId,
                content: content,
                disp: displayUsername ? 1 : 0,
                snapshot: snapshot
            }
        );

        console.log('✅ Confession posted successfully!');

    } catch (err) {
        console.error('❌ Error reproducing issue:', err);
    } finally {
        if (conn) {
            try { await conn.close(); } catch (e) { }
        }
    }
}

testConfessionPost();
