const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');
const pixService = require('../services/pixService');

/**
 * GET /api/billing/invoices
 * Query: ?idContrato=...&status=...
 */
router.get('/invoices', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const { idContrato, status } = req.query;

    let faturas = await IxcClient.getFaturasByCliente(idCliente, idContrato);

    if (status) {
      const statusUpper = status.toUpperCase();
      if (statusUpper === 'PENDING') {
        faturas = faturas.filter(f => f.status === 'OPEN' || f.status === 'OVERDUE');
      } else {
        faturas = faturas.filter(f => f.status === statusUpper);
      }
    }

    return res.json({
      total: faturas.length,
      faturas,
    });
  } catch (error) {
    console.error('Erro ao buscar faturas:', error);
    return res.status(500).json({ error: 'Erro ao carregar faturas.' });
  }
});

/**
 * GET /api/billing/invoices/:id
 */
router.get('/invoices/:id', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idFatura = req.params.id;

    const fatura = await IxcClient.getFaturaById(idFatura, idCliente);
    if (!fatura) {
      return res.status(404).json({ error: 'Fatura não encontrada ou não pertence a este usuário.' });
    }

    return res.json(fatura);
  } catch (error) {
    console.error('Erro ao buscar fatura:', error);
    return res.status(500).json({ error: 'Erro ao obter detalhes da fatura.' });
  }
});

/**
 * GET /api/billing/invoices/:id/pix
 * Returns Pix details (Copia e Cola, QR Code payload, TXID, valor)
 */
router.get('/invoices/:id/pix', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idFatura = req.params.id;

    const fatura = await IxcClient.getFaturaById(idFatura, idCliente);
    if (!fatura) {
      return res.status(404).json({ error: 'Fatura não encontrada.' });
    }

    if (fatura.status === 'PAID') {
      return res.status(400).json({ error: 'Esta fatura já foi quitada via Pix.' });
    }

    // 1. Obter o Pix Dinâmico Oficial (CobV) gerado diretamente pelo IXC
    const ixcPix = await IxcClient.getPixFromIxc(fatura.id);

    if (ixcPix && ixcPix.success && ixcPix.qrCodePayload) {
      return res.json({
        idFatura: fatura.id,
        documento: fatura.documento,
        valor: Number(ixcPix.valor || fatura.valorAberto || fatura.valor),
        vencimento: ixcPix.vencimento || fatura.dataVencimento,
        pixTxid: ixcPix.txid || fatura.pixTxid,
        pixQrCodePayload: ixcPix.qrCodePayload,
        pixCopiaECola: ixcPix.pixCopiaECola,
        imagemBase64: ixcPix.imagemBase64,
        beneficiario: 'Objetivo Informatica Cachoeirinha LTDA',
        cidade: 'Cachoeirinha/PE',
        juros: ixcPix.juros,
        multa: ixcPix.multa,
        devedor: ixcPix.devedor,
        expiraEmMinutos: 60,
      });
    }

    // Fallback: se o IXC não tiver retornado o get_pix, gera com as chaves oficiais da carteira
    const pixConfig = await IxcClient.getPixConfig();
    const amount = Number(fatura.valorAberto || fatura.valor || 0);
    const txid = fatura.pixTxid || `FAT${fatura.id}`;

    const pixPayload = pixService.generatePixPayload({
      pixKey: pixConfig.key,
      merchantName: pixConfig.merchantName,
      merchantCity: pixConfig.merchantCity,
      amount: amount,
      txid: txid,
      description: `FATURA ${fatura.documento || fatura.id}`,
    });

    return res.json({
      idFatura: fatura.id,
      documento: fatura.documento,
      valor: amount,
      vencimento: fatura.dataVencimento,
      pixTxid: txid,
      pixKey: pixConfig.key,
      pixQrCodePayload: pixPayload,
      pixCopiaECola: pixPayload,
      beneficiario: pixConfig.merchantName,
      cidade: pixConfig.merchantCity,
      expiraEmMinutos: 60,
    });
  } catch (error) {
    console.error('Erro ao gerar Pix:', error);
    return res.status(500).json({ error: 'Erro ao gerar dados do Pix.' });
  }
});


/**
 * POST /api/billing/invoices/:id/check-payment
 * Checks real-time payment reconciliation status
 */
router.post('/invoices/:id/check-payment', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idFatura = req.params.id;

    const fatura = await IxcClient.getFaturaById(idFatura, idCliente);
    if (!fatura) {
      return res.status(404).json({ error: 'Fatura não encontrada.' });
    }

    return res.json({
      idFatura: fatura.id,
      status: fatura.status,
      pago: fatura.status === 'PAID',
      aguardandoConfirmacao: fatura.status === 'PENDING_CONFIRMATION',
      mensagem: fatura.status === 'PAID' ? 'Pagamento Pix confirmado com sucesso!' : 'Aguardando processamento bancário do Pix.',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao verificar pagamento Pix.' });
  }
});

module.exports = router;
