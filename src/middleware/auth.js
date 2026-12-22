
import jwt from 'jsonwebtoken';

export function requireAuth(req, res, next) {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    return res.status(500).json({
      success: false,
      message: 'Authentication configuration error'
    });
  }

  const header = req.headers.authorization;

  const token = header?.startsWith('Bearer ')
    ? header.slice(7).trim()
    : req.cookies?.token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Please login first'
    });
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256']
    });

    if (
      !decoded ||
      typeof decoded !== 'object' ||
      !decoded.id ||
      !decoded.email ||
      !['customer', 'admin'].includes(decoded.role)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid login token'
      });
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role
    };

    next();

  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired login session'
    });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access denied'
    });
  }

  next();
}
