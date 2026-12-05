import { User, toSafeUser } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';

/**
 * GET /api/v1/me
 * Returns the authenticated user's profile without sensitive fields.
 *
 * @param {import('express').Request & { user?: { id: string } }} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getMeHandler(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user || user.isDeleted) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: {
        user: toSafeUser(user)
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/me
 * Updates allowed self-profile fields (`fullName`, `phone`) with optional OCC `version` check.
 * Mass-assignment safe: roleCode, status, and permissions cannot be modified here.
 *
 * @param {import('express').Request & { user?: { id: string } }} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function updateMeHandler(req, res, next) {
  try {
    const { fullName, phone, version } = req.body;
    const filter = { _id: req.user.id, isDeleted: false };
    if (typeof version === 'number') {
      filter.__v = version;
    }

    const updates = {};
    if (fullName !== undefined) {
      updates.fullName = fullName;
    }
    if (phone !== undefined) {
      updates.phone = phone;
    }

    const updated = await User.findOneAndUpdate(
      filter,
      { $set: updates, $inc: { __v: 1 } },
      { new: true, runValidators: true }
    );

    if (!updated) {
      if (typeof version === 'number') {
        throw new AppError('Profile was modified concurrently. Please refresh and try again.', 409, 'CONFLICT');
      }
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: {
        user: toSafeUser(updated)
      }
    });
  } catch (err) {
    next(err);
  }
}
