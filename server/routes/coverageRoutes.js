const express = require('express');
const router = express.Router();

const REMOTE_BASE_URL = (process.env.COVERAGE_API_URL || 'http://212.85.1.187:3006').replace(/\/+$/, '');

// Cache in memory
let cachedCoverageData = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Point in polygon algorithm (Ray-casting)
 * point: [lat, lng]
 * vs: [[lat, lng], ...] or [{lat, lng}, ...]
 */
function isPointInPolygon(point, vs) {
  if (!Array.isArray(vs) || vs.length < 3) return false;
  const x = point[0], y = point[1];
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = Array.isArray(vs[i]) ? vs[i][0] : vs[i].lat;
    const yi = Array.isArray(vs[i]) ? vs[i][1] : vs[i].lng;
    const xj = Array.isArray(vs[j]) ? vs[j][0] : vs[j].lat;
    const yj = Array.isArray(vs[j]) ? vs[j][1] : vs[j].lng;

    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Haversine formula to compute distance in meters between two lat/lng points
 */
function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Fetches and aggregates all coverage data from 212.85.1.187:3006
 */
async function fetchAllCoverageData() {
  const now = Date.now();
  if (cachedCoverageData && (now - lastCacheTime < CACHE_TTL_MS)) {
    return cachedCoverageData;
  }

  try {
    const [fibraRes, torresRes, coberturaRes] = await Promise.all([
      fetch(`${REMOTE_BASE_URL}/api/public/cobertura/fibra`, { signal: AbortSignal.timeout(8000) }),
      fetch(`${REMOTE_BASE_URL}/api/public/cobertura/torres`, { signal: AbortSignal.timeout(8000) }),
      fetch(`${REMOTE_BASE_URL}/api/public/cobertura`, { signal: AbortSignal.timeout(8000) }),
    ]);

    const fibraData = fibraRes.ok ? await fibraRes.json() : { areas: [] };
    const torresData = torresRes.ok ? await torresRes.json() : { torres: [] };
    const coberturaData = coberturaRes.ok ? await coberturaRes.json() : { towers: [] };

    cachedCoverageData = {
      success: true,
      fibra: fibraData.areas || [],
      torres: torresData.torres || [],
      radioTowersCoverage: coberturaData.towers || [],
      updatedAt: new Date().toISOString(),
    };
    lastCacheTime = now;
    return cachedCoverageData;
  } catch (error) {
    console.error('Erro ao buscar dados do servidor de cobertura:', error.message);
    if (cachedCoverageData) {
      return cachedCoverageData;
    }
    throw error;
  }
}

/**
 * GET /api/coverage/data
 * Returns complete aggregated coverage data (Fibra areas, Radio towers & polygons)
 */
router.get('/data', async (req, res) => {
  try {
    const data = await fetchAllCoverageData();
    res.json(data);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Não foi possível carregar dados de cobertura no momento.',
      message: error.message,
    });
  }
});

/**
 * GET /api/coverage/check
 * Query params: lat, lng, query
 * Checks if a given coordinate or query text has Fiber or Radio coverage
 */
router.get('/check', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const query = (req.query.query || '').trim();

    const data = await fetchAllCoverageData();
    const { fibra, torres, radioTowersCoverage } = data;

    // 1. Text-based query matching fallback if no valid coordinates
    if (isNaN(lat) || isNaN(lng)) {
      if (!query) {
        return res.status(400).json({ success: false, message: 'Informe as coordenadas (lat, lng) ou uma busca textual.' });
      }

      const normalizedQuery = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      // Check Fibra name match
      const matchedFibra = fibra.find((area) => {
        const n = (area.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return normalizedQuery.includes(n) || n.includes(normalizedQuery);
      });

      if (matchedFibra) {
        return res.json({
          success: true,
          covered: true,
          type: 'fibra',
          area: matchedFibra.nome,
          planos: matchedFibra.planos,
          infoAdicional: matchedFibra.infoAdicional,
          message: `Ótima notícia! Temos cobertura de Fibra Óptica em ${matchedFibra.nome}.`,
        });
      }

      // Check Radio tower match
      const matchedTorre = torres.find((t) => {
        const n = (t.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return normalizedQuery.includes(n) || n.includes(normalizedQuery);
      });

      if (matchedTorre) {
        return res.json({
          success: true,
          covered: true,
          type: 'radio',
          tower: matchedTorre.nome,
          message: `Temos cobertura via Rádio na região atendida por ${matchedTorre.nome}.`,
        });
      }

      return res.json({
        success: true,
        covered: false,
        message: 'Ainda não identificamos cobertura direta para esse endereço, mas estamos expandindo!',
      });
    }

    const point = [lat, lng];

    // 2. Exact polygon check for Fibra Óptica
    for (const area of fibra) {
      if (Array.isArray(area.coordenadas) && area.coordenadas.length >= 3) {
        if (isPointInPolygon(point, area.coordenadas)) {
          return res.json({
            success: true,
            covered: true,
            type: 'fibra',
            area: area.nome,
            planos: area.planos,
            infoAdicional: area.infoAdicional,
            message: `Ótima notícia! Seu endereço tem cobertura 100% Fibra Óptica (${area.nome})!`,
          });
        }
      }
    }

    // 3. Exact polygon check for Radio Coverage (Sinal Aceitável ou Melhor)
    for (const tower of radioTowersCoverage) {
      const ring = tower.rings && tower.rings.cobertura;
      if (ring && Array.isArray(ring.outer) && ring.outer.length >= 3) {
        if (isPointInPolygon(point, ring.outer)) {
          const distMeters = getDistanceMeters(lat, lng, tower.latitude, tower.longitude);
          const distKm = (distMeters / 1000).toFixed(1);
          return res.json({
            success: true,
            covered: true,
            type: 'radio',
            tower: tower.nome,
            distanceKm: distKm,
            message: `Excelente! Seu endereço tem cobertura via Rádio de Alta Performance pela torre ${tower.nome} (distância de ${distKm} km).`,
          });
        }
      }
    }

    // 4. Proximity fallback to radio towers within raio_maximo
    let nearestTower = null;
    let minDistance = Infinity;

    for (const t of torres) {
      const dist = getDistanceMeters(lat, lng, t.latitude, t.longitude);
      if (dist < minDistance) {
        minDistance = dist;
        nearestTower = t;
      }
    }

    if (nearestTower && minDistance <= (nearestTower.raio_maximo || 5000)) {
      const distKm = (minDistance / 1000).toFixed(1);
      return res.json({
        success: true,
        covered: true,
        type: 'radio',
        tower: nearestTower.nome,
        distanceKm: distKm,
        message: `Seu endereço está na zona de alcance da torre ${nearestTower.nome} (${distKm} km de distância).`,
      });
    }

    // 5. No direct coverage detected
    const nearestKm = (minDistance / 1000).toFixed(1);
    res.json({
      success: true,
      covered: false,
      nearestTower: nearestTower ? nearestTower.nome : null,
      nearestDistanceKm: nearestKm,
      message: `Ainda não chegamos com sinal direto nessa localização exata (torre mais próxima: ${nearestTower ? nearestTower.nome : 'N/A'} a ${nearestKm} km). Entre em contato para estudo de viabilidade!`,
    });
  } catch (error) {
    console.error('Erro na verificação de cobertura:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao processar verificação de disponibilidade.',
      message: error.message,
    });
  }
});

module.exports = router;
