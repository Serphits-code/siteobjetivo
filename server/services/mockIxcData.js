/**
 * Mock data simulating real IXC Soft database responses.
 * Used when IXC credentials are not yet configured or in DEMO mode.
 */

const mockClientes = [
  {
    id: "1050",
    razao: "Lucas Silva de Almeida",
    fantasia: "Lucas Silva",
    cnpj_cpf: "12345678900",
    email: "lucas.almeida@exemplo.com",
    telefone_celular: "(81) 99876-5432",
    telefone_comercial: "(81) 3456-7890",
    endereco: "Rua das Palmeiras, 350, Apto 402",
    bairro: "Boa Viagem",
    cidade: "Recife",
    uf: "PE",
    cep: "51020-000",
    ativo: "S",
    status_conexao: "A", // A = Ativo
  },
  {
    id: "1051",
    razao: "Mariana Costa Santos",
    fantasia: "Mariana Costa",
    cnpj_cpf: "98765432100",
    email: "mariana.costa@exemplo.com",
    telefone_celular: "(81) 98765-4321",
    telefone_comercial: "",
    endereco: "Av. Bernardo Vieira de Melo, 1200",
    bairro: "Piedade",
    cidade: "Jaboatão dos Guararapes",
    uf: "PE",
    cep: "54410-010",
    ativo: "S",
    status_conexao: "A",
  }
];

const mockContratos = [
  {
    id: "201",
    id_cliente: "1050",
    contrato: "201",
    descricao: "Plano Objetivo Fibra 500 Mega + Objetivo Play",
    plano_nome: "500 Mega Fibra Ultra",
    download_mbps: 500,
    upload_mbps: 250,
    valor: "99.90",
    dia_vencimento: "10",
    data_assinatura: "2024-03-15",
    data_ativacao: "2024-03-18",
    data_renovacao: "2025-03-18",
    pago_ate_data: "2026-08-10",
    status: "A", // A = Ativo, I = Inativo, D = Desativado
    status_internet: "A", // A = Ativo, S = Suspenso
    fidelidade: "12 meses (restam 3 meses)",
    endereco_instalacao: "Rua das Palmeiras, 350, Apto 402 - Boa Viagem, Recife/PE",
    bloqueio_automatico: "N",
    contrato_suspenso: "N",
    termo_url: "/docs/termo-adesao-201.pdf",
  },
  {
    id: "202",
    id_cliente: "1050",
    contrato: "202",
    descricao: "Plano Objetivo Fibra 700 Mega Gamer - Ponto Comercial",
    plano_nome: "700 Mega Gamer Pro",
    download_mbps: 700,
    upload_mbps: 350,
    valor: "129.90",
    dia_vencimento: "20",
    data_assinatura: "2025-01-10",
    data_ativacao: "2025-01-12",
    data_renovacao: "2026-01-12",
    pago_ate_data: "2026-08-20",
    status: "A",
    status_internet: "A",
    fidelidade: "12 meses",
    endereco_instalacao: "Av. Conselheiro Aguiar, 1500, Sala 304 - Boa Viagem, Recife/PE",
    bloqueio_automatico: "N",
    contrato_suspenso: "N",
    termo_url: "/docs/termo-adesao-202.pdf",
  }
];

const mockFaturas = [
  {
    id: "50101",
    id_cliente: "1050",
    id_contrato: "201",
    documento: "FAT-2026-08-201",
    descricao: "Mensalidade 500 Mega - Ref. Agosto/2026",
    data_emissao: "2026-08-01",
    data_vencimento: "2026-08-25", // A vencer
    valor: "99.90",
    valor_aberto: "99.90",
    valor_recebido: "0.00",
    status: "A", // A = Aberto
    aguardando_confirmacao_pagamento: "N",
    estornado: "N",
    boleto: "https://exemplo-gateway.com.br/boleto/50101.pdf",
    gateway_link: "https://exemplo-gateway.com.br/cobranca/50101",
    linha_digitavel: "34191.09008 00000.123456 78900.123456 1 9500000009990",
    pix_txid: "OBJPIX20260850101XYZ99",
    pix_qrcode_payload: "00020126580014br.gov.bcb.pix0136123e4567-e89b-12d3-a456-426614174000520400005303986540599.905802BR5920OBJETIVO FIBRA LTDA6006RECIFE62070503***6304ABCD",
    tipo_cobranca_pix: "DINAMICO",
    recebido_via_pix: "N",
  },
  {
    id: "50102",
    id_cliente: "1050",
    id_contrato: "202",
    documento: "FAT-2026-08-202",
    descricao: "Mensalidade 700 Mega Pro - Ref. Agosto/2026",
    data_emissao: "2026-08-01",
    data_vencimento: "2026-08-15", // Vencida
    valor: "129.90",
    valor_aberto: "129.90",
    valor_recebido: "0.00",
    status: "A",
    aguardando_confirmacao_pagamento: "N",
    estornado: "N",
    boleto: "https://exemplo-gateway.com.br/boleto/50102.pdf",
    gateway_link: "https://exemplo-gateway.com.br/cobranca/50102",
    linha_digitavel: "34191.09008 00000.654321 78900.654321 2 9500000012990",
    pix_txid: "OBJPIX20260850102XYZ88",
    pix_qrcode_payload: "00020126580014br.gov.bcb.pix0136987e6543-e89b-12d3-a456-4266141740005204000053039865406129.905802BR5920OBJETIVO FIBRA LTDA6006RECIFE62070503***6304BEEF",
    tipo_cobranca_pix: "DINAMICO",
    recebido_via_pix: "N",
  },
  {
    id: "50099",
    id_cliente: "1050",
    id_contrato: "201",
    documento: "FAT-2026-07-201",
    descricao: "Mensalidade 500 Mega - Ref. Julho/2026",
    data_emissao: "2026-07-01",
    data_vencimento: "2026-07-10",
    valor: "99.90",
    valor_aberto: "0.00",
    valor_recebido: "99.90",
    status: "B", // B = Baixado / Pago
    pagamento_data: "2026-07-08 14:32:10",
    pagamento_valor: "99.90",
    baixa_data: "2026-07-08",
    aguardando_confirmacao_pagamento: "N",
    estornado: "N",
    boleto: "https://exemplo-gateway.com.br/boleto/50099.pdf",
    gateway_link: "https://exemplo-gateway.com.br/cobranca/50099",
    linha_digitavel: "34191.09008 00000.123456 78900.123456 1 9450000009990",
    pix_txid: "OBJPIX20260750099XYZ77",
    pix_qrcode_payload: "",
    tipo_cobranca_pix: "DINAMICO",
    recebido_via_pix: "S",
  },
  {
    id: "50098",
    id_cliente: "1050",
    id_contrato: "202",
    documento: "FAT-2026-07-202",
    descricao: "Mensalidade 700 Mega Pro - Ref. Julho/2026",
    data_emissao: "2026-07-01",
    data_vencimento: "2026-07-20",
    valor: "129.90",
    valor_aberto: "0.00",
    valor_recebido: "129.90",
    status: "B",
    pagamento_data: "2026-07-19 11:15:00",
    pagamento_valor: "129.90",
    baixa_data: "2026-07-19",
    aguardando_confirmacao_pagamento: "N",
    estornado: "N",
    boleto: "https://exemplo-gateway.com.br/boleto/50098.pdf",
    gateway_link: "https://exemplo-gateway.com.br/cobranca/50098",
    linha_digitavel: "34191.09008 00000.654321 78900.654321 2 9450000012990",
    pix_txid: "OBJPIX20260750098XYZ66",
    pix_qrcode_payload: "",
    tipo_cobranca_pix: "DINAMICO",
    recebido_via_pix: "S",
  }
];

const mockRadUsuarios = [
  {
    id: "801",
    id_cliente: "1050",
    id_contrato: "201",
    login: "lucas.almeida.fibra",
    online: "S", // S = Online, N = Offline
    uptime: "14 dias, 08:23:45",
    framedipaddress: "177.128.45.102",
    callingstationid: "F8:E7:1E:AA:BB:CC",
    nasipaddress: "10.0.0.1",
    download_atual: "485.4 Mbps",
    upload_atual: "242.1 Mbps",
    franquia_consumo: "Ilimitada",
    franquia_atingida: "N",
    mac_ont: "ZTEG08FA1234",
    potencia_optica_rx: "-19.4 dBm (Excelente)",
  },
  {
    id: "802",
    id_cliente: "1050",
    id_contrato: "202",
    login: "lucas.gamer.pro",
    online: "S",
    uptime: "5 dias, 12:40:10",
    framedipaddress: "177.128.45.188",
    callingstationid: "F8:E7:1E:DD:EE:FF",
    nasipaddress: "10.0.0.1",
    download_atual: "692.0 Mbps",
    upload_atual: "345.8 Mbps",
    franquia_consumo: "Ilimitada",
    franquia_atingida: "N",
    mac_ont: "HWTC12AB5678",
    potencia_optica_rx: "-18.2 dBm (Excelente)",
  }
];

const mockRadAcctWeekly = [
  { data: "2026-08-14", diaSemana: "Sex", downloadGb: 18.4, uploadGb: 2.1, sessoes: 2 },
  { data: "2026-08-15", diaSemana: "Sáb", downloadGb: 28.9, uploadGb: 4.3, sessoes: 3 },
  { data: "2026-08-16", diaSemana: "Dom", downloadGb: 34.2, uploadGb: 5.1, sessoes: 1 },
  { data: "2026-08-17", diaSemana: "Seg", downloadGb: 14.8, uploadGb: 1.9, sessoes: 1 },
  { data: "2026-08-18", diaSemana: "Ter", downloadGb: 16.5, uploadGb: 2.4, sessoes: 2 },
  { data: "2026-08-19", diaSemana: "Qua", downloadGb: 21.0, uploadGb: 3.2, sessoes: 1 },
  { data: "2026-08-20", diaSemana: "Qui", downloadGb: 12.3, uploadGb: 1.8, sessoes: 1 },
];

const mockTickets = [
  {
    id: "3001",
    id_cliente: "1050",
    id_contrato: "201",
    protocolo: "202608200001",
    assunto: "Dúvida sobre fatura e alteração de vencimento",
    setor: "Financeiro",
    status: "F", // A = Aberto, E = Em Execução, F = Finalizado
    status_texto: "Finalizado",
    data_abertura: "2026-08-10 10:20:00",
    data_fechamento: "2026-08-10 14:45:00",
    mensagens: [
      {
        autor: "Cliente",
        data: "2026-08-10 10:20:00",
        texto: "Olá, gostaria de saber se é possível alterar o dia de vencimento da minha fatura para o dia 15."
      },
      {
        autor: "Atendente (Objetivo Fibra)",
        data: "2026-08-10 14:45:00",
        texto: "Olá Lucas! Sua solicitação foi atendida. A partir do próximo ciclo de faturamento, o vencimento será no dia 15. Obrigado pelo contato!"
      }
    ]
  },
  {
    id: "3002",
    id_cliente: "1050",
    id_contrato: "201",
    protocolo: "202608190042",
    assunto: "Solicitação de visita técnica para troca de cômodo do roteador Wi-Fi 6",
    setor: "Suporte Técnico",
    status: "E", // E = Em Execução
    status_texto: "Em Atendimento / OS Agendada",
    data_abertura: "2026-08-19 16:30:00",
    data_fechamento: null,
    mensagens: [
      {
        autor: "Cliente",
        data: "2026-08-19 16:30:00",
        texto: "Boa tarde, mudei meu escritório para o segundo andar e preciso remanejar o ponto de fibra e o roteador Wi-Fi 6."
      },
      {
        autor: "Suporte Técnico (Objetivo Fibra)",
        data: "2026-08-19 17:10:00",
        texto: "Olá Lucas! Abrimos a Ordem de Serviço #OS-8942. Nossa equipe técnica entrará em contato para agendar o melhor horário para a visita."
      }
    ],
    os_vinculada: {
      id_os: "8942",
      protocolo: "OS-8942",
      status: "Agendado",
      data_agendamento: "2026-08-22 09:00",
      tecnico: "Equipe Técnica Zona Sul",
    }
  }
];

module.exports = {
  mockClientes,
  mockContratos,
  mockFaturas,
  mockRadUsuarios,
  mockRadAcctWeekly,
  mockTickets,
};
