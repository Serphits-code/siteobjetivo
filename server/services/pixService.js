/**
 * PIX EMV (BR Code / BACEN) Payload Generator
 * Conforms to Banco Central do Brasil Pix specifications.
 */

function formatTlv(id, value) {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * CRC-16/CCITT-FALSE calculation
 * Polynomial: 0x1021, Initial: 0xFFFF
 */
function calculateCrc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= (str.charCodeAt(i) << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Normalizes text to ASCII uppercase alphanumeric without accents
 */
function sanitizeText(text, maxLen) {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove accents
    .replace(/[^A-Za-z0-9 ]/g, '') // remove special characters
    .trim()
    .toUpperCase()
    .substring(0, maxLen);
}

/**
 * Generates a valid Pix Copia e Cola / QR Code payload
 */
function generatePixPayload({
  pixKey,
  merchantName = 'OBJETIVO INFORMATICA',
  merchantCity = 'CACHOEIRINHA',
  amount = 0,
  txid = '***',
  description = ''
}) {
  if (!pixKey) {
    throw new Error('Chave Pix não informada.');
  }

  // 00: Payload Format Indicator (Fixed '01')
  let payload = formatTlv('00', '01');

  // 01: Point of Initiation Method (12 = Single payment, 11 = Static)
  payload += formatTlv('01', '12');

  // 26: Merchant Account Information
  let mai = formatTlv('00', 'br.gov.bcb.pix');
  mai += formatTlv('01', pixKey.trim());
  if (description) {
    const cleanDesc = sanitizeText(description, 25);
    if (cleanDesc) {
      mai += formatTlv('02', cleanDesc);
    }
  }
  payload += formatTlv('26', mai);

  // 52: Merchant Category Code (0000)
  payload += formatTlv('52', '0000');

  // 53: Transaction Currency (986 = BRL)
  payload += formatTlv('53', '986');

  // 54: Transaction Amount
  const numAmount = Number(amount);
  if (numAmount > 0) {
    payload += formatTlv('54', numAmount.toFixed(2));
  }

  // 58: Country Code (BR)
  payload += formatTlv('58', 'BR');

  // 59: Merchant Name (Max 25 chars)
  const cleanName = sanitizeText(merchantName, 25) || 'OBJETIVO INFORMATICA';
  payload += formatTlv('59', cleanName);

  // 60: Merchant City (Max 15 chars)
  const cleanCity = sanitizeText(merchantCity, 15) || 'CACHOEIRINHA';
  payload += formatTlv('60', cleanCity);

  // 62: Additional Data Field (TXID - max 25 chars alphanumeric)
  let cleanTxid = (txid || '***').replace(/[^A-Za-z0-9]/g, '').substring(0, 25);
  if (!cleanTxid) cleanTxid = '***';
  const adf = formatTlv('05', cleanTxid);
  payload += formatTlv('62', adf);

  // 63: CRC16 (Payload + 6304 + Checksum)
  const payloadToCrc = payload + '6304';
  const checksum = calculateCrc16(payloadToCrc);

  return payloadToCrc + checksum;
}

module.exports = {
  generatePixPayload,
  calculateCrc16,
  sanitizeText,
};
