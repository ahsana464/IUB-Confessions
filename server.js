
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Storage files
const DB_DIR = path.join(__dirname, 'db');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR);

const USERS_FILE = path.join(DB_DIR, 'users.json');
const CONFESSIONS_FILE = path.join(DB_DIR, 'confessions.json');
const LIKES_FILE = path.join(DB_DIR, 'likes.json');
const COMMENTS_FILE = path.join(DB_DIR, 'comments.json');
const MESSAGES_FILE = path.join(DB_DIR, 'messages.json');

function readJSON(file, defaultVal) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(defaultVal, null, 2));
      return defaultVal;
    }
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw || 'null') || defaultVal;
  } catch (e) {
    console.error('Error reading', file, e);
    return defaultVal;
  }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Load DB
let users = readJSON(USERS_FILE, []);
let confessions = readJSON(CONFESSIONS_FILE, []);
let likes = readJSON(LIKES_FILE, []);
let comments = readJSON(COMMENTS_FILE, []);
let messages = readJSON(MESSAGES_FILE, []);

// ID counters derived from existing data
let userIdCounter = users.reduce((max, u) => Math.max(max, u.user_id), 0) + 1;
let confessionIdCounter = confessions.reduce((max, c) => Math.max(max, c.confession_id), 0) + 1;
let likeIdCounter = likes.reduce((max, l) => Math.max(max, l.like_id), 0) + 1;
let commentIdCounter = comments.reduce((max, c) => Math.max(max, c.comment_id), 0) + 1;
let messageIdCounter = messages.reduce((max, m) => Math.max(max, m.message_id), 0) + 1;

// Middleware
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// Serve index
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Auth middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

// HELPER: persist DB
function persistAll() {
  writeJSON(USERS_FILE, users);
  writeJSON(CONFESSIONS_FILE, confessions);
  writeJSON(LIKES_FILE, likes);
  writeJSON(COMMENTS_FILE, comments);
  writeJSON(MESSAGES_FILE, messages);
}

// ----------------- AUTH -----------------

app.post('/api/register', async (req, res) => {
  const { email, username, password } = req.body;
  if (!email || !username || !password) {
    return res.status(400).json({ error: 'All fields required' });
  }
  if (users.find(u => u.email === email)) {
    return res.status(400).json({ error: 'Email already exists' });
  }
  if (users.find(u => u.username === username)) {
    return res.status(400).json({ error: 'Username already exists' });
  }
  const hashed = await bcrypt.hash(password, 10);
  const newUser = {
    user_id: userIdCounter++,
    email,
    username,
    password: hashed,
    created_at: new Date().toISOString()
  };
  users.push(newUser);
  persistAll();
  res.json({ success: true, message: 'User registered successfully' });
});

app.post('/api/login', async (req, res) => {
  // Accept username or email via 'email' field (frontend compatibility)
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email/username and password required' });

  const user = users.find(u => u.email === email || u.username === email);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: 'Invalid password' });

  const token = jwt.sign({ userId: user.user_id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '1d' });

  res.json({ success: true, token, username: user.username, userId: user.user_id });
});

// ----------------- CONFESSIONS -----------------

app.post('/api/confessions', authenticateToken, (req, res) => {
  const { content, displayUsername } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Content required' });

  const usernameSnapshot = displayUsername ? req.user.username : 'Anonymous';
  const confession = {
    confession_id: confessionIdCounter++,
    user_id: req.user.userId,
    content: content.trim(),
    display_username: displayUsername ? 1 : 0,
    username_snapshot: usernameSnapshot,
    likes_count: 0,
    created_at: new Date().toISOString()
  };
  confessions.push(confession);
  persistAll();
  res.json({ success: true, confessionId: confession.confession_id, message: 'Confession posted' });
});

app.get('/api/confessions', authenticateToken, (req, res) => {
  const feed = confessions.map(c => {
    const userLiked = likes.some(l => l.user_id === req.user.userId && l.confession_id === c.confession_id);
    const commentsCount = comments.filter(cm => cm.confession_id === c.confession_id).length;
    return {
      confessionId: c.confession_id,
      content: c.content,
      username: c.username_snapshot,
      likesCount: c.likes_count,
      createdAt: c.created_at,
      userId: c.user_id,
      userLiked,
      commentsCount,
      canMessage: c.username_snapshot !== 'Anonymous'
    };
  }).sort((a,b)=> new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ success: true, confessions: feed });
});

// Like toggle
app.post('/api/confessions/:id/like', authenticateToken, (req, res) => {
  const cid = parseInt(req.params.id);
  const existing = likes.find(l => l.user_id === req.user.userId && l.confession_id === cid);
  const confession = confessions.find(c => c.confession_id === cid);
  if (!confession) return res.status(404).json({ error: 'Confession not found' });

  if (existing) {
    likes = likes.filter(l => !(l.user_id === req.user.userId && l.confession_id === cid));
    confession.likes_count = Math.max(0, confession.likes_count - 1);
    persistAll();
    return res.json({ success: true, liked: false });
  } else {
    likes.push({ like_id: likeIdCounter++, user_id: req.user.userId, confession_id: cid, created_at: new Date().toISOString() });
    confession.likes_count++;
    persistAll();
    return res.json({ success: true, liked: true });
  }
});

// Comments
app.post('/api/confessions/:id/comments', authenticateToken, (req, res) => {
  const cid = parseInt(req.params.id);
  const { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Comment required' });
  const confession = confessions.find(c => c.confession_id === cid);
  if (!confession) return res.status(404).json({ error: 'Confession not found' });

  const cm = {
    comment_id: commentIdCounter++,
    user_id: req.user.userId,
    confession_id: cid,
    content: content.trim(),
    username_snapshot: req.user.username,
    created_at: new Date().toISOString()
  };
  comments.push(cm);
  persistAll();
  res.json({ success: true, commentId: cm.comment_id, message: 'Comment added' });
});

app.get('/api/confessions/:id/comments', authenticateToken, (req, res) => {
  const cid = parseInt(req.params.id);
  const confession = confessions.find(c => c.confession_id === cid);
  if (!confession) return res.status(404).json({ error: 'Confession not found' });

  const confessionComments = comments.filter(c => c.confession_id === cid).map(c => ({
    commentId: c.comment_id,
    username: c.username_snapshot,
    content: c.content,
    createdAt: c.created_at
  })).sort((a,b)=> new Date(a.createdAt) - new Date(b.createdAt));
  res.json({ success: true, comments: confessionComments });
});

// ----------------- MESSAGES -----------------

app.post('/api/messages', authenticateToken, (req, res) => {
  const { receiverUsername, content } = req.body;
  if (!receiverUsername || !content) return res.status(400).json({ error: 'Missing fields' });
  const receiver = users.find(u => u.username === receiverUsername);
  if (!receiver) return res.status(404).json({ error: 'Receiver not found' });

  const msg = {
    message_id: messageIdCounter++,
    sender_id: req.user.userId,
    receiver_id: receiver.user_id,
    content: content.trim(),
    is_read: 0,
    created_at: new Date().toISOString()
  };
  messages.push(msg);
  persistAll();
  res.json({ success: true, message: 'Message sent' });
});

app.get('/api/conversations', authenticateToken, (req, res) => {
  const userMessages = messages.filter(m => m.sender_id === req.user.userId || m.receiver_id === req.user.userId);
  const conversationMap = new Map();
  userMessages.forEach(m => {
    const otherUserId = m.sender_id === req.user.userId ? m.receiver_id : m.sender_id;
    if (!conversationMap.has(otherUserId)) {
      const otherUser = users.find(u => u.user_id === otherUserId);
      const lastMessage = userMessages.filter(msg =>
        (msg.sender_id === req.user.userId && msg.receiver_id === otherUserId) ||
        (msg.receiver_id === req.user.userId && msg.sender_id === otherUserId)
      ).sort((a,b)=> new Date(b.created_at) - new Date(a.created_at))[0];

      const unreadCount = messages.filter(msg => msg.receiver_id === req.user.userId && msg.sender_id === otherUserId && msg.is_read === 0).length;
      conversationMap.set(otherUserId, {
        userId: otherUserId,
        username: otherUser?.username || 'Unknown',
        lastMessage: lastMessage?.content || '',
        unreadCount
      });
    }
  });
  res.json({ success: true, conversations: Array.from(conversationMap.values()) });
});

app.get('/api/messages/:username', authenticateToken, (req, res) => {
  const { username } = req.params;
  const otherUser = users.find(u => u.username === username);
  if (!otherUser) return res.status(404).json({ error: 'User not found' });

  const otherUserId = otherUser.user_id;
  const conv = messages.filter(m =>
    (m.sender_id === req.user.userId && m.receiver_id === otherUserId) ||
    (m.sender_id === otherUserId && m.receiver_id === req.user.userId)
  ).map(m => ({
    messageId: m.message_id,
    senderId: m.sender_id,
    content: m.content,
    createdAt: m.created_at,
    isSent: m.sender_id === req.user.userId
  })).sort((a,b)=> new Date(a.createdAt) - new Date(b.createdAt));

  // mark as read
  messages.forEach(m => {
    if (m.receiver_id === req.user.userId && m.sender_id === otherUserId && m.is_read === 0) {
      m.is_read = 1;
    }
  });
  persistAll();
  res.json({ success: true, messages: conv });
});

// Simple search endpoint (search confessions by text)
app.get('/api/search', authenticateToken, (req, res) => {
  const q = (req.query.q || '').toLowerCase().trim();
  if (!q) return res.json({ success: true, results: [] });
  const results = confessions.filter(c => c.content.toLowerCase().includes(q)).map(c => ({
    confessionId: c.confession_id,
    content: c.content,
    username: c.username_snapshot,
    createdAt: c.created_at
  }));
  res.json({ success: true, results });
});

// Health
app.get('/api/health', (req, res) => res.json({ success: true, status: 'ok' }));

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`💾 DB files at ${DB_DIR}`);
});
