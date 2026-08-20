/**
 * ==========================================================================
 * PORTAL DO ASSINANTE - OBJETIVO FIBRA
 * Frontend Controller & API Client (Acesso por CPF + Pagamentos Pix)
 * ==========================================================================
 */

// Global State
const state = {
  token: localStorage.getItem('objetivo_portal_token') || null,
  user: JSON.parse(localStorage.getItem('objetivo_portal_user') || 'null'),
  selectedContractId: null,
  dashboardData: null,
  contracts: [],
  invoices: [],
  tickets: [],
  usage: null,
  currentInvoiceForPix: null,
  pixPollInterval: null,
  usageChartInstance: null,
  currentTab: 'dashboard',
};

// Safe DOM Helper
function safeSetText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function safeSetHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

// API Client Helper
async function apiRequest(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  try {
    const res = await fetch(endpoint, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      logout();
      showToast('Sessão expirada. Por favor, informe seu CPF novamente.', 'error');
      throw new Error('Sessão expirada');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Erro na requisição: ${res.status}`);
    }

    return data;
  } catch (err) {
    console.error(`Erro na rota ${endpoint}:`, err);
    throw err;
  }
}

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconClass = type === 'success' 
    ? 'fa-circle-check text-green-400' 
    : type === 'error' 
    ? 'fa-circle-exclamation text-red-400' 
    : 'fa-circle-info text-blue-400';

  toast.innerHTML = `
    <i class="fa-solid ${iconClass} text-lg"></i>
    <span class="flex-1">${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toast-out 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ==========================================
// FORMATTERS & UTILS
// ==========================================
function formatCurrency(val) {
  const num = Number(val || 0);
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr) {
  if (!dateStr || dateStr === '0000-00-00') return '--/--/----';
  const parts = dateStr.split(' ')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function maskCpfInput(input) {
  let v = input.value.replace(/\D/g, '');
  if (v.length > 11) v = v.substring(0, 11);
  if (v.length > 9) {
    input.value = v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  } else if (v.length > 6) {
    input.value = v.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
  } else if (v.length > 3) {
    input.value = v.replace(/(\d{3})(\d{1,3})/, '$1.$2');
  } else {
    input.value = v;
  }
}

// Copy to clipboard
async function copyToClipboard(text, successMsg = 'Copiado para a área de transferência!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg, 'success');
  } catch (err) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showToast(successMsg, 'success');
  }
}

// ==========================================
// AUTHENTICATION (LOGIN POR CPF)
// ==========================================
function initAuth() {
  const loginForm = document.getElementById('login-form');
  const cpfInput = document.getElementById('login-cpf');

  if (cpfInput) {
    cpfInput.addEventListener('input', () => maskCpfInput(cpfInput));
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('login-btn');
      const errorDiv = document.getElementById('login-error');
      
      if (errorDiv) errorDiv.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Localizando cadastro no IXC...';
      }

      try {
        const cpf = cpfInput.value.replace(/\D/g, '');

        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ cpf }),
        });

        state.token = data.token;
        state.user = data.user;
        state.selectedContractId = null;
        localStorage.setItem('objetivo_portal_token', data.token);
        localStorage.setItem('objetivo_portal_user', JSON.stringify(data.user));

        showToast(`Bem-vindo(a), ${data.user.nome.split(' ')[0]}!`, 'success');
        showApp();
      } catch (err) {
        if (errorDiv) {
          errorDiv.textContent = err.message || 'CPF não localizado no sistema.';
          errorDiv.classList.remove('hidden');
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<span>Acessar Meu Portal</span> <i class="fa-solid fa-arrow-right ml-2"></i>';
        }
      }
    });
  }
}

function logout() {
  state.token = null;
  state.user = null;
  state.selectedContractId = null;
  state.dashboardData = null;
  state.invoices = [];
  state.contracts = [];
  localStorage.removeItem('objetivo_portal_token');
  localStorage.removeItem('objetivo_portal_user');
  
  if (state.pixPollInterval) {
    clearInterval(state.pixPollInterval);
    state.pixPollInterval = null;
  }

  const appScreen = document.getElementById('app-screen');
  const authScreen = document.getElementById('auth-screen');
  if (appScreen) appScreen.classList.add('hidden');
  if (authScreen) authScreen.classList.remove('hidden');
  
  const cpfInput = document.getElementById('login-cpf');
  if (cpfInput) {
    cpfInput.value = '';
    cpfInput.focus();
  }
}

// ==========================================
// APP INITIALIZATION & NAVIGATION
// ==========================================
async function showApp() {
  const appScreen = document.getElementById('app-screen');
  const authScreen = document.getElementById('auth-screen');
  if (authScreen) authScreen.classList.add('hidden');
  if (appScreen) appScreen.classList.remove('hidden');

  // Set user header info
  if (state.user) {
    safeSetText('user-display-name', state.user.nome);
    safeSetText('user-display-cpf', state.user.cpf);
  }

  // Load Initial Dashboard Data
  await loadDashboardData();
  
  // Switch to Dashboard Tab by default
  switchTab('dashboard');
}

function switchTab(tabId) {
  state.currentTab = tabId;

  // Update sidebar & mobile nav buttons
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    if (btn.dataset.tab === tabId) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Show target tab content
  document.querySelectorAll('.tab-content').forEach(section => {
    if (section.id === `tab-${tabId}`) {
      section.classList.remove('hidden');
    } else {
      section.classList.add('hidden');
    }
  });

  // Trigger tab-specific refresh
  if (tabId === 'billing') {
    loadInvoices();
  } else if (tabId === 'contracts') {
    loadContracts();
  } else if (tabId === 'support') {
    loadTickets();
  } else if (tabId === 'usage') {
    loadUsageAndDiagnostics();
  } else if (tabId === 'profile') {
    loadProfile();
  }
}

// ==========================================
// MULTI-CONTRACT SWITCHER
// ==========================================
async function onContractChange(newContractId) {
  state.selectedContractId = newContractId || null;
  showToast('Atualizando dados para o contrato selecionado...', 'info');

  // Reload Dashboard with selected contract filter
  await loadDashboardData();

  // Also refresh the currently active tab
  if (state.currentTab === 'billing') {
    loadInvoices();
  } else if (state.currentTab === 'usage') {
    loadUsageAndDiagnostics();
  } else if (state.currentTab === 'contracts') {
    loadContracts();
  }
}

function renderContractSwitcher(contractsList) {
  const container = document.getElementById('contract-selector-container');
  if (!container || !contractsList || contractsList.length === 0) return;

  if (contractsList.length === 1) {
    state.selectedContractId = contractsList[0].id;
    container.innerHTML = `
      <div class="text-xs font-semibold text-gray-500 flex items-center gap-1.5 bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200">
        <i class="fa-solid fa-file-contract text-orange-600"></i>
        <span>Contrato #${contractsList[0].contrato} - ${contractsList[0].plano_nome}</span>
      </div>
    `;
    return;
  }

  let optionsHtml = contractsList.map(c => `
    <option value="${c.id}" ${state.selectedContractId === c.id ? 'selected' : ''}>
      Contrato #${c.contrato} - ${c.plano_nome}
    </option>
  `).join('');

  container.innerHTML = `
    <div class="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-gray-300 shadow-sm">
      <i class="fa-solid fa-file-contract text-orange-600 text-sm"></i>
      <select id="global-contract-select" onchange="onContractChange(this.value)" class="text-xs font-semibold text-gray-700 bg-transparent outline-none cursor-pointer">
        <option value="">Todos os Contratos</option>
        ${optionsHtml}
      </select>
    </div>
  `;
}

// ==========================================
// DASHBOARD VIEW
// ==========================================
async function loadDashboardData() {
  try {
    let url = '/api/dashboard';
    if (state.selectedContractId) {
      url += `?idContrato=${encodeURIComponent(state.selectedContractId)}`;
    }

    const data = await apiRequest(url);
    state.dashboardData = data;
    state.contracts = data.contratos?.lista || [];

    // Populate Contract Switcher
    renderContractSwitcher(state.contracts);

    // Render Connection Pill
    const connPill = document.getElementById('header-conn-status');
    if (connPill) {
      if (data.conexao?.online) {
        connPill.innerHTML = `
          <span class="inline-block w-2.5 h-2.5 bg-green-500 rounded-full pulse-online mr-2"></span>
          <span class="font-bold text-green-800 text-xs">Conexão Online</span>
        `;
        connPill.className = 'flex items-center bg-green-100 border border-green-300 px-3 py-1.5 rounded-full';
      } else {
        connPill.innerHTML = `
          <span class="inline-block w-2.5 h-2.5 bg-orange-500 rounded-full mr-2"></span>
          <span class="font-bold text-orange-800 text-xs">Fibra Conectada</span>
        `;
        connPill.className = 'flex items-center bg-orange-100 border border-orange-300 px-3 py-1.5 rounded-full';
      }
    }

    // Quick Stats Counters
    safeSetText('dash-open-invoices', data.faturas?.abertasCount ?? 0);
    safeSetText('dash-overdue-invoices', data.faturas?.vencidasCount ?? 0);
    safeSetText('dash-total-amount', formatCurrency(data.faturas?.totalAberto ?? 0));
    safeSetText('dash-next-due', formatDate(data.faturas?.proximoVencimento));
    safeSetText('dash-open-tickets', data.atendimentos?.abertos ?? 0);
    safeSetText('dash-weekly-download', `${data.consumo?.downloadGb ?? 0} GB`);

    // Highlight Invoice Card (Pix Action)
    renderHighlightInvoice(data.faturas?.faturaDestaque);

    // Active Plan Details in Dashboard
    const plan = data.contratos?.principal;
    if (plan) {
      safeSetText('dash-plan-name', plan.plano_nome || 'Fibra Óptica');
      safeSetText('dash-plan-speed', plan.download_mbps ? `${plan.download_mbps} Mega` : (plan.plano_nome || 'Fibra Óptica'));
      safeSetText('dash-plan-address', plan.endereco_instalacao || 'Endereço cadastrado no IXC');
      safeSetText('dash-plan-due', `Dia ${plan.dia_vencimento || '10'}`);
    }

    // Mini Usage Bar Chart Preview
    renderMiniUsagePreview(data.consumo?.historicoDiario || []);

  } catch (err) {
    console.error('Erro no loadDashboardData:', err);
    showToast('Erro ao carregar dados do painel do assinante.', 'error');
  }
}

function renderHighlightInvoice(fatura) {
  const card = document.getElementById('dash-highlight-invoice-card');
  if (!card) return;

  if (!fatura) {
    card.innerHTML = `
      <div class="p-6 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
        <div class="flex items-center gap-4">
          <div class="w-12 h-12 bg-emerald-500 text-white rounded-xl flex items-center justify-center text-2xl shadow-sm">
            <i class="fa-solid fa-circle-check"></i>
          </div>
          <div>
            <h4 class="font-bold text-emerald-950 text-base">Tudo em dia com suas faturas!</h4>
            <p class="text-emerald-700 text-sm">Nenhuma mensalidade em aberto neste momento. Obrigado por sua pontualidade!</p>
          </div>
        </div>
        <button onclick="switchTab('billing')" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase rounded-xl transition-all shadow-sm">
          Ver Histórico
        </button>
      </div>
    `;
    return;
  }

  const isOverdue = fatura.status === 'OVERDUE';
  const bgGradient = isOverdue 
    ? 'from-red-50 via-orange-50 to-amber-50 border-red-200' 
    : 'from-orange-50 via-amber-50 to-white border-orange-200';
  const badgeColor = isOverdue ? 'bg-red-500 text-white' : 'bg-orange-500 text-white';

  card.innerHTML = `
    <div class="p-6 bg-gradient-to-r ${bgGradient} border rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <div class="w-12 h-12 bg-orange-600 text-white rounded-xl flex items-center justify-center text-2xl shadow-brand-sm">
          <i class="fa-brands fa-pix"></i>
        </div>
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase ${badgeColor}">
              ${isOverdue ? 'Vencida' : 'Aguardando Pagamento Pix'}
            </span>
            <span class="text-xs text-gray-500 font-medium">Vencimento: <strong>${formatDate(fatura.dataVencimento)}</strong></span>
          </div>
          <h4 class="font-extrabold text-gray-900 text-lg">${fatura.descricao || 'Mensalidade de Internet Fibra'}</h4>
          <p class="text-gray-600 text-sm font-semibold">Valor em Aberto: <span class="text-orange-600 text-base font-black">${formatCurrency(fatura.valorAberto || fatura.valor)}</span></p>
        </div>
      </div>
      
      <div class="flex items-center gap-2 w-full md:w-auto">
        <button onclick="openPixModal('${fatura.id}')" class="w-full md:w-auto px-6 py-3 bg-gradient-brand text-white font-extrabold text-xs uppercase rounded-xl hover:shadow-brand transition-all flex items-center justify-center gap-2 shadow-sm">
          <i class="fa-brands fa-pix text-lg"></i>
          <span>Pagar com Pix Agora</span>
        </button>
      </div>
    </div>
  `;
}

function renderMiniUsagePreview(history) {
  const container = document.getElementById('dash-mini-chart');
  if (!container || !history || history.length === 0) return;

  const maxVal = Math.max(...history.map(h => h.downloadGb), 10);
  
  const barsHtml = history.map(item => {
    const heightPercent = Math.min(100, Math.round((item.downloadGb / maxVal) * 100));
    return `
      <div class="flex-1 flex flex-col items-center gap-1.5 group cursor-pointer" title="${item.data}: ${item.downloadGb} GB">
        <div class="text-[10px] text-gray-400 font-medium group-hover:text-orange-600 transition-colors">${item.downloadGb}G</div>
        <div class="w-full bg-gray-100 h-24 rounded-lg overflow-hidden flex flex-col justify-end p-0.5">
          <div class="w-full bg-gradient-to-t from-orange-600 to-amber-400 rounded-md transition-all duration-500 group-hover:from-orange-500 group-hover:to-amber-300" style="height: ${heightPercent}%"></div>
        </div>
        <span class="text-[11px] font-bold text-gray-600 uppercase">${item.diaSemana}</span>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="flex items-end justify-between gap-2 pt-2">
      ${barsHtml}
    </div>
  `;
}

// ==========================================
// BILLING & INVOICES VIEW (PIX EXCLUSIVO)
// ==========================================
let currentInvoiceFilter = 'ALL';

async function loadInvoices() {
  const container = document.getElementById('invoices-list-container');
  if (!container) return;

  container.innerHTML = `
    <div class="p-12 text-center text-gray-400">
      <i class="fa-solid fa-spinner fa-spin text-3xl mb-3 text-orange-500"></i>
      <p class="font-semibold text-sm">Buscando faturas no sistema...</p>
    </div>
  `;

  try {
    let url = '/api/billing/invoices';
    const params = new URLSearchParams();
    if (state.selectedContractId) params.append('idContrato', state.selectedContractId);
    if (currentInvoiceFilter !== 'ALL') params.append('status', currentInvoiceFilter);
    
    if (params.toString()) url += `?${params.toString()}`;

    const data = await apiRequest(url);
    state.invoices = data.faturas || [];

    renderInvoicesList(state.invoices);
  } catch (err) {
    container.innerHTML = `
      <div class="p-8 text-center text-red-500 bg-red-50 rounded-xl border border-red-200">
        <i class="fa-solid fa-triangle-exclamation text-2xl mb-2"></i>
        <p class="font-bold">Erro ao carregar faturas.</p>
        <p class="text-xs text-red-400">${err.message}</p>
      </div>
    `;
  }
}

function filterInvoices(statusFilter) {
  currentInvoiceFilter = statusFilter;
  document.querySelectorAll('.invoice-filter-btn').forEach(b => {
    if (b.dataset.filter === statusFilter) {
      b.className = 'invoice-filter-btn px-4 py-2 rounded-xl text-xs font-bold uppercase transition-all bg-orange-600 text-white shadow-brand-sm';
    } else {
      b.className = 'invoice-filter-btn px-4 py-2 rounded-xl text-xs font-bold uppercase transition-all bg-gray-100 hover:bg-gray-200 text-gray-600';
    }
  });
  loadInvoices();
}

function renderInvoicesList(invoices) {
  const container = document.getElementById('invoices-list-container');
  if (!container) return;

  if (invoices.length === 0) {
    container.innerHTML = `
      <div class="p-12 text-center text-gray-400 bg-white rounded-2xl border border-gray-200">
        <i class="fa-solid fa-folder-open text-4xl mb-3 text-gray-300"></i>
        <p class="font-bold text-gray-600">Nenhuma fatura encontrada neste filtro.</p>
      </div>
    `;
    return;
  }

  const itemsHtml = invoices.map(f => {
    const isPaid = f.status === 'PAID';
    const isOverdue = f.status === 'OVERDUE';
    const isPendingConfirmation = f.status === 'PENDING_CONFIRMATION';

    let statusBadge = '';
    if (isPaid) {
      statusBadge = '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-green-100 text-green-700 border border-green-200"><i class="fa-solid fa-circle-check mr-1"></i> Paga</span>';
    } else if (isOverdue) {
      statusBadge = '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-red-100 text-red-700 border border-red-200"><i class="fa-solid fa-circle-exclamation mr-1"></i> Vencida</span>';
    } else if (isPendingConfirmation) {
      statusBadge = '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-700 border border-blue-200"><i class="fa-solid fa-clock mr-1"></i> Processando Pix</span>';
    } else {
      statusBadge = '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700 border border-amber-200"><i class="fa-solid fa-clock mr-1"></i> A Vencer</span>';
    }

    return `
      <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover-lift flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div class="flex items-start gap-4">
          <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl ${isPaid ? 'bg-green-50 text-green-600' : (isOverdue ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600')}">
            <i class="fa-brands fa-pix"></i>
          </div>
          <div>
            <div class="flex items-center gap-2 mb-1">
              ${statusBadge}
              <span class="text-xs text-gray-500 font-medium">Doc: #${f.documento || f.id}</span>
            </div>
            <h4 class="font-bold text-gray-900 text-base">${f.descricao || 'Mensalidade Fibra Óptica'}</h4>
            <p class="text-xs text-gray-500">
              Vencimento: <strong class="${isOverdue ? 'text-red-600' : 'text-gray-800'}">${formatDate(f.dataVencimento)}</strong>
              ${isPaid && f.pagamentoData ? ` • Pago em: <strong class="text-green-600">${formatDate(f.pagamentoData)}</strong>` : ''}
            </p>
          </div>
        </div>

        <div class="flex items-center justify-between md:justify-end w-full md:w-auto gap-4 border-t md:border-t-0 pt-3 md:pt-0">
          <div class="text-left md:text-right">
            <div class="text-xs text-gray-400 font-semibold uppercase">Valor</div>
            <div class="text-lg font-black text-gray-900">${formatCurrency(f.valor)}</div>
          </div>

          <div class="flex items-center gap-2">
            ${!isPaid ? `
              <button onclick="openPixModal('${f.id}')" class="px-5 py-2.5 bg-gradient-brand text-white font-extrabold text-xs uppercase rounded-xl hover:shadow-brand transition-all flex items-center gap-2 shadow-sm">
                <i class="fa-brands fa-pix text-base"></i>
                <span>Pagar com Pix</span>
              </button>
            ` : `
              <div class="px-4 py-2 bg-green-50 text-green-700 font-bold text-xs rounded-xl flex items-center gap-1.5 border border-green-200">
                <i class="fa-solid fa-circle-check"></i>
                <span>Baixa Confirmada</span>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = itemsHtml;
}

// ==========================================
// PIX PAYMENT MODAL
// ==========================================
async function openPixModal(invoiceId) {
  const modal = document.getElementById('pix-modal');
  const loading = document.getElementById('pix-modal-loading');
  const content = document.getElementById('pix-modal-content');
  const errorBox = document.getElementById('pix-modal-error');
  const qrContainer = document.getElementById('pix-qrcode-container');

  if (modal) modal.classList.remove('hidden');
  if (loading) loading.classList.remove('hidden');
  if (content) content.classList.add('hidden');
  if (errorBox) errorBox.classList.add('hidden');
  if (qrContainer) qrContainer.innerHTML = '';

  state.currentInvoiceForPix = invoiceId;

  try {
    const data = await apiRequest(`/api/billing/invoices/${invoiceId}/pix`);

    safeSetText('pix-modal-amount', formatCurrency(data.valor));
    safeSetText('pix-modal-due', formatDate(data.vencimento));
    safeSetText('pix-modal-beneficiary', data.beneficiario || 'OBJETIVO INFORMATICA');
    safeSetText('pix-modal-city', data.cidade ? `${data.cidade}` : 'CACHOEIRINHA - PE');
    
    const copiaECola = data.pixCopiaECola || data.pixQrCodePayload;
    const inputCode = document.getElementById('pix-copia-cola-text');
    if (inputCode) inputCode.value = copiaECola;

    // Render QR Code inside container (prefer official IXC base64 image if provided, or render payload)
    if (qrContainer) {
      qrContainer.innerHTML = '';
      if (data.imagemBase64) {
        const img = document.createElement('img');
        img.src = data.imagemBase64.startsWith('data:') 
          ? data.imagemBase64 
          : `data:image/png;base64,${data.imagemBase64}`;
        img.style.maxWidth = '200px';
        img.style.maxHeight = '200px';
        img.className = 'mx-auto rounded-xl shadow-sm';
        img.alt = 'QR Code Pix Oficial IXC';
        qrContainer.appendChild(img);
      } else {
        new QRCode(qrContainer, {
          text: copiaECola,
          width: 200,
          height: 200,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M,
        });
      }
    }

    if (loading) loading.classList.add('hidden');
    if (content) content.classList.remove('hidden');

    // Start real-time payment status polling
    startPixPolling(invoiceId);

  } catch (err) {
    if (loading) loading.classList.add('hidden');
    if (errorBox) {
      errorBox.textContent = err.message || 'Erro ao gerar cobrança Pix.';
      errorBox.classList.remove('hidden');
    }
  }
}

function closePixModal() {
  const modal = document.getElementById('pix-modal');
  if (modal) modal.classList.add('hidden');
  if (state.pixPollInterval) {
    clearInterval(state.pixPollInterval);
    state.pixPollInterval = null;
  }
}

function startPixPolling(invoiceId) {
  if (state.pixPollInterval) clearInterval(state.pixPollInterval);

  state.pixPollInterval = setInterval(async () => {
    try {
      const check = await apiRequest(`/api/billing/invoices/${invoiceId}/check-payment`, { method: 'POST' });
      if (check.pago) {
        clearInterval(state.pixPollInterval);
        state.pixPollInterval = null;
        showToast('🎉 Pagamento Pix confirmado com sucesso!', 'success');
        closePixModal();
        loadInvoices();
        loadDashboardData();
      }
    } catch (e) {
      // Quiet poll
    }
  }, 5000);
}

function copyPixCode() {
  const input = document.getElementById('pix-copia-cola-text');
  if (input) {
    copyToClipboard(input.value, 'Código Pix Copia e Cola copiado com sucesso!');
  }
}

// ==========================================
// CONTRACTS & PLANS VIEW
// ==========================================
async function loadContracts() {
  const container = document.getElementById('contracts-list-container');
  if (!container) return;

  container.innerHTML = `
    <div class="p-12 text-center text-gray-400">
      <i class="fa-solid fa-spinner fa-spin text-3xl mb-3 text-orange-500"></i>
      <p class="font-semibold text-sm">Carregando seus contratos no IXC...</p>
    </div>
  `;

  try {
    const data = await apiRequest('/api/contracts');
    const contracts = data.contratos || [];

    if (contracts.length === 0) {
      container.innerHTML = `
        <div class="p-12 text-center text-gray-400 bg-white rounded-2xl border border-gray-200">
          <i class="fa-solid fa-file-contract text-4xl mb-3 text-gray-300"></i>
          <p class="font-bold text-gray-600">Nenhum contrato ativo localizado no IXC.</p>
        </div>
      `;
      return;
    }

    const html = contracts.map(c => `
      <div class="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm hover-lift flex flex-col justify-between gap-6">
        <div>
          <div class="flex items-center justify-between gap-2 mb-3">
            <span class="px-3 py-1 rounded-full text-xs font-extrabold uppercase ${c.status === 'A' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}">
              ${c.status === 'A' ? '● Contrato Ativo' : '● Suspenso'}
            </span>
            <span class="text-xs text-gray-500 font-bold">Contrato #${c.contrato}</span>
          </div>

          <h3 class="text-xl font-black text-gray-900 mb-1">${c.plano_nome}</h3>
          <p class="text-xs text-gray-500 font-medium mb-4">${c.descricao}</p>

          <div class="grid grid-cols-2 gap-3 p-4 bg-gray-50 rounded-xl mb-4 text-xs">
            <div>
              <span class="text-gray-400 block font-medium">Velocidade</span>
              <span class="font-bold text-gray-800 text-sm">${c.download_mbps} Mbps Fibra</span>
            </div>
            <div>
              <span class="text-gray-400 block font-medium">Status da Conexão</span>
              <span class="font-bold text-green-600 text-sm">${c.status_internet === 'A' ? 'Liberado' : 'Bloqueado'}</span>
            </div>
            <div>
              <span class="text-gray-400 block font-medium">Data de Ativação</span>
              <span class="font-bold text-gray-800">${formatDate(c.data_ativacao)}</span>
            </div>
            <div>
              <span class="text-gray-400 block font-medium">Fidelidade</span>
              <span class="font-bold text-gray-800">${c.fidelidade}</span>
            </div>
          </div>

          <div class="text-xs text-gray-600 flex items-start gap-2">
            <i class="fa-solid fa-location-dot text-orange-500 mt-0.5"></i>
            <span>${c.endereco_instalacao}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 pt-4 border-t border-gray-100">
          <button onclick="viewContractDocument('${c.id}')" class="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs uppercase rounded-xl transition-all flex items-center justify-center gap-2">
            <i class="fa-solid fa-file-lines text-orange-600"></i>
            <span>Visualizar Termo de Adesão</span>
          </button>
        </div>
      </div>
    `).join('');

    container.innerHTML = html;

  } catch (err) {
    container.innerHTML = `
      <div class="p-8 text-center text-red-500 bg-red-50 rounded-xl">
        <p class="font-bold">Erro ao carregar contratos: ${err.message}</p>
      </div>
    `;
  }
}

function viewContractDocument(contractId) {
  window.open(`/api/contracts/${contractId}/document`, '_blank');
}

// ==========================================
// SUPPORT TICKETS VIEW
// ==========================================
async function loadTickets() {
  const container = document.getElementById('tickets-list-container');
  if (!container) return;

  container.innerHTML = `
    <div class="p-12 text-center text-gray-400">
      <i class="fa-solid fa-spinner fa-spin text-3xl mb-3 text-orange-500"></i>
      <p class="font-semibold text-sm">Carregando atendimentos...</p>
    </div>
  `;

  try {
    const data = await apiRequest('/api/support/tickets');
    state.tickets = data.tickets || [];

    if (state.tickets.length === 0) {
      container.innerHTML = `
        <div class="p-12 text-center text-gray-400 bg-white rounded-2xl border border-gray-200">
          <i class="fa-solid fa-headset text-4xl mb-3 text-gray-300"></i>
          <p class="font-bold text-gray-600">Nenhum chamado aberto no momento.</p>
          <p class="text-xs text-gray-400 mt-1">Precisa de suporte? Abra um chamado pelo botão acima.</p>
        </div>
      `;
      return;
    }

    const html = state.tickets.map(t => {
      const isDone = t.status === 'F';
      const statusBadge = isDone 
        ? '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-gray-100 text-gray-600">Finalizado</span>'
        : '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700">Em Atendimento</span>';

      return `
        <div class="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover-lift flex flex-col md:flex-row items-start md:items-center justify-between gap-4 cursor-pointer" onclick="openTicketDetailsModal('${t.id}')">
          <div class="flex items-start gap-4">
            <div class="w-12 h-12 rounded-xl flex items-center justify-center text-xl bg-orange-50 text-orange-600">
              <i class="fa-solid fa-comments"></i>
            </div>
            <div>
              <div class="flex items-center gap-2 mb-1">
                ${statusBadge}
                <span class="text-xs text-gray-400 font-bold">Protocolo: #${t.protocolo}</span>
                <span class="text-xs text-orange-600 font-semibold bg-orange-50 px-2 py-0.5 rounded-md">${t.setor}</span>
              </div>
              <h4 class="font-bold text-gray-900 text-base">${t.assunto}</h4>
              <p class="text-xs text-gray-500">Aberto em: <strong>${formatDate(t.data_abertura)}</strong></p>
            </div>
          </div>

          <button class="px-4 py-2 bg-gray-100 group-hover:bg-orange-600 group-hover:text-white text-gray-700 font-bold text-xs uppercase rounded-xl transition-all flex items-center gap-2">
            <span>Ver Conversa</span>
            <i class="fa-solid fa-chevron-right text-xs"></i>
          </button>
        </div>
      `;
    }).join('');

    container.innerHTML = html;

  } catch (err) {
    container.innerHTML = `
      <div class="p-8 text-center text-red-500 bg-red-50 rounded-xl">
        <p class="font-bold">Erro ao carregar atendimentos: ${err.message}</p>
      </div>
    `;
  }
}

function openNewTicketModal() {
  const modal = document.getElementById('new-ticket-modal');
  if (modal) modal.classList.remove('hidden');
  const select = document.getElementById('new-ticket-contract');
  if (select && state.contracts) {
    select.innerHTML = state.contracts.map(c => `
      <option value="${c.id}">Contrato #${c.contrato} - ${c.plano_nome}</option>
    `).join('');
  }
}

function closeNewTicketModal() {
  const modal = document.getElementById('new-ticket-modal');
  if (modal) modal.classList.add('hidden');
}

async function submitNewTicket(e) {
  e.preventDefault();
  const btn = document.getElementById('submit-ticket-btn');
  const errBox = document.getElementById('new-ticket-error');
  if (errBox) errBox.classList.add('hidden');

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Registrando no IXC...';
  }

  try {
    const setor = document.getElementById('new-ticket-sector')?.value || 'Suporte Técnico';
    const assunto = document.getElementById('new-ticket-subject')?.value || 'Atendimento';
    const descricao = document.getElementById('new-ticket-desc')?.value || '';
    const idContrato = document.getElementById('new-ticket-contract')?.value || '';

    await apiRequest('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify({ setor, assunto, descricao, idContrato }),
    });

    showToast('Chamado registrado no IXC com sucesso!', 'success');
    closeNewTicketModal();
    loadTickets();
  } catch (err) {
    if (errBox) {
      errBox.textContent = err.message || 'Erro ao abrir chamado no IXC.';
      errBox.classList.remove('hidden');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>Abrir Chamado</span>';
    }
  }
}

async function openTicketDetailsModal(ticketId) {
  const modal = document.getElementById('ticket-details-modal');
  const container = document.getElementById('ticket-chat-messages');
  if (modal) modal.classList.remove('hidden');
  if (container) container.innerHTML = '<div class="p-8 text-center text-gray-400"><i class="fa-solid fa-spinner fa-spin"></i> Carregando mensagens...</div>';

  try {
    const ticket = await apiRequest(`/api/support/tickets/${ticketId}`);
    safeSetText('ticket-modal-protocol', `Protocolo: #${ticket.protocolo}`);
    safeSetText('ticket-modal-subject', ticket.assunto);
    safeSetText('ticket-modal-sector', ticket.setor);
    const hidden = document.getElementById('current-ticket-id-hidden');
    if (hidden) hidden.value = ticket.id;

    renderTicketMessages(ticket.mensagens || []);

  } catch (err) {
    if (container) container.innerHTML = `<div class="p-4 text-red-500 text-center">Erro: ${err.message}</div>`;
  }
}

function renderTicketMessages(messages) {
  const container = document.getElementById('ticket-chat-messages');
  if (!container) return;

  const html = messages.map(m => {
    const isClient = m.autor === 'Cliente';
    return `
      <div class="flex flex-col ${isClient ? 'items-end' : 'items-start'} mb-4">
        <div class="text-[11px] text-gray-400 font-semibold mb-1">${m.autor} • ${m.data}</div>
        <div class="max-w-[85%] p-4 rounded-2xl text-sm ${isClient ? 'bg-orange-600 text-white rounded-br-none' : 'bg-gray-100 text-gray-800 rounded-bl-none'}">
          ${m.texto}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = html;
  container.scrollTop = container.scrollHeight;
}

async function sendTicketReply(e) {
  e.preventDefault();
  const input = document.getElementById('ticket-reply-input');
  if (!input) return;
  const msg = input.value.trim();
  if (!msg) return;

  const ticketId = document.getElementById('current-ticket-id-hidden')?.value;
  input.value = '';

  try {
    const res = await apiRequest(`/api/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ mensagem: msg }),
    });

    renderTicketMessages(res.ticket.mensagens);
    showToast('Mensagem enviada!', 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao enviar mensagem.', 'error');
  }
}

function closeTicketDetailsModal() {
  const modal = document.getElementById('ticket-details-modal');
  if (modal) modal.classList.add('hidden');
}

// ==========================================
// USAGE & DIAGNOSTICS VIEW
// ==========================================
async function loadUsageAndDiagnostics() {
  try {
    let urlUsage = '/api/usage/weekly';
    let urlConn = '/api/usage/connection-status';
    if (state.selectedContractId) {
      urlUsage += `?idContrato=${encodeURIComponent(state.selectedContractId)}`;
      urlConn += `?idContrato=${encodeURIComponent(state.selectedContractId)}`;
    }

    const [usageData, connData] = await Promise.all([
      apiRequest(urlUsage),
      apiRequest(urlConn),
    ]);

    // Diagnostics Card
    safeSetText('diag-status', connData.statusTexto || 'Conectado');
    safeSetText('diag-speed', `${connData.downloadAtual || 'Fibra Ativa'}`);
    safeSetText('diag-uptime', connData.uptime || 'Ativo');
    safeSetText('diag-ip', connData.ip || 'Conectado via Radius');
    safeSetText('diag-signal', connData.sinalOptico || '-19.2 dBm');
    safeSetText('diag-franquia', connData.franquia || 'Ilimitada');

    // Full 7-Day Chart
    renderFullUsageChart(usageData.historico || []);

  } catch (err) {
    showToast('Erro ao carregar dados de diagnóstico da conexão.', 'error');
  }
}

function renderFullUsageChart(history) {
  const canvas = document.getElementById('weekly-usage-chart');
  if (!canvas || !history || history.length === 0) return;

  if (state.usageChartInstance) {
    state.usageChartInstance.destroy();
  }

  const labels = history.map(h => `${h.diaSemana} (${h.data.substring(5)})`);
  const downloadData = history.map(h => h.downloadGb);
  const uploadData = history.map(h => h.uploadGb);

  const ctx = canvas.getContext('2d');
  state.usageChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Download (GB)',
          data: downloadData,
          backgroundColor: '#ea580c',
          borderRadius: 8,
        },
        {
          label: 'Upload (GB)',
          data: uploadData,
          backgroundColor: '#f59e0b',
          borderRadius: 8,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { font: { family: 'Inter', weight: 'bold' } }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: { display: true, text: 'Tráfego em Gigabytes (GB)' }
        }
      }
    }
  });
}

// Trust Unblock Action
async function requestTrustUnblock() {
  if (!confirm('Deseja solicitar o Desbloqueio em Confiança? Sua conexão será liberada temporariamente por 48 horas enquanto o pagamento via Pix é processado.')) {
    return;
  }

  try {
    const res = await apiRequest('/api/usage/trust-unblock', {
      method: 'POST',
      body: JSON.stringify({ idContrato: state.selectedContractId }),
    });

    showToast(res.message, 'success');
    loadDashboardData();
  } catch (err) {
    showToast(err.message || 'Não foi possível solicitar o desbloqueio.', 'error');
  }
}

// ==========================================
// PROFILE VIEW
// ==========================================
async function loadProfile() {
  try {
    const p = await apiRequest('/api/profile');
    safeSetText('prof-name', p.nome);
    safeSetText('prof-cpf', p.cpf);
    safeSetText('prof-email', p.email || 'Não informado');
    safeSetText('prof-phone', p.telefone || 'Não informado');
    safeSetText('prof-address', p.endereco || 'Não informado');
  } catch (err) {
    showToast('Erro ao carregar perfil.', 'error');
  }
}

// ==========================================
// INITIAL BOOTSTRAP
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  initAuth();

  // Tab buttons click listeners
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const tabId = btn.dataset.tab;
      if (tabId) switchTab(tabId);
    });
  });

  // Forms submit listeners
  const newTicketForm = document.getElementById('new-ticket-form');
  if (newTicketForm) newTicketForm.addEventListener('submit', submitNewTicket);

  const ticketReplyForm = document.getElementById('ticket-reply-form');
  if (ticketReplyForm) ticketReplyForm.addEventListener('submit', sendTicketReply);

  // Validate existing session with backend
  if (state.token) {
    try {
      await apiRequest('/api/auth/me');
      showApp();
    } catch (e) {
      logout();
    }
  } else {
    logout();
  }
});
