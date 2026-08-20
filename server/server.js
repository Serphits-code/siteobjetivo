const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');

const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const billingRoutes = require('./routes/billingRoutes');
const contractRoutes = require('./routes/contractRoutes');
const supportRoutes = require('./routes/supportRoutes');
const usageRoutes = require('./routes/usageRoutes');
const profileRoutes = require('./routes/profileRoutes');
const coverageRoutes = require('./routes/coverageRoutes');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from root directory (HTML, CSS, JS, Images)
const publicDir = path.join(__dirname, '..');
app.use(express.static(publicDir));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/coverage', coverageRoutes);

// Health check and mode status
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    portal: 'Portal do Assinante Objetivo Fibra',
    version: '1.0.0',
    demoMode: config.demoMode,
    ixcBaseUrl: config.ixc.baseUrl,
    timestamp: new Date().toISOString(),
  });
});

// Portal shortcut route
app.get('/portal', (req, res) => {
  res.sendFile(path.join(publicDir, 'portal.html'));
});

// Fallback error handler
app.use((err, req, res, next) => {
  console.error('Server Unhandled Error:', err);
  res.status(500).json({ error: 'Erro interno no servidor do portal.' });
});

// Start Server
app.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`🚀 Portal do Assinante Objetivo Fibra - Backend Rodando!`);
  console.log(`🌐 URL Local: http://localhost:${config.port}/portal`);
  console.log(`📡 Modo IXC: ${config.demoMode ? 'MODO DEMO / MOCK (Aguardando Chave de API)' : 'INTEGRAÇÃO DIRETA IXC ATIVA'}`);
  console.log(`====================================================`);
});

module.exports = app;
