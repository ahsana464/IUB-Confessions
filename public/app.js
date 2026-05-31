
// State
let currentUser = null;
let currentView = 'login'; // login, register, feed, messages
let activeChatUser = null;

// DOM Elements mapping
const views = {
  login: document.getElementById('login-view'),
  register: document.getElementById('register-view'),
  feed: document.getElementById('feed-view'),
  messages: document.getElementById('messages-view'),
  create: document.getElementById('create-view')
};

document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  setupEventListeners();
});

function setupEventListeners() {
  // Nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      const view = item.dataset.view;
      if (view) return navigateTo(view);
    });
  });

  // Special nav buttons
  document.getElementById('nav-create')?.addEventListener('click', () => {
    navigateTo('create');
  });



  document.getElementById('nav-notifications')?.addEventListener('click', () => {
    alert('No notifications yet — this will show likes/comments soon.');
  });

  // FAB
  document.getElementById('fab-create')?.addEventListener('click', () => {
    navigateTo('create');
  });

  // Forms
  document.getElementById('login-form')?.addEventListener('submit', handleLogin);
  document.getElementById('register-form')?.addEventListener('submit', handleRegister);

  // Message input enable
  const msgInput = document.getElementById('message-input');
  if (msgInput) {
    const sendBtn = document.getElementById('send-message-btn');
    msgInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    if (sendBtn) {
      msgInput.addEventListener('input', (e) => {
        sendBtn.disabled = !e.target.value.trim();
        sendBtn.style.opacity = e.target.value.trim() ? '1' : '0.5';
      });
      sendBtn.addEventListener('click', sendMessage);
    }
  }
}

function checkAuth() {
  const token = localStorage.getItem('token');
  const user = localStorage.getItem('user');
  if (token && user) {
    currentUser = JSON.parse(user);
    navigateTo('feed');
  } else {
    navigateTo('login');
  }
}

function navigateTo(viewName) {
  Object.values(views).forEach(el => { if (el) el.classList.add('hidden'); });
  const sidebar = document.getElementById('sidebar');
  const fab = document.getElementById('fab-create');

  const appLayout = document.getElementById('app-layout');
  if (['login', 'register'].includes(viewName)) {
    sidebar?.classList.add('hidden');
    fab?.classList.add('hidden');
    appLayout?.classList.add('hidden');
  } else {
    sidebar?.classList.remove('hidden');
    fab?.classList.remove('hidden');
    appLayout?.classList.remove('hidden');
  }

  const target = views[viewName];
  if (target) {
    target.classList.remove('hidden');
    currentView = viewName;
    document.querySelectorAll('.nav-item').forEach(item => {
      // Logic: if item has dataset.view, check match.
      // If item id matches 'nav-' + viewName, active.
      let isActive = false;
      if (item.dataset.view === viewName) isActive = true;
      if (item.id === `nav-${viewName}`) isActive = true;
      item.classList.toggle('active', isActive);
    });
    if (viewName === 'feed') loadFeed();
    if (viewName === 'messages') {
      loadConversations();
      if (!activeChatUser) {
        document.getElementById('chat-window').classList.add('hidden');
        document.getElementById('right-placeholder')?.classList.remove('hidden');
      } else {
        document.getElementById('chat-window').classList.remove('hidden');
        document.getElementById('right-placeholder')?.classList.add('hidden');
      }
    }
  }
}

// AUTH
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = e.target.querySelector('button');
  setLoading(btn, true);
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify({ username: data.username, userId: data.userId, email }));
      currentUser = { username: data.username, userId: data.userId, email };
      navigateTo('feed');
    } else {
      alert(data.error || 'Login failed');
    }
  } catch (err) {
    console.error('Login error', err);
    alert('Login failed (network)');
  } finally {
    setLoading(btn, false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const email = document.getElementById('reg-email').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const btn = e.target.querySelector('button');
  setLoading(btn, true);
  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, username, password })
    });
    const data = await res.json();
    if (data.success) {
      alert('Registration successful! Please login.');
      navigateTo('login');
    } else {
      alert(data.error || 'Registration failed');
    }
  } catch (err) {
    console.error('Register error', err);
    alert('Registration failed (network)');
  } finally {
    setLoading(btn, false);
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  currentUser = null;
  navigateTo('login');
}

// FEED
async function loadFeed() {
  try {
    const res = await fetch('/api/confessions', {
      headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    });
    const data = await res.json();
    if (data.success) renderFeed(data.confessions);
    else {
      console.warn('Feed load error', data);
      showToast(data.error || 'Failed to load feed', 'error');
      if (data.error && (data.error === 'Invalid token' || data.error === 'No token provided')) {
        logout();
      }
    }
  } catch (err) {
    console.error('Error loading feed', err);
  }
}

function renderFeed(posts) {
  const container = document.getElementById('feed-container');
  container.innerHTML = '';

  // Safety check for user
  const username = (currentUser && currentUser.username) ? currentUser.username : 'User';
  const initial = username[0] ? username[0].toUpperCase() : '?';

  // Set welcome message
  const welcomeMsg = document.getElementById('feed-welcome-msg');
  if (welcomeMsg) welcomeMsg.innerText = `Hello, ${username}! 👋`;

  // Render posts
  posts.forEach(post => {
    const pUsername = post.username || 'Anonymous';
    const pInitial = pUsername[0] ? pUsername[0].toUpperCase() : '?';

    const postEl = document.createElement('div');
    postEl.className = 'post-card';
    postEl.innerHTML = `
      <div class="post-header">
        <div class="post-author">
          <div class="user-avatar" style="width:32px; height:32px; font-size:14px;">${pInitial}</div>
          <div>
            <div class="author-name">${escapeHtml(pUsername)}</div>
            <div class="post-time">${formatDate(post.createdAt)}</div>
          </div>
        </div>
        <div class="post-menu-wrapper">
          <button class="action-btn" onclick="togglePostMenu(${post.confessionId}, event)">
            <svg class="action-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.5"></circle><circle cx="6" cy="12" r="1.5"></circle><circle cx="18" cy="12" r="1.5"></circle></svg>
          </button>
          <div id="post-menu-${post.confessionId}" class="post-menu-dropdown hidden">
            ${(currentUser && currentUser.userId === post.userId) ?
        `<button class="menu-item delete-item" onclick="deletePost(${post.confessionId})">Delete Post</button>`
        : `<button class="menu-item" onclick="showToast('Report functionality coming soon')">🚩 Report</button>`}
          </div>
        </div>
      </div>
      <div class="post-content">${escapeHtml(post.content)}</div>
      <div class="post-actions">
        <button class="action-btn ${post.userLiked ? 'liked' : ''}" onclick="toggleLike(${post.confessionId}, this)">${likeIcon()}</button>
        <button class="action-btn" onclick="toggleComments(${post.confessionId})">${commentIcon()}</button>
        ${post.canMessage ? `<button class="action-btn" onclick="startChat('${pUsername}')">${messageIcon()}</button>` : ''}
      </div>
      <div class="likes-count" id="likes-${post.confessionId}">${post.likesCount} likes</div>
      <div class="comments-section">
        ${post.commentsCount > 0 ? `<div class="view-comments-btn" onclick="toggleComments(${post.confessionId})">View all ${post.commentsCount} comments</div>` : ''}
        <div id="comments-${post.confessionId}" class="hidden"></div>
        <form class="add-comment-form" onsubmit="postComment(event, ${post.confessionId})">
          <input type="text" class="comment-input" placeholder="Add a comment..." />
          <button type="submit" class="post-comment-btn">Post</button>
        </form>
      </div>
    `;
    container.appendChild(postEl);
  });

  // Wire create post form - Manual safety attachment
  const createForm = document.getElementById('create-post-form');
  if (createForm) {
    createForm.addEventListener('submit', handleCreatePost);
    // Double safety: click on button
    const submitBtn = createForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.onclick = (e) => {
        // We rely on submit event, but logging for clarity
        console.log('Post button clicked (direct)');
      };
    }
  }

  // Wire comment input enabling
  document.querySelectorAll('.add-comment-form').forEach(form => {
    const input = form.querySelector('.comment-input');
    const btn = form.querySelector('.post-comment-btn');
    input.addEventListener('input', () => {
      btn.style.opacity = input.value.trim() ? '1' : '0.5';
      btn.disabled = !input.value.trim();
    });
  });
}

async function handleCreatePost(e) {
  e.preventDefault();
  console.log('Handle Create Post Triggered');
  const content = document.getElementById('post-content').value;
  const displayUsername = document.getElementById('show-username').checked;
  if (!content.trim()) return alert('Please write something before posting.');
  try {
    const res = await fetch('/api/confessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ content, displayUsername })
    });
    const data = await res.json();
    if (data.success) {
      document.getElementById('post-content').value = '';
      loadFeed();
      showToast('Confession posted!', 'success');
    } else {
      alert(data.error || 'Failed to post');
      if (data.error === 'Invalid token') logout();
    }
  } catch (err) {
    console.error('Create post error', err);
  }
}

async function deletePost(confessionId) {
  if (!confirm('Are you sure you want to delete this post?')) return;
  try {
    const res = await fetch(`/api/confessions/${confessionId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Post deleted', 'success');
      loadFeed();
    } else {
      alert(data.error || 'Delete failed');
    }
  } catch (err) {
    console.error('Delete error', err);
  }
}

async function toggleLike(confessionId, btn) {
  try {
    const res = await fetch(`/api/confessions/${confessionId}/like`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    });
    const data = await res.json();
    if (data.success) {
      btn.classList.toggle('liked', data.liked);
      const countEl = document.getElementById(`likes-${confessionId}`);
      let count = parseInt((countEl?.innerText || '0').split(' ')[0] || '0');
      count = data.liked ? count + 1 : Math.max(0, count - 1);
      countEl.innerText = `${count} likes`;
    } else {
      alert(data.error || 'Like failed');
    }
  } catch (err) {
    console.error('Like error', err);
  }
}

async function toggleComments(confessionId) {
  const container = document.getElementById(`comments-${confessionId}`);
  if (!container) return;
  if (container.classList.contains('hidden')) {
    try {
      const res = await fetch(`/api/confessions/${confessionId}/comments`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      if (data.success) {
        container.innerHTML = data.comments.map(c => `
          <div class="comment-item"><span class="comment-author">${c.username}</span><span>${escapeHtml(c.content)}</span></div>
        `).join('');
        container.classList.remove('hidden');
      }
    } catch (err) { console.error('Load comments', err); }
  } else {
    container.classList.add('hidden');
  }
}

async function postComment(e, confessionId) {
  e.preventDefault();
  const input = e.target.querySelector('input');
  const content = input.value;
  if (!content.trim()) return;
  try {
    const res = await fetch(`/api/confessions/${confessionId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ content })
    });
    const data = await res.json();
    if (data.success) {
      input.value = '';
      const container = document.getElementById(`comments-${confessionId}`);
      if (!container.classList.contains('hidden')) {
        toggleComments(confessionId); toggleComments(confessionId);
      }
      loadFeed();
      showToast('Comment posted', 'success');
    } else alert(data.error || 'Comment failed');
  } catch (err) { console.error('Comment error', err); }
}

// MESSAGES
async function loadConversations() {
  try {
    const res = await fetch('/api/conversations', { headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` } });
    const data = await res.json();
    if (data.success) {
      const list = document.getElementById('conversations-list');
      list.innerHTML = data.conversations.map(c => `
        <div class="conversation-item ${activeChatUser === c.username ? 'active' : ''}" onclick="openChat('${c.username}')">
          <div class="conversation-avatar" style="font-weight:bold; background:#eee; width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center;">${c.username[0].toUpperCase()}</div>
          <div class="conversation-details"><div class="conversation-username">${c.username}</div><div class="conversation-preview">${escapeHtml(c.lastMessage || '')}</div></div>
          ${c.unreadCount > 0 ? `<div class="notification-badge"></div>` : ''}
        </div>
      `).join('');
    }
  } catch (err) { console.error('Load conv', err); }
}

function startChat(username) { navigateTo('messages'); openChat(username); }

async function openChat(username) {
  activeChatUser = username;
  document.getElementById('chat-username').innerText = username;
  document.getElementById('right-placeholder')?.classList.add('hidden');
  document.getElementById('chat-window').classList.remove('hidden');

  loadMessages(username);
  loadConversations();
}

async function loadMessages(username) {
  try {
    const res = await fetch(`/api/messages/${username}`, { headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` } });
    const data = await res.json();
    if (data.success) {
      const container = document.getElementById('chat-messages');
      container.innerHTML = data.messages.map(m => `<div class="message-bubble ${m.isSent ? 'message-sent' : 'message-received'}">${escapeHtml(m.content)}</div>`).join('');
      container.scrollTop = container.scrollHeight;
    }
  } catch (err) { console.error('Load messages', err); }
}

async function sendMessage() {
  const input = document.getElementById('message-input');
  const content = input.value;
  if (!content.trim() || !activeChatUser) return;
  try {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      body: JSON.stringify({ receiverUsername: activeChatUser, content })
    });
    const data = await res.json();
    if (data.success) {
      input.value = '';
      loadMessages(activeChatUser);
      loadConversations();
    } else alert(data.error || 'Send failed');
  } catch (err) { console.error('Send msg', err); }
}

// SEARCH
async function doSearch(q) {
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` } });
    const data = await res.json();
    if (data.success) {
      if (data.results.length === 0) return alert('No results found');
      // show results in feed
      renderFeed(data.results.map(r => ({
        confessionId: r.confessionId,
        content: r.content,
        username: r.username,
        likesCount: 0,
        createdAt: r.createdAt,
        userLiked: false,
        commentsCount: 0,
        canMessage: r.username !== 'Anonymous'
      })));
    } else alert(data.error || 'Search failed');
  } catch (err) { console.error('Search', err); }
}

// HELPERS
function setLoading(btn, isLoading) {
  if (!btn) return;
  if (isLoading) { btn.dataset.originalText = btn.innerText; btn.innerText = 'Loading...'; btn.disabled = true; }
  else { btn.innerText = btn.dataset.originalText || 'Submit'; btn.disabled = false; }
}

function formatDate(iso) {
  const d = new Date(iso); const now = new Date(); const diff = (now - d) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h';
  return Math.floor(diff / 86400) + 'd';
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function likeIcon() { return `<svg aria-label="Like" class="action-icon" height="24" viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`; }
function commentIcon() { return `<svg aria-label="Comment" class="action-icon" height="24" viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>`; }
function messageIcon() { return `<svg aria-label="Message" class="action-icon" height="24" viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>`; }

// TOAST NOTIFICATIONS
const toastContainer = document.createElement('div');
toastContainer.id = 'toast-container';
document.body.appendChild(toastContainer);

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerText = message;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('fadeOut');
    toast.addEventListener('animationend', () => toast.remove());
  }, 3000);
}

// Override alert for convenience
window.alert = (msg) => showToast(msg, 'error');

// Post Menu Logic
function togglePostMenu(id, event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById(`post-menu-${id}`);

  // Close others
  document.querySelectorAll('.post-menu-dropdown').forEach(el => {
    if (el.id !== `post-menu-${id}`) el.classList.add('hidden');
  });

  if (menu) menu.classList.toggle('hidden');
}

// Close menus on click outside
document.addEventListener('click', (e) => {
  if (!e.target.closest('.post-menu-wrapper')) {
    document.querySelectorAll('.post-menu-dropdown').forEach(el => el.classList.add('hidden'));
  }
});
