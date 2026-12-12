/**
 * @fileoverview Express HTTP handlers for Phase 4.1 Freelancer Profiles & Public Directory.
 */

import {
  checkFreelancerUsernameAvailability,
  getOwnFreelancerProfile,
  getPublicFreelancerByUsername,
  listAdminFreelancerProfiles,
  listPublicFreelancers,
  moderateFreelancerProfile,
  softDeleteFreelancerProfile,
  submitOwnFreelancerProfile,
  updateOwnFreelancerVisibility,
  upsertOwnFreelancerProfile
} from './freelance.service.js';

/**
 * Checks username availability for authenticated FREELANCER users.
 */
export async function checkUsernameHandler(req, res, next) {
  try {
    const result = await checkFreelancerUsernameAvailability(req.params.username, req.user.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

/**
 * Returns the authenticated FREELANCER's own profile.
 */
export async function getOwnFreelancerProfileHandler(req, res, next) {
  try {
    const result = await getOwnFreelancerProfile(req.user.id);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

/**
 * Creates or updates the authenticated FREELANCER's profile.
 */
export async function upsertOwnFreelancerProfileHandler(req, res, next) {
  try {
    const result = await upsertOwnFreelancerProfile(req.user.id, req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

/**
 * Updates visibility (`isPublic`) or `availabilityStatus` on own profile.
 */
export async function updateOwnVisibilityHandler(req, res, next) {
  try {
    const result = await updateOwnFreelancerVisibility(req.user.id, req.body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

/**
 * Submits complete/rejected freelancer profile for Admin/Owner pre-moderation.
 */
export async function submitOwnProfileHandler(req, res, next) {
  try {
    const result = await submitOwnFreelancerProfile(req.user.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}

/**
 * Public Freelancer Directory search, filter, sort, and pagination endpoint.
 */
export async function listPublicFreelancersHandler(req, res, next) {
  try {
    const result = await listPublicFreelancers(req.query);
    return res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Public Freelancer profile detail endpoint by username.
 */
export async function getPublicFreelancerDetailHandler(req, res, next) {
  try {
    const profile = await getPublicFreelancerByUsername(req.params.username);
    return res.status(200).json({ success: true, data: { profile } });
  } catch (error) {
    return next(error);
  }
}

/**
 * Admin/Owner Freelancer profile listing for moderation.
 */
export async function listAdminFreelancerProfilesHandler(req, res, next) {
  try {
    const result = await listAdminFreelancerProfiles(req.query, req.user);
    return res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Admin/Owner moderation endpoint (APPROVE, REJECT, HIDE, RESTORE).
 */
export async function moderateFreelancerProfileHandler(req, res, next) {
  try {
    const profile = await moderateFreelancerProfile(req.params.id, req.body, req.user, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null
    });
    return res.status(200).json({ success: true, data: { profile } });
  } catch (error) {
    return next(error);
  }
}

/**
 * Admin/Owner soft-delete endpoint for Freelancer profiles.
 */
export async function deleteFreelancerProfileHandler(req, res, next) {
  try {
    const result = await softDeleteFreelancerProfile(req.params.id, req.user, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null
    });
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
