import { User } from '../models/user.model.js';
import { verifyAccessToken } from '../modules/auth/token.service.js';
import { AppError } from '../utils/appError.js';

/**
 * Authenticates incoming requests using `Authorization: Bearer <accessToken>`.
 * Verifies JWT signature, expiry, issuer, and audience, then loads the user from MongoDB
 * to ensure the account is still ACTIVE and not soft-deleted.
 *
 * @param {import('express').Request & { user?: Record<string, unknown> }} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN');
    }

    const user = await User.findById(payload.sub).lean();
    if (!user || user.isDeleted || user.status !== 'ACTIVE') {
      throw new AppError('Account is inactive or unauthorized', 401, 'ACCOUNT_INACTIVE');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      roleCode: user.roleCode,
      delegatedPermissions: user.delegatedPermissions || [],
      delegatedScope: {
        portals: user.delegatedScope?.portals || [],
        countries: user.delegatedScope?.countries || []
      }
    };

    next();
  } catch (err) {
    next(err);
  }
}
