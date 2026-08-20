const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');

/**
 * GET /api/contracts
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const contratos = await IxcClient.getContratosByCliente(idCliente);
    return res.json({
      total: contratos.length,
      contratos,
    });
  } catch (error) {
    console.error('Erro ao buscar contratos:', error);
    return res.status(500).json({ error: 'Erro ao carregar contratos.' });
  }
});

/**
 * GET /api/contracts/:id
 */
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idContrato = req.params.id;

    const contratos = await IxcClient.getContratosByCliente(idCliente);
    const contrato = contratos.find(c => String(c.id) === String(idContrato));

    if (!contrato) {
      return res.status(404).json({ error: 'Contrato não encontrado.' });
    }

    return res.json(contrato);
  } catch (error) {
    console.error('Erro ao obter contrato:', error);
    return res.status(500).json({ error: 'Erro ao carregar dados do contrato.' });
  }
});

/**
 * GET /api/contracts/:id/document
 * Generates/returns HTML terms viewable or printable as PDF
 */
router.get('/:id/document', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idContrato = req.params.id;

    const contratos = await IxcClient.getContratosByCliente(idCliente);
    const contrato = contratos.find(c => String(c.id) === String(idContrato));

    if (!contrato) {
      return res.status(404).send('Contrato não encontrado.');
    }

    const html = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Termo de Adesão e Contrato - ${contrato.plano_nome}</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; padding: 40px; color: #333; max-width: 800px; margin: 0 auto; background: #fff; }
        .header { text-align: center; border-bottom: 2px solid #EA580C; padding-bottom: 20px; margin-bottom: 30px; }
        .logo-title { font-size: 24px; font-weight: 800; color: #EA580C; margin: 0; }
        .subtitle { font-size: 14px; color: #666; }
        .section { margin-bottom: 24px; }
        .section h3 { font-size: 16px; color: #111; border-bottom: 1px solid #ddd; padding-bottom: 6px; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 14px; }
        .label { font-weight: 600; color: #555; }
        .val { color: #111; }
        .terms-box { font-size: 12px; color: #555; background: #f9fafb; padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px; text-align: justify; }
        .print-btn { background: #EA580C; color: white; border: none; padding: 10px 20px; border-radius: 6px; font-weight: bold; cursor: pointer; margin-bottom: 20px; }
        @media print { .print-btn { display: none; } body { padding: 0; } }
      </style>
    </head>
    <body>
      <button class="print-btn" onclick="window.print()">🖨️ Imprimir / Salvar PDF</button>
      <div class="header">
        <h1 class="logo-title">OBJETIVO FIBRA</h1>
        <div class="subtitle">CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE TELECOMUNICAÇÕES - SCM</div>
        <div class="subtitle">Contrato nº: ${contrato.contrato} | Data de Ativação: ${contrato.data_ativacao || 'Em ativação'}</div>
      </div>

      <div class="section">
        <h3>1. DADOS DO ASSINANTE</h3>
        <div class="info-grid">
          <div><span class="label">Nome/Razão:</span> <span class="val">${req.user.nome}</span></div>
          <div><span class="label">CPF/CNPJ:</span> <span class="val">${req.user.cpfMasked}</span></div>
          <div style="grid-column: span 2;"><span class="label">Endereço de Instalação:</span> <span class="val">${contrato.endereco_instalacao}</span></div>
        </div>
      </div>

      <div class="section">
        <h3>2. PLANO E CONDIÇÕES COMERCIAIS</h3>
        <div class="info-grid">
          <div><span class="label">Plano Contratado:</span> <span class="val">${contrato.plano_nome}</span></div>
          <div><span class="label">Mensalidade:</span> <span class="val">R$ ${contrato.valor}</span></div>
          <div><span class="label">Velocidade Download:</span> <span class="val">${contrato.download_mbps} Mbps</span></div>
          <div><span class="label">Velocidade Upload:</span> <span class="val">${contrato.upload_mbps} Mbps</span></div>
          <div><span class="label">Dia de Vencimento:</span> <span class="val">Dia ${contrato.dia_vencimento}</span></div>
          <div><span class="label">Fidelidade:</span> <span class="val">${contrato.fidelidade}</span></div>
        </div>
      </div>

      <div class="section">
        <h3>3. TERMOS E CONDIÇÕES GERAIS</h3>
        <div class="terms-box">
          Pelo presente instrumento, a prestadora compromete-se a fornecer o serviço de comunicação multimídia (SCM) com tecnologia 100% fibra óptica com velocidade e disponibilidade conforme regulamentação da ANATEL. O assinante declara estar ciente de suas obrigações quanto ao uso correto dos equipamentos cedidos em regime de comodato.
        </div>
      </div>
    </body>
    </html>
    `;

    return res.send(html);
  } catch (error) {
    console.error('Erro ao gerar termo:', error);
    return res.status(500).send('Erro ao carregar documento.');
  }
});

module.exports = router;
