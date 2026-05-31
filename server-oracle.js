// server-oracle.js
require('dotenv').config();
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const db = require('./db/oracle');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret';

// helper to convert Oracle DATE to ISO
function toIsoString(d) {
  if (!d) return null;
  return new Date(d).toISOString();
}

app.use(express.json());
app.use(cors());
app.use(express.static('public'));

async function start() {
  try {
    await db.initPool();
    console.log('Oracle pool initialized');
  } catch (err) {
    console.error('Failed to initialize Oracle pool. Check ORACLE_* env vars and Instant Client.', err);
    process.exit(1);
  }

  // auth middleware
  function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });
    jwt.verify(token, JWT_SECRET, (err, user) => {
      if (err) return res.status(403).json({ error: 'Invalid token' });
      req.user = user;
      next();
    });
  }

  // REGISTER
  app.post('/api/register', async (req, res) => {
    const { email, username, password } = req.body;
    if (!email || !username || !password) return res.status(400).json({ error: 'All fields required' });
    const conn = await db.getConnection();
    try {
      const check = await conn.execute('SELECT user_id FROM users WHERE email = :e OR username = :u', { e: email, u: username });
      if (check.rows && check.rows.length) return res.status(400).json({ error: 'Email or username already exists' });
      const hashed = await bcrypt.hash(password, 10);
      const seq = await conn.execute('SELECT seq_users.NEXTVAL AS id FROM dual');
      const userId = seq.rows[0].ID;
      await conn.execute('INSERT INTO users (user_id, email, username, password, created_at) VALUES (:id, :email, :username, :pwd, SYSDATE)', { id: userId, email, username, pwd: hashed }, { autoCommit: true });
      return res.json({ success: true, message: 'User registered' });
    } catch (err) {
      console.error('Register error', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // LOGIN (email or username)
  app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email/username and password required' });
    const conn = await db.getConnection();
    try {
      const r = await conn.execute('SELECT user_id, username, email, password FROM users WHERE email = :e OR username = :e', { e: email });
      if (!r.rows || r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
      const row = r.rows[0];
      const user = { user_id: row.USER_ID, username: row.USERNAME, email: row.EMAIL, password: row.PASSWORD };
      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(400).json({ error: 'Invalid password' });
      const token = jwt.sign({ userId: user.user_id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '1d' });
      return res.json({ success: true, token, username: user.username, userId: user.user_id });
    } catch (err) {
      console.error('Login error', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // POST CONFESSION
  app.post('/api/confessions', authenticateToken, async (req, res) => {
    const { content, displayUsername } = req.body;
    if (!content || !content.trim()) return res.status(400).json({ error: 'Content required' });
    const conn = await db.getConnection();
    try {
      const seq = await conn.execute('SELECT seq_confessions.NEXTVAL AS id FROM dual');
      const id = seq.rows[0].ID;
      const snapshot = displayUsername ? req.user.username : 'Anonymous';
      await conn.execute('INSERT INTO confessions (confession_id, user_id, content, display_username, username_snapshot, likes_count, created_at) VALUES (:cid, :userid, :content, :disp, :snapshot, 0, SYSDATE)', {
        cid: id, userid: req.user.userId, content, disp: displayUsername ? 1 : 0, snapshot
      }, { autoCommit: true });
      return res.json({ success: true, confessionId: id, message: 'Confession posted' });
    } catch (err) {
      console.error('Post confession', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // DELETE CONFESSION
  app.delete('/api/confessions/:id', authenticateToken, async (req, res) => {
    const cid = parseInt(req.params.id, 10);
    const conn = await db.getConnection();
    try {
      // Check ownership
      const check = await conn.execute('SELECT user_id FROM confessions WHERE confession_id = :cid', { cid });
      if (!check.rows || check.rows.length === 0) return res.status(404).json({ error: 'Confession not found' });

      const ownerId = check.rows[0].USER_ID;
      if (ownerId !== req.user.userId) {
        return res.status(403).json({ error: 'You can only delete your own posts' });
      }

      // Delete related data first
      await conn.execute('DELETE FROM likes WHERE confession_id = :cid', { cid }, { autoCommit: true });
      await conn.execute('DELETE FROM comments WHERE confession_id = :cid', { cid }, { autoCommit: true });

      // Delete confession
      await conn.execute('DELETE FROM confessions WHERE confession_id = :cid', { cid }, { autoCommit: true });

      return res.json({ success: true, message: 'Confession deleted' });
    } catch (err) {
      console.error('Delete confession', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // GET CONFESSIONS
  app.get('/api/confessions', authenticateToken, async (req, res) => {
    const conn = await db.getConnection();
    try {
      console.log('Executing GET /api/confessions');
      const rows = await conn.execute('SELECT confession_id, user_id, content, username_snapshot, likes_count, created_at FROM confessions ORDER BY created_at DESC');
      console.log('DB Result Rows:', rows.rows ? rows.rows.length : 'undefined');
      if (rows.rows && rows.rows.length > 0) {
        console.log('Sample Row:', rows.rows[0]);
      }

      const results = (rows.rows || []).map(r => ({
        confessionId: r.CONFESSION_ID,
        userId: r.USER_ID,
        content: r.CONTENT,
        username: r.USERNAME_SNAPSHOT,
        likesCount: r.LIKES_COUNT,
        createdAt: toIsoString(r.CREATED_AT),
        userLiked: false,
        commentsCount: 0,
        canMessage: r.USERNAME_SNAPSHOT !== 'Anonymous'
      }));

      // compute likes for current user
      const ids = results.map(r => r.confessionId);
      if (ids.length) {
        const binds = {};
        const inList = ids.map((id, idx) => { const k = 'id' + idx; binds[k] = id; return ':' + k; }).join(',');
        const likesRes = await conn.execute(`SELECT confession_id FROM likes WHERE user_id = :userid AND confession_id IN (${inList})`, { userid: req.user.userId, ...binds });
        const likedSet = new Set((likesRes.rows || []).map(r => r.CONFESSION_ID));
        results.forEach(r => { r.userLiked = likedSet.has(r.confessionId); });
      }

      // comment counts
      const cc = await conn.execute('SELECT confession_id, COUNT(*) AS cnt FROM comments GROUP BY confession_id');
      const cmap = new Map((cc.rows || []).map(r => [r.CONFESSION_ID, r.CNT]));
      results.forEach(r => r.commentsCount = cmap.get(r.confessionId) || 0);

      console.log('Sending results:', results.length);
      return res.json({ success: true, confessions: results });
    } catch (err) {
      console.error('Get confessions error:', err);
      return res.status(500).json({ error: 'Server error: ' + err.message });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // LIKE TOGGLE
  app.post('/api/confessions/:id/like', authenticateToken, async (req, res) => {
    const cid = parseInt(req.params.id, 10);
    const conn = await db.getConnection();
    try {
      const conf = await conn.execute('SELECT confession_id FROM confessions WHERE confession_id = :cid', { cid });
      if (!conf.rows || conf.rows.length === 0) return res.status(404).json({ error: 'Confession not found' });
      const exists = await conn.execute('SELECT like_id FROM likes WHERE user_id = :userid AND confession_id = :cid', { userid: req.user.userId, cid });
      if (exists.rows && exists.rows.length) {
        await conn.execute('DELETE FROM likes WHERE user_id = :userid AND confession_id = :cid', { userid: req.user.userId, cid }, { autoCommit: true });
        await conn.execute('UPDATE confessions SET likes_count = NVL(likes_count,0) - 1 WHERE confession_id = :cid', { cid }, { autoCommit: true });
        return res.json({ success: true, liked: false });
      } else {
        const seq = await conn.execute('SELECT seq_likes.NEXTVAL AS id FROM dual');
        const lid = seq.rows[0].ID;
        await conn.execute('INSERT INTO likes (like_id, user_id, confession_id, created_at) VALUES (:id, :userid, :cid, SYSDATE)', { id: lid, userid: req.user.userId, cid }, { autoCommit: true });
        await conn.execute('UPDATE confessions SET likes_count = NVL(likes_count,0) + 1 WHERE confession_id = :cid', { cid }, { autoCommit: true });
        return res.json({ success: true, liked: true });
      }
    } catch (err) {
      console.error('Like toggle', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // COMMENTS
  app.post('/api/confessions/:id/comments', authenticateToken, async (req, res) => {
    const cid = parseInt(req.params.id, 10);
    const { content } = req.body;
    if (!content || !content.trim()) return res.status(400).json({ error: 'Comment required' });
    const conn = await db.getConnection();
    try {
      const seq = await conn.execute('SELECT seq_comments.NEXTVAL AS id FROM dual');
      const id = seq.rows[0].ID;
      await conn.execute('INSERT INTO comments (comment_id, user_id, confession_id, content, username_snapshot, created_at) VALUES (:id, :userid, :cid, :content, :uname, SYSDATE)', {
        id, userid: req.user.userId, cid, content, uname: req.user.username
      }, { autoCommit: true });
      return res.json({ success: true, commentId: id });
    } catch (err) {
      console.error('Add comment', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  app.get('/api/confessions/:id/comments', authenticateToken, async (req, res) => {
    const cid = parseInt(req.params.id, 10);
    const conn = await db.getConnection();
    try {
      const rows = await conn.execute('SELECT comment_id, username_snapshot, content, created_at FROM comments WHERE confession_id = :cid ORDER BY created_at', { cid });
      const comments = (rows.rows || []).map(r => ({ commentId: r.COMMENT_ID, username: r.USERNAME_SNAPSHOT, content: r.CONTENT, createdAt: toIsoString(r.CREATED_AT) }));
      return res.json({ success: true, comments });
    } catch (err) {
      console.error('Get comments', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // MESSAGES
  app.post('/api/messages', authenticateToken, async (req, res) => {
    const { receiverUsername, content } = req.body;
    if (!receiverUsername || !content) return res.status(400).json({ error: 'Missing fields' });
    const conn = await db.getConnection();
    try {
      const r = await conn.execute('SELECT user_id FROM users WHERE username = :uname', { uname: receiverUsername });
      if (!r.rows || r.rows.length === 0) return res.status(404).json({ error: 'Receiver not found' });
      const receiver_id = r.rows[0].USER_ID;
      const seq = await conn.execute('SELECT seq_messages.NEXTVAL AS id FROM dual');
      const id = seq.rows[0].ID;
      await conn.execute('INSERT INTO messages (message_id, sender_id, receiver_id, content, is_read, created_at) VALUES (:id, :sender, :receiver, :content, 0, SYSDATE)', { id, sender: req.user.userId, receiver: receiver_id, content }, { autoCommit: true });
      return res.json({ success: true, message: 'Message sent' });
    } catch (err) {
      console.error('Send message', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  app.get('/api/conversations', authenticateToken, async (req, res) => {
    const conn = await db.getConnection();
    try {
      const rows = await conn.execute('SELECT sender_id, receiver_id, content, created_at FROM messages WHERE sender_id = :userid OR receiver_id = :userid ORDER BY created_at DESC', { userid: req.user.userId });
      const convMap = new Map();
      for (const r of rows.rows || []) {
        const sender = r.SENDER_ID, receiver = r.RECEIVER_ID;
        const other = (sender === req.user.userId) ? receiver : sender;
        if (!convMap.has(other)) {
          const ures = await conn.execute('SELECT username FROM users WHERE user_id = :id', { id: other });
          const username = (ures.rows && ures.rows[0]) ? ures.rows[0].USERNAME : 'Unknown';
          convMap.set(other, { userId: other, username, lastMessage: r.CONTENT, unreadCount: 0 });
        }
      }
      for (const [otherId, rec] of convMap.entries()) {
        const u = await conn.execute('SELECT COUNT(*) AS cnt FROM messages WHERE receiver_id = :userid AND sender_id = :other AND is_read = 0', { userid: req.user.userId, other: otherId });
        rec.unreadCount = u.rows[0].CNT || 0;
      }
      return res.json({ success: true, conversations: Array.from(convMap.values()) });
    } catch (err) {
      console.error('Get conv', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  app.get('/api/messages/:username', authenticateToken, async (req, res) => {
    const username = req.params.username;
    const conn = await db.getConnection();
    try {
      const r = await conn.execute('SELECT user_id FROM users WHERE username = :uname', { uname: username });
      if (!r.rows || r.rows.length === 0) return res.status(404).json({ error: 'User not found' });
      const otherId = r.rows[0].USER_ID;
      const msgs = await conn.execute('SELECT message_id, sender_id, content, created_at FROM messages WHERE (sender_id = :me AND receiver_id = :other) OR (sender_id = :other AND receiver_id = :me) ORDER BY created_at', { me: req.user.userId, other: otherId });
      await conn.execute('UPDATE messages SET is_read = 1 WHERE receiver_id = :me AND sender_id = :other AND is_read = 0', { me: req.user.userId, other: otherId }, { autoCommit: true });
      const out = (msgs.rows || []).map(m => ({ messageId: m.MESSAGE_ID, senderId: m.SENDER_ID, content: m.CONTENT, createdAt: toIsoString(m.CREATED_AT), isSent: m.SENDER_ID === req.user.userId }));
      return res.json({ success: true, messages: out });
    } catch (err) {
      console.error('Get messages', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // SEARCH
  app.get('/api/search', authenticateToken, async (req, res) => {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ success: true, results: [] });
    const conn = await db.getConnection();
    try {
      const r = await conn.execute("SELECT confession_id, content, username_snapshot, created_at FROM confessions WHERE LOWER(content) LIKE '%' || LOWER(:q) || '%'", { q });
      const results = (r.rows || []).map(rr => ({ confessionId: rr.CONFESSION_ID, content: rr.CONTENT, username: rr.USERNAME_SNAPSHOT, createdAt: toIsoString(rr.CREATED_AT) }));
      return res.json({ success: true, results });
    } catch (err) {
      console.error('Search', err);
      return res.status(500).json({ error: 'Server error' });
    } finally {
      try { await conn.close(); } catch (e) { }
    }
  });

  // HEALTH
  app.get('/api/health', (req, res) => res.json({ success: true, ok: true }));

  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start().catch(err => { console.error('Fatal start error', err); process.exit(1); });
