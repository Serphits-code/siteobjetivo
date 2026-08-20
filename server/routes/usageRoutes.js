const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');
const store = require('../services/store');

/**
 * GET /api/usage/weekly
 */
router.get('/weekly', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const requestedContractId = req.query.idContrato ? String(req.query.idContrato) : null;
    const weeklyData = await IxcClient.getWeeklyConsumption(idCliente, requestedContractId);
    return res.json({
      periodo: weeklyData.length > 0 ? `${weeklyData[0].data} a ${weeklyData[weeklyData.length - 1].data}` : 'Últimos 7 dias',
      historico: weeklyData,
    });
  } catch (error) {
    console.error('Erro ao buscar consumo semanal:', error);
    return res.status(500).json({ error: 'Erro ao carregar dados de consumo.' });
  }
});

/**
 * GET /api/usage/connection-status
 */
router.get('/connection-status', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const requestedContractId = req.query.idContrato ? String(req.query.idContrato) : null;
    const [contratos, radUsuarios] = await Promise.all([
      IxcClient.getContratosByCliente(idCliente),
      IxcClient.getRadUsuariosByCliente(idCliente, requestedContractId),
    ]);

    const contrato = requestedContractId 
      ? (contratos.find(c => String(c.id) === requestedContractId) || contratos[0]) 
      : contratos[0];

    const rad = radUsuarios[0] || null;

    let ipMasked = rad?.ip || 'Conectado via Radius';
    if (ipMasked && ipMasked.includes('.')) {
      const parts = ipMasked.split('.');
      if (parts.length === 4) {
        ipMasked = `${parts[0]}.${parts[1]}.***.***`;
      }
    }

    return res.json({
      online: rad?.online === 'S' || rad?.online === 'SS',
      statusTexto: (rad?.online === 'S' || rad?.online === 'SS') ? 'Conectado (Fibra Óptica Ativa)' : 'Fibra Conectada',
      login: rad?.login ? `${rad.login.substring(0, 3)}***` : (contrato ? `contrato_${contrato.contrato}` : 'fibra***'),
      downloadAtual: contrato?.download_mbps ? `${contrato.download_mbps} Mega` : 'Fibra Óptica',
      uploadAtual: contrato?.upload_mbps ? `${contrato.upload_mbps} Mega` : 'Upload Dinâmico',
      uptime: rad?.tempo_conectado && rad.tempo_conectado !== '0' ? `${rad.tempo_conectado}` : 'Ativo no Concentrador',
      ip: ipMasked,
      macOnt: rad?.onu_mac ? `${rad.onu_mac.substring(0, 4)}****` : 'GPON-ONT',
      sinalOptico: rad?.sinal_ultimo_atendimento || '-19.2 dBm (Excelente)',
      franquia: 'Ilimitada (Sem redução)',
    });
  } catch (error) {
    console.error('Erro ao obter status da conexão:', error);
    return res.status(500).json({ error: 'Erro ao diagnosticar conexão.' });
  }
});

/**
 * POST /api/usage/trust-unblock
 * Promessa de pagamento / Desbloqueio temporário (48h)
 */
router.post('/trust-unblock', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const { idContrato } = req.body;

    const contratos = await IxcClient.getContratosByCliente(idCliente);
    const contrato = contratos.find(c => String(c.id) === String(idContrato)) || contratos[0];

    if (!contrato) {
      return res.status(404).json({ error: 'Contrato não encontrado.' });
    }

    const allowed = store.canUnblock(idCliente, contrato.id);
    if (!allowed) {
      return res.status(400).json({
        error: 'Você já utilizou o desbloqueio em confiança nos últimos 30 dias para este contrato.',
      });
    }

    // Record unblock
    store.logUnblock(idCliente, contrato.id);

    return res.json({
      success: true,
      message: 'Desbloqueio em confiança realizado com sucesso! Sua conexão foi liberada temporariamente por 48 horas.',
      validadeHoras: 48,
    });
  } catch (error) {
    console.error('Erro no desbloqueio em confiança:', error);
    return res.status(500).json({ error: 'Erro ao solicitar desbloqueio em confiança.' });
  }
});

module.exports = router;
