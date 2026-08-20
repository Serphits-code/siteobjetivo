const express = require('express');
const router = express.Router();
const AuthService = require('../services/authService');
const authMiddleware = require('../middleware/authMiddleware');

/**
 * POST /api/auth/login
 * Body: { cpf }
 */
router.post('/login', async (req, res) => {
  try {
    const { cpf } = req.body;
    const result = await AuthService.login(cpf);
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/auth/me
 * Protected
 */
router.get('/me', authMiddleware, (req, res) => {
  return res.json({
    user: req.user,
  });
});

module.exports = router;
