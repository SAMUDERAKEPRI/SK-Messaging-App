import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user) {
  const payload = {
    sub: user.id,
    identityMethod: user.phone_number ? 'phone' : 'email',
    identityValue: user.phone_number || user.email,
  };
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    issuer: 'sk-server',
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret, { issuer: 'sk-server' });
}

export function extractBearerToken(headerValue) {
  if (typeof headerValue !== 'string') return null;
  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractWsToken(req) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    if (queryToken && queryToken.trim()) {
      return queryToken.trim();
    }
  } catch {
    // Abaikan jika URL tidak dapat diparsing.
  }

  const bearer = extractBearerToken(req.headers?.authorization);
  if (bearer) return bearer;

  const subprotocol = req.headers?.['sec-websocket-protocol'];
  if (typeof subprotocol === 'string' && subprotocol.trim()) {
    const parts = subprotocol.split(',').map((item) => item.trim());
    if (parts[0] === 'sk-bearer' && parts[1]) {
      return parts[1];
    }
  }
  return null;
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return res.status(401).json({
      error: 'Sesi tidak ditemukan. Sertakan header Authorization: Bearer <token>.',
    });
  }

  try {
    const decoded = verifyAccessToken(token);
    if (!decoded || typeof decoded.sub !== 'string') {
      return res.status(401).json({ error: 'Token sesi tidak valid.' });
    }
    req.auth = {
      userId: decoded.sub,
      identityMethod: decoded.identityMethod,
      identityValue: decoded.identityValue,
    };
    return next();
  } catch {
    return res.status(401).json({
      error: 'Sesi telah kedaluwarsa atau token tidak sah.',
    });
  }
}
