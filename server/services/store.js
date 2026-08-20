const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const STORE_FILE = path.join(__dirname, '../../data/portal_store.json');

// Ensure data directory exists
const dataDir = path.dirname(STORE_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// In-memory store fallback with JSON persistence
let store = {
  users: [],
  verificationCodes: {}, // key: cpf_normalized, value: { code, expiresAt, idCliente }
  unblockHistory: [], // contract unblock logs
};

// Seed default demo user if empty
function initializeStore() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const data = fs.readFileSync(STORE_FILE, 'utf8');
      store = JSON.parse(data);
    } else {
      // Create initial demo user with CPF 123.456.789-00 and password '123456'
      const salt = bcrypt.genSaltSync(10);
      const hashedPassword = bcrypt.hashSync('123456', salt);
      
      store.users = [
        {
          id: 'user_1050',
          idClienteIxc: '1050',
          cpfNormalized: '12345678900',
          cpfMasked: '***.***.789-00',
          cpfUltimos4: '8900',
          passwordHash: hashedPassword,
          status: 'ACTIVE',
          email: 'lucas.almeida@exemplo.com',
          telefone: '(81) 99876-5432',
          nome: 'Lucas Silva de Almeida',
          createdAt: new Date().toISOString(),
          ultimoLoginEm: new Date().toISOString(),
        }
      ];
      saveStore();
    }
  } catch (err) {
    console.error('Erro ao inicializar store:', err);
  }
}

function saveStore() {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Erro ao salvar store:', err);
  }
}

function findUserByCpf(cpfNormalized) {
  return store.users.find(u => u.cpfNormalized === cpfNormalized);
}

function findUserById(id) {
  return store.users.find(u => u.id === id);
}

function findUserByIdCliente(idClienteIxc) {
  return store.users.find(u => u.idClienteIxc === String(idClienteIxc));
}

function createUser(userData) {
  store.users.push(userData);
  saveStore();
  return userData;
}

function updateUser(id, updates) {
  const index = store.users.findIndex(u => u.id === id);
  if (index !== -1) {
    store.users[index] = { ...store.users[index], ...updates };
    saveStore();
    return store.users[index];
  }
  return null;
}

function saveVerificationCode(cpfNormalized, idCliente, code, expiresInMinutes = 10) {
  const expiresAt = Date.now() + expiresInMinutes * 60 * 1000;
  store.verificationCodes[cpfNormalized] = {
    code,
    idCliente: String(idCliente),
    expiresAt,
  };
  saveStore();
}

function getVerificationCode(cpfNormalized) {
  const record = store.verificationCodes[cpfNormalized];
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    delete store.verificationCodes[cpfNormalized];
    saveStore();
    return null;
  }
  return record;
}

function deleteVerificationCode(cpfNormalized) {
  delete store.verificationCodes[cpfNormalized];
  saveStore();
}

function logUnblock(idCliente, idContrato) {
  store.unblockHistory.push({
    idCliente: String(idCliente),
    idContrato: String(idContrato),
    timestamp: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
  });
  saveStore();
}

function canUnblock(idCliente, idContrato) {
  // Allow unblock once every 30 days
  const thirtyDaysAgo = Date.now() - 30 * 24 * 3600 * 1000;
  const recent = store.unblockHistory.filter(
    h => h.idContrato === String(idContrato) && new Date(h.timestamp).getTime() > thirtyDaysAgo
  );
  return recent.length === 0;
}

// Init on load
initializeStore();

module.exports = {
  findUserByCpf,
  findUserById,
  findUserByIdCliente,
  createUser,
  updateUser,
  saveVerificationCode,
  getVerificationCode,
  deleteVerificationCode,
  logUnblock,
  canUnblock,
};
