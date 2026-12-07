
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'restaurant-pos-secret-2026';

const auth = (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization) {
      return res.status(401).json({
        error: 'Access denied. No authorization token provided.'
      });
    }

    const parts = authorization.trim().split(/\s+/);

    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
      return res.status(401).json({
        error: 'Invalid authorization format. Use Bearer token.'
      });
    }

    const token = parts[1];

    if (!token) {
      return res.status(401).json({
        error: 'Access denied. Token is empty.'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    if (!decoded || !decoded.id || !decoded.role) {
      return res.status(401).json({
        error: 'Invalid token payload. Please log in again.'
      });
    }

    req.user = decoded;

    next();

  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Your session has expired. Please log in again.'
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Invalid token signature or token format. Please log in again.'
      });
    }

    console.error('[AUTH ERROR]:', error.message);

    return res.status(401).json({
      error: 'Authentication failed.'
    });
  }
};

const adminOnly = (req, res, next) => {
  if (!req.user || req.user.role !== 'Administrator') {
    return res.status(403).json({
      error: 'Admin access required.'
    });
  }

  next();
};

const managerOnly = (req, res, next) => {
  if (!req.user || !['Administrator', 'Manager'].includes(req.user.role)) {
    return res.status(403).json({
      error: 'Manager access required.'
    });
  }

  next();
};

module.exports = {
  auth,
  adminOnly,
  managerOnly
};
