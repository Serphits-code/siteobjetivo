require('dotenv').config();

// Ensure TLS connection to IXC Webservice does not fail on intermediate certs
if (process.env.IXC_SELF_SIGNED === 'true' || !process.env.IXC_SELF_SIGNED) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

const host = (process.env.IXC_HOST || process.env.IXC_BASE_URL || 'https://www.objetivoinformatica.com.br').replace(/\/+$/, '');
const baseUrl = host.includes('/webservice/v1') ? host : `${host}/webservice/v1`;

const config = {
  port: process.env.PORT || 3000,
  jwtSecret: process.env.JWT_SECRET || 'objetivo_fibra_secret_portal_key_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  
  // Configurações do Webservice IXC Soft
  ixc: {
    host: host,
    baseUrl: baseUrl,
    authorization: process.env.IXC_AUTHORIZATION || '43:9e6a1b43e508c6d4012f19e5167df007796835457b83c2904925a7f53be7d1e0',
    selfSigned: true,
    timeout: parseInt(process.env.IXC_TIMEOUT || '15000', 10),
  },

  // Configurações do Pix (Banco Central / ModoBank IXC)
  pix: {
    key: process.env.PIX_KEY || 'ca4fa099-695a-4d0d-aeb1-b5442f3e341f',
    merchantName: process.env.PIX_MERCHANT_NAME || 'OBJETIVO INFORMATICA',
    merchantCity: process.env.PIX_MERCHANT_CITY || 'CACHOEIRINHA',
  },

  // Modo de demonstração (false = conecta direto na API do IXC)
  demoMode: process.env.DEMO_MODE === 'true',
};

module.exports = config;

