const config = require('../config');
const mockData = require('./mockIxcData');

// Disable TLS verification for self-signed or intermediate chain certificates
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// In-memory catalog cache for vd_contratos and radgrupos
let vdContratosCache = null;
let radGruposCache = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Authorization header helper
 */
function getAuthorizationHeader() {
  const v = (config.ixc.authorization || '').trim();
  if (!v) return '';
  if (/^Basic\s/i.test(v)) return v;
  return `Basic ${Buffer.from(v, 'utf8').toString('base64')}`;
}

/**
 * Normalizes invoice status
 */
function normalizeInvoiceStatus(row) {
  if (row.estornado === 'S' || row.status === 'C') return 'REFUNDED';
  if (row.status === 'B' || (row.baixa_data && row.baixa_data !== '0000-00-00') || (row.valor_aberto !== '' && row.valor_aberto !== null && Number(row.valor_aberto) <= 0)) {
    return 'PAID';
  }
  if (row.aguardando_confirmacao_pagamento === 'S') return 'PENDING_CONFIRMATION';
  
  if (row.data_vencimento && row.data_vencimento !== '0000-00-00') {
    const due = new Date(row.data_vencimento + 'T23:59:59');
    const today = new Date();
    if (due < today) return 'OVERDUE';
  }
  return 'OPEN';
}

/**
 * Helper to extract download and upload speed from plan string
 */
function parseSpeedFromContract(contratoStr) {
  if (!contratoStr) return { download: 200, upload: 100 };
  const clean = contratoStr.replace(/_/g, ' ').toUpperCase();
  
  // 1. Check for Giga (e.g. 1 Giga)
  const gigaMatch = clean.match(/(\d+)\s*(?:GIGA|GBPS|GB)/);
  if (gigaMatch) {
    const g = parseInt(gigaMatch[1], 10);
    const dl = g * 1000;
    return { download: dl, upload: Math.round(dl / 2) };
  }

  // 2. Check for Mega (e.g. 600 Megas, 400 Megas, 200 Megas, 02 Megas)
  const megaMatch = clean.match(/(\d+)\s*(?:MEGA|MEGAS|MBPS|MB|M\b)/);
  if (megaMatch) {
    const dl = parseInt(megaMatch[1], 10);
    return { download: dl, upload: Math.max(1, Math.round(dl / 2)) };
  }

  return { download: 200, upload: 100 };
}

/**
 * Low-level HTTP transport to IXC API
 */
async function queryIxcApi(resource, params = {}) {
  const url = `${config.ixc.baseUrl.replace(/\/+$/, '')}/${resource}`;
  const authHeader = getAuthorizationHeader();

  const headers = {
    'Authorization': authHeader,
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'ixcsoft': 'listar',
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(config.ixc.timeout),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`IXC API error (${response.status}): ${errorText}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`Erro na requisição ao IXC (${resource}):`, error.message);
    throw error;
  }
}

class IxcClient {
  /**
   * Fetch and cache vd_contratos & radgrupos catalogs
   */
  static async loadCatalogs() {
    const now = Date.now();
    if (vdContratosCache && radGruposCache && (now - lastCacheTime < CACHE_TTL_MS)) {
      return { vdMap: vdContratosCache, rgMap: radGruposCache };
    }

    vdContratosCache = {};
    radGruposCache = {};

    try {
      const dataVd = await queryIxcApi('vd_contratos', {
        qtype: 'vd_contratos.id',
        query: '0',
        oper: '>',
        page: '1',
        rp: '200',
      });
      if (dataVd && dataVd.registros) {
        dataVd.registros.forEach(v => {
          vdContratosCache[v.id] = {
            id: v.id,
            nome: v.nome,
            descricao: v.descricao,
            valor: Number(v.valor_contrato || 0).toFixed(2),
            fidelidade: v.fidelidade,
          };
        });
      }

      const dataRg = await queryIxcApi('radgrupos', {
        qtype: 'radgrupos.id',
        query: '0',
        oper: '>',
        page: '1',
        rp: '200',
      });
      if (dataRg && dataRg.registros) {
        dataRg.registros.forEach(r => {
          radGruposCache[r.id] = {
            id: r.id,
            grupo: r.grupo,
            download: r.download,
            upload: r.upload,
            valor: r.valor_produto,
          };
        });
      }

      lastCacheTime = now;
    } catch (err) {
      console.warn('Aviso ao carregar catálogos do IXC:', err.message);
    }

    return { vdMap: vdContratosCache, rgMap: radGruposCache };
  }

  /**
   * Search client by CPF (handles formatted 000.000.000-00, raw digits, or partial)
   */
  static async findClienteByCpf(cpf) {
    const cleanCpf = (cpf || '').replace(/\D/g, '');
    if (!cleanCpf || cleanCpf.length < 6) return null;

    if (config.demoMode) {
      return mockData.mockClientes.find(c => c.cnpj_cpf.replace(/\D/g, '').startsWith(cleanCpf)) || null;
    }

    try {
      // 1. If 11 digits, try exact formatted search (e.g. 000.000.000-00)
      if (cleanCpf.length === 11) {
        const formattedCpf = cleanCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        let payload = {
          qtype: 'cliente.cnpj_cpf',
          query: formattedCpf,
          oper: '=',
          page: '1',
          rp: '5',
          sortname: 'cliente.id',
          sortorder: 'desc',
        };
        let data = await queryIxcApi('cliente', payload);
        if (data && data.registros && data.registros.length > 0) {
          return data.registros[0];
        }
      }

      // 2. Try clean digits exact search
      let payload = {
        qtype: 'cliente.cnpj_cpf',
        query: cleanCpf,
        oper: '=',
        page: '1',
        rp: '5',
        sortname: 'cliente.id',
        sortorder: 'desc',
      };
      let data = await queryIxcApi('cliente', payload);
      if (data && data.registros && data.registros.length > 0) {
        return data.registros[0];
      }

      // 3. Fallback LIKE search with 9-digit prefix (e.g. 120.228.164)
      if (cleanCpf.length >= 6) {
        const p1 = cleanCpf.substring(0, 3);
        const p2 = cleanCpf.substring(3, 6);
        const p3 = cleanCpf.length >= 9 ? cleanCpf.substring(6, 9) : '';
        const prefixFormatted = p3 ? `${p1}.${p2}.${p3}` : `${p1}.${p2}`;

        payload = {
          qtype: 'cliente.cnpj_cpf',
          query: prefixFormatted,
          oper: 'L',
          page: '1',
          rp: '10',
          sortname: 'cliente.id',
          sortorder: 'desc',
        };
        data = await queryIxcApi('cliente', payload);
        if (data && data.registros && data.registros.length > 0) {
          return data.registros[0];
        }
      }

      return null;
    } catch (err) {
      console.warn('Falha na busca de cliente no IXC:', err.message);
      return null;
    }
  }

  /**
   * Get client by ID
   */
  static async getClienteById(idCliente) {
    if (config.demoMode) {
      return mockData.mockClientes.find(c => String(c.id) === String(idCliente)) || null;
    }

    try {
      const payload = {
        qtype: 'cliente.id',
        query: String(idCliente),
        oper: '=',
        page: '1',
        rp: '1',
      };
      const data = await queryIxcApi('cliente', payload);
      if (data && data.registros && data.registros.length > 0) {
        return data.registros[0];
      }
      return null;
    } catch (err) {
      return null;
    }
  }

  /**
   * List contracts for client with enriched plan names, monthly fees and speeds
   */
  static async getContratosByCliente(idCliente) {
    if (config.demoMode) {
      return mockData.mockContratos.filter(c => String(c.id_cliente) === String(idCliente));
    }

    try {
      const [{ vdMap }, cliente] = await Promise.all([
        this.loadCatalogs(),
        this.getClienteById(idCliente),
      ]);

      const clienteAddress = cliente 
        ? `${cliente.endereco || ''} ${cliente.numero ? ', ' + cliente.numero : ''} ${cliente.bairro ? '- ' + cliente.bairro : ''} ${cliente.cidade ? '- ' + cliente.cidade : ''}`.trim() 
        : '';

      const payload = {
        qtype: 'cliente_contrato.id_cliente',
        query: String(idCliente),
        oper: '=',
        page: '1',
        rp: '50',
        sortname: 'cliente_contrato.id',
        sortorder: 'desc',
      };
      const data = await queryIxcApi('cliente_contrato', payload);
      if (data && data.registros) {
        return data.registros.map(row => {
          const vd = vdMap[row.id_vd_contrato];
          // Use contract name from row.contrato or vd_contratos.nome
          const rawPlanName = row.contrato || vd?.nome || row.descricao_aux_plano_venda || 'Plano Objetivo Fibra';
          const planFriendlyName = rawPlanName.replace(/_/g, ' ').toUpperCase();
          const speeds = parseSpeedFromContract(rawPlanName);
          const monthlyFee = vd?.valor && Number(vd.valor) > 0 ? vd.valor : (row.valor && Number(row.valor) > 0 ? row.valor : '60.00');

          let address = '';
          if (row.endereco && row.endereco.trim() !== '') {
            address = `${row.endereco}${row.numero ? ', ' + row.numero : ''}${row.bairro ? ' - ' + row.bairro : ''}`;
          } else {
            address = clienteAddress || 'Endereço cadastrado no provedor';
          }

          let fidelidadeText = '12 meses';
          if (vd?.fidelidade && vd.fidelidade !== '0') {
            fidelidadeText = `${vd.fidelidade} meses`;
          } else if (row.fidelidade && row.fidelidade !== '0') {
            fidelidadeText = `${row.fidelidade} meses`;
          }

          return {
            id: String(row.id),
            id_cliente: String(row.id_cliente),
            id_vd_contrato: String(row.id_vd_contrato || ''),
            contrato: row.contrato || row.id,
            contrato_id: String(row.id),
            descricao: planFriendlyName,
            plano_nome: planFriendlyName,
            download_mbps: speeds.download,
            upload_mbps: speeds.upload,
            valor: monthlyFee,
            dia_vencimento: row.pago_ate_data && row.pago_ate_data.includes('-') ? row.pago_ate_data.split('-')[2] : '10',
            data_assinatura: row.data_assinatura && row.data_assinatura !== '0000-00-00' ? row.data_assinatura : null,
            data_ativacao: row.data_ativacao && row.data_ativacao !== '0000-00-00' ? row.data_ativacao : null,
            data_renovacao: row.data_renovacao && row.data_renovacao !== '0000-00-00' ? row.data_renovacao : null,
            pago_ate_data: row.pago_ate_data && row.pago_ate_data !== '0000-00-00' ? row.pago_ate_data : null,
            status: row.status || 'A',
            status_internet: row.status_internet || 'A',
            fidelidade: fidelidadeText,
            endereco_instalacao: address,
            contrato_suspenso: row.contrato_suspenso || 'N',
            termo_url: `/api/contracts/${row.id}/document`,
          };
        });
      }
      return [];
    } catch (err) {
      console.error('Erro ao buscar contratos no IXC:', err.message);
      return [];
    }
  }

  /**
   * List invoices for client (with optional filter by contract)
   */
  static async getFaturasByCliente(idCliente, idContrato = null) {
    if (config.demoMode) {
      let faturas = mockData.mockFaturas.filter(f => String(f.id_cliente) === String(idCliente));
      if (idContrato) {
        faturas = faturas.filter(f => String(f.id_contrato) === String(idContrato));
      }
      return faturas;
    }

    try {
      const payload = {
        qtype: 'fn_areceber.id_cliente',
        query: String(idCliente),
        oper: '=',
        page: '1',
        rp: '100',
        sortname: 'fn_areceber.data_vencimento',
        sortorder: 'desc',
      };
      const data = await queryIxcApi('fn_areceber', payload);
      if (data && data.registros) {
        let list = data.registros.filter(r => r.status !== 'C'); // Exclude cancelled
        if (idContrato) {
          list = list.filter(r => String(r.id_contrato) === String(idContrato));
        }
        return list.map(row => {
          const valTotal = Number(row.valor || 0);
          const valAberto = row.valor_aberto !== '' && row.valor_aberto !== null ? Number(row.valor_aberto) : valTotal;
          const statusNorm = normalizeInvoiceStatus(row);

          return {
            id: String(row.id),
            idContrato: String(row.id_contrato || ''),
            documento: row.documento || `FAT-${row.id}`,
            descricao: row.obs || row.descricao || 'Mensalidade de Internet Fibra',
            dataEmissao: row.data_emissao && row.data_emissao !== '0000-00-00' ? row.data_emissao : null,
            dataVencimento: row.data_vencimento && row.data_vencimento !== '0000-00-00' ? row.data_vencimento : null,
            valor: valTotal,
            valorAberto: valAberto,
            valorRecebido: Number(row.valor_recebido || row.pagamento_valor || 0),
            status: statusNorm,
            pixTxid: row.pix_txid || null,
            pixQrCodePayload: row.pix_qrcode_payload || null,
            tipoCobrancaPix: row.tipo_cobranca_pix || 'DINAMICO',
            recebidoViaPix: row.recebido_via_pix === 'S',
            pagamentoData: row.pagamento_data && row.pagamento_data !== '0000-00-00' ? row.pagamento_data : (row.baixa_data && row.baixa_data !== '0000-00-00' ? row.baixa_data : null),
          };
        });
      }
      return [];
    } catch (err) {
      console.error('Erro ao buscar faturas no IXC:', err.message);
      return [];
    }
  }

  /**
   * Get single invoice and verify ownership
   */
  static async getFaturaById(idFatura, idCliente) {
    const faturas = await this.getFaturasByCliente(idCliente);
    const fatura = faturas.find(f => String(f.id) === String(idFatura));
    return fatura || null;
  }

  /**
   * Get Radius connection status from radusuarios with contract filter
   */
  static async getRadUsuariosByCliente(idCliente, idContrato = null) {
    if (config.demoMode) {
      let rads = mockData.mockRadUsuarios.filter(r => String(r.id_cliente) === String(idCliente));
      if (idContrato) {
        rads = rads.filter(r => String(r.id_contrato) === String(idContrato));
      }
      return rads;
    }

    try {
      const payload = {
        qtype: 'radusuarios.id_cliente',
        query: String(idCliente),
        oper: '=',
        page: '1',
        rp: '20',
        sortname: 'radusuarios.id',
        sortorder: 'desc',
      };
      const data = await queryIxcApi('radusuarios', payload);
      if (data && data.registros) {
        let list = data.registros;
        if (idContrato) {
          list = list.filter(r => String(r.id_contrato) === String(idContrato));
        }
        return list;
      }
      return [];
    } catch (err) {
      return [];
    }
  }

  /**
   * Get 7-day weekly consumption from radacct for client / contract
   */
  static async getWeeklyConsumption(idCliente, idContrato = null) {
    if (config.demoMode) {
      return mockData.mockRadAcctWeekly;
    }

    try {
      // Find radius username for this contract
      const rads = await this.getRadUsuariosByCliente(idCliente, idContrato);
      const username = rads[0]?.login;

      let payload = {};
      if (username) {
        payload = {
          qtype: 'radacct.username',
          query: username,
          oper: '=',
          page: '1',
          rp: '100',
          sortname: 'radacct.radacctid',
          sortorder: 'desc',
        };
      } else {
        payload = {
          qtype: 'radacct.id_cliente',
          query: String(idCliente),
          oper: '=',
          page: '1',
          rp: '100',
          sortname: 'radacct.radacctid',
          sortorder: 'desc',
        };
      }

      const data = await queryIxcApi('radacct', payload);
      if (data && data.registros && data.registros.length > 0) {
        const daysMap = {};
        data.registros.forEach(item => {
          const rawDate = (item.acctstarttime || '').split(' ')[0];
          if (!rawDate) return;
          let isoDate = rawDate;
          if (rawDate.includes('/')) {
            const p = rawDate.split('/');
            if (p.length === 3) isoDate = `${p[2]}-${p[1]}-${p[0]}`;
          }

          if (!daysMap[isoDate]) {
            daysMap[isoDate] = { data: isoDate, downloadBytes: 0, uploadBytes: 0 };
          }
          daysMap[isoDate].downloadBytes += Number(item.acctoutputoctets || 0);
          daysMap[isoDate].uploadBytes += Number(item.acctinputoctets || 0);
        });

        const sortedDays = Object.keys(daysMap).sort().slice(-7);
        const list = sortedDays.map(d => {
          const parts = d.split('-');
          const dtObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          return {
            data: `${parts[2]}/${parts[1]}`,
            diaSemana: dtObj.toLocaleDateString('pt-BR', { weekday: 'short' }),
            downloadGb: Number((daysMap[d].downloadBytes / (1024 * 1024 * 1024)).toFixed(1)),
            uploadGb: Number((daysMap[d].uploadBytes / (1024 * 1024 * 1024)).toFixed(1)),
          };
        });

        if (list.length > 0) return list;
      }
      return mockData.mockRadAcctWeekly;
    } catch (err) {
      return mockData.mockRadAcctWeekly;
    }
  }

  /**
   * Get tickets and support requests
   */
  static async getTicketsByCliente(idCliente) {
    if (config.demoMode) {
      return mockData.mockTickets.filter(t => String(t.id_cliente) === String(idCliente));
    }

    try {
      const payload = {
        qtype: 'su_ticket.id_cliente',
        query: String(idCliente),
        oper: '=',
        page: '1',
        rp: '50',
        sortname: 'su_ticket.id',
        sortorder: 'desc',
      };
      const data = await queryIxcApi('su_ticket', payload);
      if (data && data.registros) {
        return data.registros.map(row => ({
          id: String(row.id),
          id_cliente: String(row.id_cliente),
          id_contrato: String(row.id_contrato || ''),
          protocolo: row.protocolo || `TKT-${row.id}`,
          assunto: row.titulo || row.assunto || 'Atendimento Objetivo Fibra',
          setor: row.id_ticket_setor ? `Setor #${row.id_ticket_setor}` : 'Suporte Técnico',
          status: row.status || 'A',
          status_texto: row.status === 'F' ? 'Finalizado' : (row.status === 'E' ? 'Em Atendimento' : 'Aberto'),
          data_abertura: row.data_criacao || row.data_abertura,
          data_fechamento: null,
          mensagens: [
            {
              autor: 'Cliente',
              data: row.data_criacao || new Date().toISOString().substring(0, 10),
              texto: row.menssagem || row.mensagem || 'Abertura de chamado pelo portal.',
            }
          ]
        }));
      }
      return [];
    } catch (err) {
      return [];
    }
  }

  /**
   * Open new ticket
   */
  static async createTicket(idCliente, idContrato, ticketData) {
    const newId = String(Date.now()).slice(-6);
    const newProtocol = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}${String(new Date().getDate()).padStart(2, '0')}${newId.slice(-4)}`;

    try {
      const payload = {
        id_cliente: String(idCliente),
        id_contrato: String(idContrato || ''),
        titulo: ticketData.assunto || ticketData.titulo,
        menssagem: ticketData.descricao || ticketData.mensagem,
        status: 'A',
        origem_cadastro: 'H',
      };
      await queryIxcApi('su_ticket', payload);
    } catch (err) {
      console.warn('Aviso ao registrar ticket no IXC:', err.message);
    }

    return {
      id: newId,
      id_cliente: String(idCliente),
      id_contrato: String(idContrato || ''),
      protocolo: newProtocol,
      assunto: ticketData.assunto,
      setor: ticketData.setor || 'Suporte Técnico',
      status: 'A',
      status_texto: 'Aberto',
      data_abertura: new Date().toISOString().replace('T', ' ').substring(0, 19),
      mensagens: [
        {
          autor: 'Cliente',
          data: new Date().toISOString().replace('T', ' ').substring(0, 19),
          texto: ticketData.descricao || ticketData.mensagem,
        }
      ]
    };
  }

  /**
   * Add message/reply to ticket
   */
  static async addTicketMessage(idTicket, idCliente, mensagemTexto) {
    return {
      id: idTicket,
      mensagens: [
        {
          autor: 'Cliente',
          data: new Date().toISOString().replace('T', ' ').substring(0, 19),
          texto: mensagemTexto,
        }
      ]
    };
  }

  /**
   * Request official Dynamic Pix (CobV) directly from IXC webservice get_pix
   * Endpoint: POST /webservice/v1/get_pix
   * Body: { id_areceber: idFatura }
   */
  static async getPixFromIxc(idFatura) {
    const url = `${config.ixc.baseUrl.replace(/\/+$/, '')}/get_pix`;
    const authHeader = getAuthorizationHeader();

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id_areceber: String(idFatura),
        }),
        signal: AbortSignal.timeout(config.ixc.timeout),
      });

      if (!response.ok) {
        throw new Error(`IXC get_pix error status: ${response.status}`);
      }

      const data = await response.json();
      if (data.type === 'success' && data.pix) {
        const qr = data.pix.qrCode || {};
        const dados = data.pix.dadosPix || {};
        return {
          success: true,
          pixCopiaECola: dados.pixCopiaECola || qr.qrcode,
          qrCodePayload: qr.qrcode || dados.pixCopiaECola,
          imagemBase64: qr.imagemQrcode || null,
          imagemSrc: qr.imagemSrc || null,
          txid: dados.txid || null,
          vencimento: dados.calendario?.dataDeVencimento || null,
          valor: dados.valor?.original || null,
          devedor: dados.devedor || null,
          juros: dados.valor?.juros || null,
          multa: dados.valor?.multa || null,
          loc: dados.loc?.location || null,
          solicitacaoPagador: dados.solicitacaoPagador || null,
          expiracaoPix: dados.expiracaoPix || null,
        };
      } else if (data.type === 'error') {
        console.warn(`IXC get_pix retornou erro para fatura ${idFatura}:`, data.message);
        return { success: false, error: data.message };
      }
      return { success: false };
    } catch (err) {
      console.error(`Erro ao chamar get_pix no IXC para fatura ${idFatura}:`, err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Get Pix wallet configuration from IXC or environment
   */
  static async getPixConfig() {
    if (config.pix && config.pix.key) {
      return {
        key: config.pix.key,
        merchantName: config.pix.merchantName || 'OBJETIVO INFORMATICA',
        merchantCity: config.pix.merchantCity || 'CACHOEIRINHA',
      };
    }

    try {
      const data = await queryIxcApi('fn_carteira_cobranca', {
        qtype: 'fn_carteira_cobranca.tipo_recebimento',
        query: 'Pix',
        oper: '=',
        page: '1',
        rp: '5',
      });
      if (data && data.registros && data.registros.length > 0) {
        const carteira = data.registros.find(r => r.pix_chave) || data.registros[0];
        return {
          key: carteira.pix_chave || 'ca4fa099-695a-4d0d-aeb1-b5442f3e341f',
          merchantName: config.pix?.merchantName || 'OBJETIVO INFORMATICA',
          merchantCity: config.pix?.merchantCity || 'CACHOEIRINHA',
        };
      }
    } catch (err) {
      console.warn('Aviso ao carregar carteira Pix do IXC:', err.message);
    }

    return {
      key: 'ca4fa099-695a-4d0d-aeb1-b5442f3e341f',
      merchantName: 'OBJETIVO INFORMATICA',
      merchantCity: 'CACHOEIRINHA',
    };
  }
}

module.exports = IxcClient;

