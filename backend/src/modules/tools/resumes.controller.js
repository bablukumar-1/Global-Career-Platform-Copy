/**
 * @fileoverview Express HTTP handlers for Phase 5.2 Structured Resume Builder & Management.
 */

import {
  createUserResume,
  deleteUserResume,
  duplicateUserResume,
  getUserResumeById,
  listUserResumes,
  setDefaultUserResume,
  updateUserResume
} from './resumes.service.js';

function reqMeta(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

export async function listUserResumesHandler(req, res, next) {
  try {
    const items = await listUserResumes(req.user.id);
    return res.json({ success: true, data: { items } });
  } catch (err) {
    return next(err);
  }
}

export async function getUserResumeHandler(req, res, next) {
  try {
    const resume = await getUserResumeById(req.user.id, req.params.id);
    return res.json({ success: true, data: { resume } });
  } catch (err) {
    return next(err);
  }
}

export async function createUserResumeHandler(req, res, next) {
  try {
    const resume = await createUserResume(req.user, req.body, reqMeta(req));
    return res.status(201).json({ success: true, data: { resume } });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserResumeHandler(req, res, next) {
  try {
    const resume = await updateUserResume(req.user, req.params.id, req.body, reqMeta(req));
    return res.json({ success: true, data: { resume } });
  } catch (err) {
    return next(err);
  }
}

export async function setDefaultUserResumeHandler(req, res, next) {
  try {
    const resume = await setDefaultUserResume(req.user, req.params.id, reqMeta(req));
    return res.json({ success: true, data: { resume } });
  } catch (err) {
    return next(err);
  }
}

export async function deleteUserResumeHandler(req, res, next) {
  try {
    const result = await deleteUserResume(req.user, req.params.id, reqMeta(req));
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function duplicateUserResumeHandler(req, res, next) {
  try {
    const resume = await duplicateUserResume(req.user, req.params.id, reqMeta(req));
    return res.status(201).json({ success: true, data: { resume } });
  } catch (err) {
    return next(err);
  }
}
