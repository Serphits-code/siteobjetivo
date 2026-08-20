const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const authMiddleware = require('../middleware/authMiddleware');
const IxcClient = require('../services/ixcClient');
const store = require('../services/store');

/**
 * GET /api/profile
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const cliente = await IxcClient.getClienteById(idCliente);
    const user = store.findUserByIdCliente(idCliente);

    return res.json({
      nome: req.user.nome,
      cpf: req.user.cpfMasked,
      email: user && user.email ? user.email.replace(/^(.)(.*)(@.*)$/, '$1***$3') : (cliente && cliente.email ? cliente.email.replace(/^(.)(.*)(@.*)$/, '$1***$3') : 'Não informado'),
      telefone: user && user.telefone ? user.telefone : (cliente && cliente.telefone_celular ? cliente.telefone_celular : 'Não informado'),
      endereco: cliente ? `${cliente.endereco || ''}, ${cliente.bairro || ''} - ${cliente.cidade || ''}/${cliente.uf || ''}` : 'Endereço principal cadastrado',
      ultimoLogin: user ? user.ultimoLoginEm : new Date().toISOString(),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao carregar dados de perfil.' });
  }
});

/**
 * POST /api/profile/change-password
 * Body: { currentPassword, newPassword }
 */
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const idCliente = req.user.idCliente;
    const { currentPassword, newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'A nova senha deve ter no mínimo 6 caracteres.' });
    }

    const user = store.findUserByIdCliente(idCliente);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const isMatch = bcrypt.compareSync(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Senha atual incorreta.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(newPassword, salt);

    store.updateUser(user.id, { passwordHash: newHash });

    return res.json({
      success: true,
      message: 'Senha alterada com sucesso!',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao alterar senha.' });
  }
});

module.exports = router;
