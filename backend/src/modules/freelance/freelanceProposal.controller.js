/**
 * @fileoverview Express route handlers for Phase 4.3 Freelance Proposals, Bidding & Acceptance.
 */

import {
  acceptProposal,
  getFreelancerProposalById,
  listClientProjectProposals,
  listFreelancerProposals,
  rejectProposal,
  reviseProposal,
  shortlistProposal,
  submitProposal,
  withdrawProposal
} from './freelanceProposal.service.js';

/**
 * @param {import('express').Request} req
 */
function buildContext(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

/**
 * POST /api/v1/freelance/projects/:id/proposals
 * Submits a new proposal for an open, approved project.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function submitProposalHandler(req, res, next) {
  try {
    const proposal = await submitProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(201).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/freelancer/proposals
 * Lists authenticated FREELANCER's proposals.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listFreelancerProposalsHandler(req, res, next) {
  try {
    const result = await listFreelancerProposals(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/freelancer/proposals/:id
 * Returns authenticated FREELANCER's proposal detail.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function getFreelancerProposalDetailHandler(req, res, next) {
  try {
    const proposal = await getFreelancerProposalById(req.params.id, req.user);
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/freelancer/proposals/:id/withdraw
 * Withdraws an active proposal before project reaches IN_PROGRESS (OD-16).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function withdrawProposalHandler(req, res, next) {
  try {
    const proposal = await withdrawProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/v1/freelance/freelancer/proposals/:id/revise
 * Revises an existing WITHDRAWN proposal in-place (OD-16: max 1 revision).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function reviseProposalHandler(req, res, next) {
  try {
    const proposal = await reviseProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/freelance/client/projects/:id/proposals
 * Lists proposals for an owned CLIENT project.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function listClientProjectProposalsHandler(req, res, next) {
  try {
    const result = await listClientProjectProposals(req.params.id, req.user, req.query);
    return res.status(200).json({
      success: true,
      data: { project: result.project, items: result.items },
      meta: result.meta
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/client/proposals/:id/shortlist
 * Shortlists a SUBMITTED proposal.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function shortlistProposalHandler(req, res, next) {
  try {
    const proposal = await shortlistProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/v1/freelance/client/proposals/:id/reject
 * Rejects a SUBMITTED or SHORTLISTED proposal.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function rejectProposalHandler(req, res, next) {
  try {
    const proposal = await rejectProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/v1/freelance/client/proposals/:id/accept
 * Atomically accepts a single proposal, moves project to IN_PROGRESS, and auto-rejects competing bids.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function acceptProposalHandler(req, res, next) {
  try {
    const proposal = await acceptProposal(req.params.id, req.user, req.body, buildContext(req));
    return res.status(200).json({ success: true, data: { proposal } });
  } catch (err) {
    return next(err);
  }
}
