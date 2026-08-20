const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('./store');
const IxcClient = require('./ixcClient');

function maskCpf(cpfDigits) {
  if (!cpfDigits) return '***.***.***-**';
  const clean = cpfDigits.replace(/\D/g, '');
  if (clean.length === 11) {
    return `***.***.${clean.substring(6, 9)}-${clean.substring(9, 11)}`;
  }
  return '***.***.***-**';
}

function maskPhone(phone) {
  if (!phone) return 'Não informado';
  const clean = phone.replace(/\D/g, '');
  if (clean.length >= 10) {
    return `(${clean.substring(0, 2)}) 9****-${clean.substring(clean.length - 4)}`;
  }
  return phone;
}

class AuthService {
  /**
   * Subscriber Login via CPF only (no password required)
   */
  static async login(rawCpf) {
    const cleanCpf = (rawCpf || '').replace(/\D/g, '');
    if (!cleanCpf || cleanCpf.length < 8) {
      throw new Error('Por favor, informe um CPF válido.');
    }

    // 1. Search subscriber in IXC Soft ERP
    const ixcCliente = await IxcClient.findClienteByCpf(cleanCpf);
    if (!ixcCliente) {
      throw new Error('CPF não encontrado na base de assinantes do provedor.');
    }

    const idCliente = String(ixcCliente.id);
    const subscriberName = (ixcCliente.razao || ixcCliente.fantasia || 'Assinante').trim();
    const formattedCpfMasked = maskCpf(ixcCliente.cnpj_cpf || cleanCpf);

    // 2. Generate JWT session token
    const token = jwt.sign(
      {
        id: `user_${idCliente}_${Date.now()}`,
        idCliente: idCliente,
        nome: subscriberName,
        cpfMasked: formattedCpfMasked,
      },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    return {
      token,
      user: {
        id: `user_${idCliente}`,
        idCliente: idCliente,
        nome: subscriberName,
        cpf: formattedCpfMasked,
        email: ixcCliente.email || null,
        telefone: maskPhone(ixcCliente.telefone_celular || ixcCliente.telefone_comercial || ''),
      },
      expiresIn: config.jwtExpiresIn,
    };
  }

  /**
   * Validate token
   */
  static async verifySession(token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      return decoded;
    } catch (err) {
      throw new Error('Sessão inválida ou expirada');
    }
  }
}

module.exports = AuthService;
