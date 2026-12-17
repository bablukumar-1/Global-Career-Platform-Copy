import {
  changePassword,
  loginUser,
  logoutSession,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  rotateRefreshToken
} from './auth.service.js';
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookie,
  setRefreshCookie
} from './token.service.js';

/**
 * Extracts client IP and User-Agent metadata safely.
 *
 * @param {import('express').Request} req
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * POST /api/v1/auth/register
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function registerHandler(req, res, next) {
  try {
    const result = await registerUser(req.body, getRequestContext(req));

    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        message: result.message
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/auth/login
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function loginHandler(req, res, next) {
  try {
    const result = await loginUser(req.body, getRequestContext(req));
    setRefreshCookie(req, res, result.rawRefreshToken);

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/auth/refresh
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function refreshHandler(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await rotateRefreshToken(rawRefreshToken, getRequestContext(req));
    setRefreshCookie(req, res, result.rawRefreshToken);

    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken
      }
    });
  } catch (err) {
    clearRefreshCookie(req, res);
    next(err);
  }
}

/**
 * POST /api/v1/auth/logout
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function logoutHandler(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await logoutSession(rawRefreshToken, getRequestContext(req));
    clearRefreshCookie(req, res);

    res.status(200).json({
      success: true,
      data: {
        message: 'Logged out successfully'
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/auth/forgot-password
 * Always returns a generic privacy-preserving 200 response.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function forgotPasswordHandler(req, res, next) {
  try {
    await requestPasswordReset(req.body.email, getRequestContext(req));

    res.status(200).json({
      success: true,
      data: {
        message: 'If an active account matches that email, a password reset instruction has been issued.'
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/auth/reset-password
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function resetPasswordHandler(req, res, next) {
  try {
    await resetPasswordWithToken(req.body, getRequestContext(req));
    clearRefreshCookie(req, res);

    res.status(200).json({
      success: true,
      data: {
        message: 'Password has been reset successfully. Please sign in with your new password.'
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/auth/change-password
 * Keeps the authenticated user logged in after updating their password.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function changePasswordHandler(req, res, next) {
  try {
    const result = await changePassword(req.user.id, req.body, getRequestContext(req));

    res.status(200).json({
      success: true,
      data: {
        message: result.message
      }
    });
  } catch (err) {
    next(err);
  }
}
