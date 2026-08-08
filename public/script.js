const loginScreen = document.getElementById('login-screen');
const editorScreen = document.getElementById('editor-screen');
const passwordInput = document.getElementById('password-input');
const loginBtn = document.getElementById('login-btn');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const wineList = document.getElementById('wine-list');
const addWineBtn = document.getElementById('add-wine-btn');
const saveBtn = document.getElementById('save-btn');
const pushBtn = document.getElementById('push-btn');
const statusMsg = document.getElementById('status-msg');
const createMsgBtn = document.getElementById('create-msg-btn');
const createMsgResult = document.getElementById('create-msg-result');

let vins = [];

async function checkSession() {
  const res = await fetch('/api/session');
  const data = await res.json();
  if (data.authenticated) {
    showEditor();
  } else {
    showLogin();
  }
}

function showLogin() {
  loginScreen.classList.remove('hidden');
  editorScreen.classList.add('hidden');
}

async function showEditor() {
  loginScreen.classList.add('hidden');
  editorScreen.classList.remove('hidden');
  await loadStock();
}

loginBtn.addEventListener('click', async () => {
  const password = passwordInput.value;
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  if (res.ok) {
    loginError.textContent = '';
    showEditor();
  } else {
    loginError.textContent = 'Mot de passe incorrect';
  }
});

passwordInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') loginBtn.click();
});

logoutBtn.addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  showLogin();
});

async function loadStock() {
  const res = await fetch('/api/stock');
  const data = await res.json();
  vins = data.vins || [];
  renderWines();
}

function renderWines() {
  wineList.innerHTML = '';
  vins.forEach((vin, i) => {
    const row = document.createElement('div');
    row.className = 'wine-row';
    row.innerHTML = `
      <input type="text" value="${escapeHtml(vin.nom)}" placeholder="Nom du vin" data-index="${i}" data-field="nom">
      <input type="number" value="${vin.quantite}" min="0" placeholder="Qte" data-index="${i}" data-field="quantite">
      <button class="remove-btn" data-index="${i}">Supprimer</button>
    `;
    wineList.appendChild(row);
  });

  wineList.querySelectorAll('input').forEach(input => {
    input.addEventListener('input', (e) => {
      const i = e.target.dataset.index;
      const field = e.target.dataset.field;
      vins[i][field] = field === 'quantite' ? parseInt(e.target.value, 10) || 0 : e.target.value;
    });
  });

  wineList.querySelectorAll('.remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const i = parseInt(e.target.dataset.index, 10);
      vins.splice(i, 1);
      renderWines();
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

addWineBtn.addEventListener('click', () => {
  vins.push({ nom: '', quantite: 0 });
  renderWines();
});

async function persistStock() {
  await fetch('/api/stock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vins })
  });
}

saveBtn.addEventListener('click', async () => {
  await persistStock();
  statusMsg.textContent = 'Sauvegarde localement ✔';
  setTimeout(() => statusMsg.textContent = '', 2000);
});

pushBtn.addEventListener('click', async () => {
  await persistStock();
  statusMsg.textContent = 'Mise a jour de Discord...';
  const res = await fetch('/api/push-discord', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    statusMsg.textContent = 'Message Discord mis a jour ✔';
  } else {
    statusMsg.textContent = 'Erreur : ' + data.error;
  }
});

createMsgBtn.addEventListener('click', async () => {
  await persistStock();
  createMsgResult.textContent = 'Creation en cours...';
  const res = await fetch('/api/create-discord-message', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    createMsgResult.textContent = `Message cree ! ID : ${data.messageId} — ajoute-le dans ton fichier .env (DISCORD_MESSAGE_ID) puis redemarre le serveur.`;
  } else {
    createMsgResult.textContent = 'Erreur : ' + data.error;
  }
});

checkSession();
