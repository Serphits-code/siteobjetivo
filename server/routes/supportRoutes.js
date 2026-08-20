const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');

/**
 * GET /api/support/tickets
 */
router.get('/tickets', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const tickets = await IxcClient.getTicketsByCliente(idCliente);
    return res.json({
      total: tickets.length,
      tickets,
    });
  } catch (error) {
    console.error('Erro ao listar tickets:', error);
    return res.status(500).json({ error: 'Erro ao buscar atendimentos.' });
  }
});

/**
 * POST /api/support/tickets
 * Body: { assunto, setor, descricao, idContrato }
 */
router.post('/tickets', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const { assunto, setor, descricao, idContrato } = req.body;

    if (!assunto || !descricao) {
      return res.status(400).json({ error: 'Assunto e descrição são obrigatórios.' });
    }

    const newTicket = await IxcClient.createTicket(idCliente, idContrato, {
      assunto,
      setor: setor || 'Suporte Técnico',
      descricao,
    });

    return res.status(201).json({
      message: 'Chamado aberto com sucesso!',
      ticket: newTicket,
    });
  } catch (error) {
    console.error('Erro ao criar ticket:', error);
    return res.status(500).json({ error: 'Erro ao abrir chamado de suporte.' });
  }
});

/**
 * GET /api/support/tickets/:id
 */
router.get('/tickets/:id', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idTicket = req.params.id;

    const tickets = await IxcClient.getTicketsByCliente(idCliente);
    const ticket = tickets.find(t => String(t.id) === String(idTicket));

    if (!ticket) {
      return res.status(404).json({ error: 'Chamado não encontrado.' });
    }

    return res.json(ticket);
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao carregar detalhes do atendimento.' });
  }
});

/**
 * POST /api/support/tickets/:id/messages
 * Body: { mensagem }
 */
router.post('/tickets/:id/messages', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const idTicket = req.params.id;
    const { mensagem } = req.body;

    if (!mensagem || !mensagem.trim()) {
      return res.status(400).json({ error: 'A mensagem não pode ser vazia.' });
    }

    const updated = await IxcClient.addTicketMessage(idTicket, idCliente, mensagem.trim());
    if (!updated) {
      return res.status(404).json({ error: 'Chamado não encontrado.' });
    }

    return res.json({
      message: 'Mensagem enviada com sucesso.',
      ticket: updated,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao enviar mensagem.' });
  }
});

module.exports = router;
