const jwt = require('jsonwebtoken');
const config = require('../config');

function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ error: 'Token de autenticação não fornecido.' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || !/^Bearer$/i.test(parts[0])) {
    return res.status(401).json({ error: 'Formato de token inválido. Use Bearer <token>.' });
  }

  const token = parts[1];

  jwt.verify(token, config.jwtSecret, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: 'Sessão expirada ou inválida. Por favor, faça login novamente.' });
    }

    req.user = decoded; // { id, idCliente, nome, cpfMasked }
    next();
  });
}

module.exports = authMiddleware;
