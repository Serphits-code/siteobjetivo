const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');

/**
 * GET /api/dashboard
 * Aggregates all essential stats for the subscriber (supports ?idContrato=...)
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const requestedContractId = req.query.idContrato ? String(req.query.idContrato) : null;

    // Fetch all related entities in parallel
    const [contratos, faturas, radUsuarios, consumoSemanal, tickets] = await Promise.all([
      IxcClient.getContratosByCliente(idCliente),
      IxcClient.getFaturasByCliente(idCliente, requestedContractId),
      IxcClient.getRadUsuariosByCliente(idCliente, requestedContractId),
      IxcClient.getWeeklyConsumption(idCliente, requestedContractId),
      IxcClient.getTicketsByCliente(idCliente),
    ]);

    // Calculate invoice stats
    const abertas = faturas.filter(f => f.status === 'OPEN');
    const vencidas = faturas.filter(f => f.status === 'OVERDUE');
    const totalAberto = faturas
      .filter(f => f.status === 'OPEN' || f.status === 'OVERDUE')
      .reduce((sum, f) => sum + (f.valorAberto || f.valor), 0);

    let proximoVencimento = null;
    if (abertas.length > 0) {
      const sortedAbertas = [...abertas].sort((a, b) => new Date(a.dataVencimento) - new Date(b.dataVencimento));
      proximoVencimento = sortedAbertas[0].dataVencimento;
    } else if (vencidas.length > 0) {
      proximoVencimento = vencidas[0].dataVencimento;
    }

    // Determine target principal contract
    const contratosAtivos = contratos.filter(c => c.status === 'A');
    let contratoPrincipal = null;
    if (requestedContractId) {
      contratoPrincipal = contratos.find(c => String(c.id) === requestedContractId) || null;
    }
    if (!contratoPrincipal) {
      contratoPrincipal = contratosAtivos[0] || contratos[0] || null;
    }

    // Connection online status for this contract
    const isOnline = radUsuarios.some(r => r.online === 'S');
    const radPrincipal = radUsuarios[0] || null;

    // Tickets stats
    const ticketsAbertos = tickets.filter(t => t.status !== 'F');

    // Aggregate weekly consumption
    const totalDownloadGb = consumoSemanal.reduce((sum, item) => sum + Number(item.downloadGb || 0), 0);
    const totalUploadGb = consumoSemanal.reduce((sum, item) => sum + Number(item.uploadGb || 0), 0);

    const dashboardDTO = {
      usuario: {
        nome: req.user.nome,
        cpf: req.user.cpfMasked,
      },
      conexao: {
        online: isOnline,
        statusTexto: isOnline ? 'Conectado' : 'Fibra Ativa',
        login: radPrincipal ? radPrincipal.login : null,
        downloadAtual: contratoPrincipal?.download_mbps ? `${contratoPrincipal.download_mbps} Mega` : 'Fibra Ativa',
        uptime: radPrincipal ? radPrincipal.uptime : null,
        potenciaSinal: radPrincipal ? radPrincipal.potencia_optica_rx : null,
      },
      faturas: {
        abertasCount: abertas.length,
        vencidasCount: vencidas.length,
        totalAberto: Number(totalAberto.toFixed(2)),
        proximoVencimento,
        faturaDestaque: vencidas[0] || abertas[0] || null,
      },
      contratos: {
        total: contratos.length,
        ativos: contratosAtivos.length,
        pendencias: vencidas.length > 0 ? 1 : 0,
        principal: contratoPrincipal,
        lista: contratos,
      },
      atendimentos: {
        abertos: ticketsAbertos.length,
        total: tickets.length,
        ultimo: tickets[0] || null,
      },
      consumo: {
        periodo: consumoSemanal.length > 0 ? `${consumoSemanal[0].data} a ${consumoSemanal[consumoSemanal.length - 1].data}` : 'Últimos 7 dias',
        downloadGb: Number(totalDownloadGb.toFixed(1)),
        uploadGb: Number(totalUploadGb.toFixed(1)),
        historicoDiario: consumoSemanal,
      }
    };

    return res.json(dashboardDTO);
  } catch (error) {
    console.error('Erro no dashboard:', error);
    return res.status(500).json({ error: 'Erro ao carregar dados do dashboard.' });
  }
});

module.exports = router;
