/**
 * @fileoverview Service layer for Phase 4.3 Freelance Proposals, Bidding & Transactional Acceptance.
 * Enforces OD-13 (portal gating), OD-16 (1 withdrawal-and-revision cycle in-place),
 * OD-18 (contact privacy until ACCEPTED), OD-27 (approved & complete FreelancerProfile mandatory),
 * OD-28 (auto-reject competing bids in acceptance transaction), OD-29 (flexible positive amount + currency precision),
 * OCC concurrency, MongoDB replica-set transactions, and AuditLog.
 */

import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelanceProposal } from '../../models/freelanceProposal.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { User } from '../../models/user.model.js';
import { AppError } from '../../utils/appError.js';
import { sanitizeJobHtml, stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { createUserNotification } from '../notifications/notifications.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

const MINOR_UNITS_BY_CURRENCY = Object.freeze({
  USD: 2,
  INR: 2,
  AED: 2,
  GBP: 2,
  EUR: 2,
  RUB: 2
});

/**
 * Validates amount precision against project currency minor units (OD-29).
 *
 * @param {number} amount
 * @param {string} currency
 */
function assertCurrencyPrecision(amount, currency) {
  const decimals = MINOR_UNITS_BY_CURRENCY[currency] ?? 2;
  const factor = 10 ** decimals;
  if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * factor - Math.round(amount * factor)) >= 1e-8) {
    throw new AppError(
      `Proposed amount must be a positive number with up to ${decimals} decimal places for ${currency}`,
      400,
      'INVALID_CURRENCY_PRECISION'
    );
  }
}

/**
 * Picks up to 5 HTTPS-safe portfolio references from the Freelancer's own profile.
 *
 * @param {Record<string, any>} profile
 * @param {number[]} indices
 */
function resolvePortfolioReferences(profile, indices = []) {
  const items = Array.isArray(profile.portfolioItems) ? profile.portfolioItems : [];
  const unique = [...new Set(indices)];
  const refs = [];
  for (const idx of unique) {
    if (idx < 0 || idx >= items.length) {
      throw new AppError('Referenced portfolio item index is out of range', 400, 'INVALID_PORTFOLIO_REF');
    }
    const item = items[idx];
    refs.push({
      title: item.title,
      projectUrl: item.projectUrl || null,
      repositoryUrl: item.repositoryUrl || null
    });
  }
  return refs.slice(0, 5);
}

/**
 * Serializes proposal for the owning Freelancer (OD-18: clientContact included ONLY when ACCEPTED).
 *
 * @param {Record<string, any>} doc
 */
function toFreelancerProposalDto(doc) {
  const project = doc.projectId && typeof doc.projectId === 'object' ? doc.projectId : null;
  const clientUser = doc.clientId && typeof doc.clientId === 'object' ? doc.clientId : null;
  const isAccepted = doc.status === 'ACCEPTED';

  return {
    id: doc._id?.toString(),
    projectId: project?._id?.toString() ?? doc.projectId?.toString(),
    project: project
      ? {
          id: project._id?.toString(),
          title: project.title,
          slug: project.slug,
          pricingType: project.pricingType,
          budgetMin: project.budgetMin,
          budgetMax: project.budgetMax,
          currency: project.currency,
          projectStatus: project.projectStatus,
          countryCode: project.countryCode,
          workMode: project.workMode,
          deadlineAt: project.deadlineAt ?? null
        }
      : null,
    status: doc.status,
    proposedAmount: doc.proposedAmount,
    currency: doc.currency,
    isOutsideProjectBudget: project
      ? doc.proposedAmount < project.budgetMin || doc.proposedAmount > project.budgetMax
      : false,
    deliveryDays: doc.deliveryDays,
    coverLetter: doc.coverLetter,
    portfolioReferences: doc.portfolioReferences || [],
    resubmissionCount: doc.resubmissionCount ?? 0,
    canWithdraw:
      ['SUBMITTED', 'SHORTLISTED'].includes(doc.status) && project?.projectStatus === 'OPEN',
    canRevise:
      doc.status === 'WITHDRAWN' &&
      (doc.resubmissionCount ?? 0) === 0 &&
      project?.projectStatus === 'OPEN',
    clientNote: doc.clientNote ?? null,
    clientContact:
      isAccepted && clientUser
        ? {
            fullName: clientUser.fullName,
            email: clientUser.email,
            phone: clientUser.phone ?? null
          }
        : null,
    submittedAt: doc.submittedAt,
    withdrawnAt: doc.withdrawnAt ?? null,
    revisedAt: doc.revisedAt ?? null,
    shortlistedAt: doc.shortlistedAt ?? null,
    rejectedAt: doc.rejectedAt ?? null,
    acceptedAt: doc.acceptedAt ?? null,
    updatedAt: doc.updatedAt,
    __v: doc.__v
  };
}

/**
 * Serializes proposal for the owning Client (OD-18: freelancerContact included ONLY when ACCEPTED).
 *
 * @param {Record<string, any>} doc
 */
function toClientProposalDto(doc) {
  const flUser = doc.freelancerId && typeof doc.freelancerId === 'object' ? doc.freelancerId : null;
  const flProfile =
    doc.freelancerProfileId && typeof doc.freelancerProfileId === 'object'
      ? doc.freelancerProfileId
      : null;
  const isAccepted = doc.status === 'ACCEPTED';

  return {
    id: doc._id?.toString(),
    projectId: doc.projectId?.toString(),
    status: doc.status,
    proposedAmount: doc.proposedAmount,
    currency: doc.currency,
    deliveryDays: doc.deliveryDays,
    coverLetter: doc.coverLetter,
    portfolioReferences: doc.portfolioReferences || [],
    resubmissionCount: doc.resubmissionCount ?? 0,
    clientNote: doc.clientNote ?? null,
    freelancer: flProfile
      ? {
          id: flUser?._id?.toString() ?? doc.freelancerId?.toString(),
          username: flProfile.username,
          displayName: flProfile.displayName,
          headline: flProfile.headline,
          countryCode: flProfile.countryCode,
          experienceYears: flProfile.experienceYears ?? 0,
          hourlyRate: flProfile.hourlyRate ?? null,
          fixedStartingPrice: flProfile.fixedStartingPrice ?? null,
          currency: flProfile.currency
        }
      : null,
    freelancerContact:
      isAccepted && flUser
        ? {
            fullName: flUser.fullName,
            email: flUser.email,
            phone: flUser.phone ?? null
          }
        : null,
    submittedAt: doc.submittedAt,
    withdrawnAt: doc.withdrawnAt ?? null,
    revisedAt: doc.revisedAt ?? null,
    shortlistedAt: doc.shortlistedAt ?? null,
    rejectedAt: doc.rejectedAt ?? null,
    acceptedAt: doc.acceptedAt ?? null,
    updatedAt: doc.updatedAt,
    __v: doc.__v
  };
}

/**
 * Submits a new proposal on an open approved project (OD-16, OD-27, OD-29).
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string }} actor
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function submitProposal(projectId, actor, input, context = {}) {
  const profile = await FreelancerProfile.findOne({ userId: actor.id, isDeleted: false }).lean();
  if (!profile || profile.moderationStatus !== 'APPROVED' || !profile.isComplete) {
    throw new AppError(
      'An approved and complete FreelancerProfile is required before submitting proposals',
      403,
      'FREELANCER_PROFILE_NOT_APPROVED'
    );
  }

  const project = await FreelanceProject.findOne({
    _id: projectId,
    isDeleted: false,
    moderationStatus: 'APPROVED'
  })
    .populate('clientId', 'status isDeleted')
    .lean();

  if (
    !project ||
    !project.clientId ||
    project.clientId.isDeleted ||
    project.clientId.status !== 'ACTIVE'
  ) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  if (project.projectStatus !== 'OPEN') {
    throw new AppError('Proposals are only accepted for OPEN projects', 400, 'PROJECT_NOT_OPEN');
  }

  if (project.deadlineAt && new Date(project.deadlineAt).getTime() <= Date.now()) {
    throw new AppError('Project submission deadline has passed', 400, 'PROJECT_EXPIRED');
  }

  assertCurrencyPrecision(input.proposedAmount, project.currency);

  const sanitizedCoverLetter = sanitizeJobHtml(input.coverLetter);
  if (stripHtmlToText(sanitizedCoverLetter).length < 50) {
    throw new AppError(
      'Cover letter must contain at least 50 characters of plain text',
      400,
      'COVER_LETTER_TOO_SHORT'
    );
  }

  const portfolioReferences = resolvePortfolioReferences(profile, input.portfolioIndices || []);

  const existing = await FreelanceProposal.findOne({
    projectId: project._id,
    freelancerId: actor.id
  }).lean();

  if (existing) {
    if (existing.status === 'WITHDRAWN' && (existing.resubmissionCount ?? 0) === 0) {
      throw new AppError(
        'You already withdrew a proposal on this project. Use the revise endpoint to submit your single permitted revision.',
        409,
        'USE_REVISE_ENDPOINT'
      );
    }
    throw new AppError(
      'A proposal already exists for this project',
      409,
      'DUPLICATE_PROPOSAL'
    );
  }

  let created;
  try {
    created = await FreelanceProposal.create({
      projectId: project._id,
      clientId: project.clientId._id,
      freelancerId: actor.id,
      freelancerProfileId: profile._id,
      status: 'SUBMITTED',
      proposedAmount: input.proposedAmount,
      currency: project.currency,
      deliveryDays: input.deliveryDays,
      coverLetter: sanitizedCoverLetter,
      portfolioReferences,
      resubmissionCount: 0,
      submittedAt: new Date()
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('A proposal already exists for this project', 409, 'DUPLICATE_PROPOSAL');
    }
    throw err;
  }

  await FreelanceProject.updateOne({ _id: project._id }, { $inc: { proposalCount: 1 } });

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROPOSAL_SUBMITTED',
    resourceType: 'FreelanceProposal',
    resourceId: created._id.toString(),
    beforeSnapshot: null,
    afterSnapshot: {
      projectId: project._id.toString(),
      status: created.status,
      proposedAmount: created.proposedAmount,
      currency: created.currency
    },
    metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  await createUserNotification({
    userId: project.clientId._id.toString(),
    roleScope: 'CLIENT',
    type: 'PROPOSAL_RECEIVED',
    title: 'New Proposal Received',
    message: `${profile.displayName} submitted a proposal on "${project.title}".`,
    actionRoute: `/client/projects/${project._id.toString()}/proposals`,
    resourceType: 'FreelanceProposal',
    resourceId: created._id.toString(),
    actorId: actor.id,
    idempotencyKey: `proposal_received_${created._id.toString()}`
  }).catch(() => {});

  return getFreelancerProposalById(created._id.toString(), actor);
}

/**
 * Lists proposals owned by the authenticated FREELANCER.
 *
 * @param {string} freelancerId
 * @param {{ status?: string, page?: number, limit?: number }} filters
 */
export async function listFreelancerProposals(freelancerId, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { freelancerId, isDeleted: false };
  if (filters.status) query.status = filters.status;

  const [items, total] = await Promise.all([
    FreelanceProposal.find(query)
      .populate(
        'projectId',
        'title slug pricingType budgetMin budgetMax currency projectStatus countryCode workMode deadlineAt'
      )
      .populate('clientId', 'fullName email phone')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelanceProposal.countDocuments(query)
  ]);

  return {
    items: items.map(toFreelancerProposalDto),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Retrieves a single proposal owned by the authenticated FREELANCER.
 *
 * @param {string} proposalId
 * @param {{ id: string }} actor
 */
export async function getFreelancerProposalById(proposalId, actor) {
  const doc = await FreelanceProposal.findOne({
    _id: proposalId,
    freelancerId: actor.id,
    isDeleted: false
  })
    .populate(
      'projectId',
      'title slug pricingType budgetMin budgetMax currency projectStatus countryCode workMode deadlineAt'
    )
    .populate('clientId', 'fullName email phone')
    .lean();

  if (!doc) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  return toFreelancerProposalDto(doc);
}

/**
 * Withdraws an active proposal before project reaches IN_PROGRESS (OD-16).
 *
 * @param {string} proposalId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function withdrawProposal(proposalId, actor, input = {}, context = {}) {
  const proposal = await FreelanceProposal.findOne({
    _id: proposalId,
    freelancerId: actor.id,
    isDeleted: false
  });

  if (!proposal) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  if (input.version !== undefined && proposal.__v !== input.version) {
    throw new AppError('Proposal was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const project = await FreelanceProject.findOne({ _id: proposal.projectId, isDeleted: false }).lean();
  if (!project || project.projectStatus !== 'OPEN') {
    throw new AppError(
      'Cannot withdraw a proposal after the project is no longer OPEN',
      409,
      'PROJECT_NOT_OPEN'
    );
  }

  if (!['SUBMITTED', 'SHORTLISTED'].includes(proposal.status)) {
    throw new AppError(
      'Only SUBMITTED or SHORTLISTED proposals can be withdrawn',
      400,
      'INVALID_PROPOSAL_STATUS'
    );
  }

  const before = { status: proposal.status };
  proposal.status = 'WITHDRAWN';
  proposal.withdrawnAt = new Date();
  await proposal.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROPOSAL_WITHDRAWN',
    resourceType: 'FreelanceProposal',
    resourceId: proposal._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { status: proposal.status, resubmissionCount: proposal.resubmissionCount },
    metadata: { portal: 'FREELANCE', projectId: proposal.projectId.toString() },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getFreelancerProposalById(proposal._id.toString(), actor);
}

/**
 * Revises an existing WITHDRAWN proposal in-place (OD-16: max 1 revision before IN_PROGRESS).
 *
 * @param {string} proposalId
 * @param {{ id: string, roleCode: string }} actor
 * @param {Record<string, any>} input
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function reviseProposal(proposalId, actor, input, context = {}) {
  const proposal = await FreelanceProposal.findOne({
    _id: proposalId,
    freelancerId: actor.id,
    isDeleted: false
  });

  if (!proposal) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  if (input.version !== undefined && proposal.__v !== input.version) {
    throw new AppError('Proposal was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  if (proposal.status !== 'WITHDRAWN') {
    throw new AppError('Only a WITHDRAWN proposal can be revised', 400, 'PROPOSAL_NOT_WITHDRAWN');
  }

  if ((proposal.resubmissionCount ?? 0) >= 1) {
    throw new AppError(
      'OD-16 allows only one revised proposal after withdrawal per project',
      409,
      'REVISION_LIMIT_REACHED'
    );
  }

  const project = await FreelanceProject.findOne({
    _id: proposal.projectId,
    isDeleted: false,
    moderationStatus: 'APPROVED'
  }).lean();

  if (!project || project.projectStatus !== 'OPEN') {
    throw new AppError(
      'Proposals cannot be revised once the project is IN_PROGRESS or closed',
      409,
      'PROJECT_NOT_OPEN'
    );
  }

  if (project.deadlineAt && new Date(project.deadlineAt).getTime() <= Date.now()) {
    throw new AppError('Project submission deadline has passed', 400, 'PROJECT_EXPIRED');
  }

  const profile = await FreelancerProfile.findOne({ userId: actor.id, isDeleted: false }).lean();
  if (!profile || profile.moderationStatus !== 'APPROVED' || !profile.isComplete) {
    throw new AppError(
      'An approved and complete FreelancerProfile is required',
      403,
      'FREELANCER_PROFILE_NOT_APPROVED'
    );
  }

  assertCurrencyPrecision(input.proposedAmount, project.currency);

  const sanitizedCoverLetter = sanitizeJobHtml(input.coverLetter);
  if (stripHtmlToText(sanitizedCoverLetter).length < 50) {
    throw new AppError(
      'Cover letter must contain at least 50 characters of plain text',
      400,
      'COVER_LETTER_TOO_SHORT'
    );
  }

  const portfolioReferences = resolvePortfolioReferences(profile, input.portfolioIndices || []);

  const before = {
    status: proposal.status,
    proposedAmount: proposal.proposedAmount,
    deliveryDays: proposal.deliveryDays,
    resubmissionCount: proposal.resubmissionCount
  };

  const now = new Date();
  proposal.proposedAmount = input.proposedAmount;
  proposal.deliveryDays = input.deliveryDays;
  proposal.coverLetter = sanitizedCoverLetter;
  proposal.portfolioReferences = portfolioReferences;
  proposal.status = 'SUBMITTED';
  proposal.resubmissionCount = 1;
  proposal.revisedAt = now;
  proposal.submittedAt = now;
  proposal.clientNote = null;
  await proposal.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROPOSAL_REVISED',
    resourceType: 'FreelanceProposal',
    resourceId: proposal._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: {
      status: proposal.status,
      proposedAmount: proposal.proposedAmount,
      deliveryDays: proposal.deliveryDays,
      resubmissionCount: proposal.resubmissionCount
    },
    metadata: { portal: 'FREELANCE', projectId: proposal.projectId.toString() },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return getFreelancerProposalById(proposal._id.toString(), actor);
}

/**
 * Lists proposals for an owned Client project (OD-18: hides contact unless ACCEPTED).
 *
 * @param {string} projectId
 * @param {{ id: string }} actor
 * @param {{ status?: string, sort?: string, page?: number, limit?: number }} filters
 */
export async function listClientProjectProposals(projectId, actor, filters = {}) {
  const project = await FreelanceProject.findOne({
    _id: projectId,
    clientId: actor.id,
    isDeleted: false
  })
    .select('_id title slug pricingType budgetMin budgetMax currency projectStatus acceptedProposalId')
    .lean();

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const query = { projectId: project._id, isDeleted: false };
  if (filters.status) query.status = filters.status;

  let sortStage = { createdAt: -1 };
  if (filters.sort === 'amount_asc') sortStage = { proposedAmount: 1, createdAt: -1 };
  else if (filters.sort === 'amount_desc') sortStage = { proposedAmount: -1, createdAt: -1 };
  else if (filters.sort === 'delivery_asc') sortStage = { deliveryDays: 1, createdAt: -1 };

  const [items, total] = await Promise.all([
    FreelanceProposal.find(query)
      .populate(
        'freelancerProfileId',
        'username displayName headline countryCode experienceYears hourlyRate fixedStartingPrice currency'
      )
      .populate('freelancerId', 'fullName email phone')
      .sort(sortStage)
      .skip(skip)
      .limit(limit)
      .lean(),
    FreelanceProposal.countDocuments(query)
  ]);

  return {
    project,
    items: items.map(toClientProposalDto),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Shortlists a SUBMITTED proposal on an owned OPEN project.
 *
 * @param {string} proposalId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ note?: string, version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function shortlistProposal(proposalId, actor, input = {}, context = {}) {
  const proposal = await FreelanceProposal.findOne({
    _id: proposalId,
    clientId: actor.id,
    isDeleted: false
  });
  if (!proposal) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  if (input.version !== undefined && proposal.__v !== input.version) {
    throw new AppError('Proposal was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const project = await FreelanceProject.findOne({
    _id: proposal.projectId,
    clientId: actor.id,
    isDeleted: false
  }).lean();

  if (!project || project.projectStatus !== 'OPEN') {
    throw new AppError('Only OPEN projects can shortlist proposals', 409, 'PROJECT_NOT_OPEN');
  }

  if (proposal.status !== 'SUBMITTED') {
    throw new AppError('Only SUBMITTED proposals can be shortlisted', 400, 'INVALID_PROPOSAL_STATUS');
  }

  const before = { status: proposal.status };
  proposal.status = 'SHORTLISTED';
  proposal.shortlistedAt = new Date();
  proposal.clientNote = input.note ? stripHtmlToText(input.note).slice(0, 500) : null;
  await proposal.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROPOSAL_SHORTLISTED',
    resourceType: 'FreelanceProposal',
    resourceId: proposal._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { status: proposal.status },
    metadata: { portal: 'FREELANCE', projectId: proposal.projectId.toString() },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  const populated = await FreelanceProposal.findById(proposal._id)
    .populate(
      'freelancerProfileId',
      'username displayName headline countryCode experienceYears hourlyRate fixedStartingPrice currency'
    )
    .populate('freelancerId', 'fullName email phone')
    .lean();
  return toClientProposalDto(populated);
}

/**
 * Rejects a SUBMITTED or SHORTLISTED proposal on an owned OPEN project.
 *
 * @param {string} proposalId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ note?: string, version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function rejectProposal(proposalId, actor, input = {}, context = {}) {
  const proposal = await FreelanceProposal.findOne({
    _id: proposalId,
    clientId: actor.id,
    isDeleted: false
  });
  if (!proposal) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  if (input.version !== undefined && proposal.__v !== input.version) {
    throw new AppError('Proposal was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const project = await FreelanceProject.findOne({
    _id: proposal.projectId,
    clientId: actor.id,
    isDeleted: false
  }).lean();

  if (!project || project.projectStatus !== 'OPEN') {
    throw new AppError('Only OPEN projects can reject proposals', 409, 'PROJECT_NOT_OPEN');
  }

  if (!['SUBMITTED', 'SHORTLISTED'].includes(proposal.status)) {
    throw new AppError(
      'Only SUBMITTED or SHORTLISTED proposals can be rejected',
      400,
      'INVALID_PROPOSAL_STATUS'
    );
  }

  const before = { status: proposal.status };
  proposal.status = 'REJECTED';
  proposal.rejectedAt = new Date();
  proposal.clientNote = input.note ? stripHtmlToText(input.note).slice(0, 500) : null;
  await proposal.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROPOSAL_REJECTED',
    resourceType: 'FreelanceProposal',
    resourceId: proposal._id.toString(),
    beforeSnapshot: before,
    afterSnapshot: { status: proposal.status },
    metadata: { portal: 'FREELANCE', projectId: proposal.projectId.toString() },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  const populated = await FreelanceProposal.findById(proposal._id)
    .populate(
      'freelancerProfileId',
      'username displayName headline countryCode experienceYears hourlyRate fixedStartingPrice currency'
    )
    .populate('freelancerId', 'fullName email phone')
    .lean();
  return toClientProposalDto(populated);
}

/**
 * Atomically accepts a single proposal inside a MongoDB replica-set transaction (rs0).
 * Transitions project OPEN -> IN_PROGRESS, marks winning proposal ACCEPTED,
 * auto-rejects competing SUBMITTED/SHORTLISTED proposals (OD-28),
 * records immutable AuditLog, and reveals contact info to matched parties (OD-18).
 *
 * @param {string} proposalId
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ note?: string, version?: number }} [input]
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 */
export async function acceptProposal(proposalId, actor, input = {}, context = {}) {
  const existing = await FreelanceProposal.findOne({
    _id: proposalId,
    clientId: actor.id,
    isDeleted: false
  }).lean();

  if (!existing) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }

  const now = new Date();
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const updatedProject = await FreelanceProject.findOneAndUpdate(
        {
          _id: existing.projectId,
          clientId: actor.id,
          isDeleted: false,
          moderationStatus: 'APPROVED',
          projectStatus: 'OPEN',
          $or: [{ deadlineAt: null }, { deadlineAt: { $gt: now } }]
        },
        {
          $set: {
            projectStatus: 'IN_PROGRESS',
            acceptedProposalId: existing._id,
            acceptedFreelancerId: existing.freelancerId,
            startedAt: now
          },
          $inc: { __v: 1 }
        },
        { session, new: true }
      );

      if (!updatedProject) {
        throw new AppError(
          'Project is no longer OPEN or eligible for proposal acceptance',
          409,
          'PROJECT_NOT_OPEN'
        );
      }

      const proposalFilter = {
        _id: existing._id,
        projectId: existing.projectId,
        clientId: actor.id,
        isDeleted: false,
        status: { $in: ['SUBMITTED', 'SHORTLISTED'] }
      };
      if (input.version !== undefined) {
        proposalFilter.__v = input.version;
      }

      const accepted = await FreelanceProposal.findOneAndUpdate(
        proposalFilter,
        {
          $set: {
            status: 'ACCEPTED',
            acceptedAt: now,
            clientNote: input.note ? stripHtmlToText(input.note).slice(0, 500) : existing.clientNote
          },
          $inc: { __v: 1 }
        },
        { session, new: true }
      );

      if (!accepted) {
        throw new AppError(
          'Proposal cannot be accepted (stale version or invalid status)',
          409,
          'PROPOSAL_CONFLICT'
        );
      }

      // OD-28: Auto-reject all competing SUBMITTED/SHORTLISTED proposals in the same transaction
      await FreelanceProposal.updateMany(
        {
          projectId: existing.projectId,
          _id: { $ne: existing._id },
          status: { $in: ['SUBMITTED', 'SHORTLISTED'] },
          isDeleted: false
        },
        {
          $set: {
            status: 'REJECTED',
            rejectedAt: now,
            clientNote: 'Another proposal was accepted for this project'
          }
        },
        { session }
      );

      await AuditLog.create(
        [
          {
            actorId: actor.id,
            actorRole: actor.roleCode || ROLES.CLIENT,
            action: 'FREELANCE_PROPOSAL_ACCEPTED',
            resourceType: 'FreelanceProposal',
            resourceId: existing._id.toString(),
            beforeSnapshot: { status: existing.status, projectStatus: 'OPEN' },
            afterSnapshot: { status: 'ACCEPTED', projectStatus: 'IN_PROGRESS' },
            metadata: {
              portal: 'FREELANCE',
              projectId: existing.projectId.toString(),
              freelancerId: existing.freelancerId.toString()
            },
            ipAddress: context.ipAddress ?? null,
            userAgent: context.userAgent ?? null
          }
        ],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  await createUserNotification({
    userId: existing.freelancerId.toString(),
    roleScope: 'FREELANCER',
    type: 'PROPOSAL_ACCEPTED',
    title: 'Proposal Accepted!',
    message: 'Your proposal was accepted and the project is now IN_PROGRESS.',
    actionRoute: `/freelance/workspace/${existing.projectId.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: existing.projectId.toString(),
    actorId: actor.id,
    idempotencyKey: `proposal_accepted_${existing._id.toString()}`
  }).catch(() => {});

  const populated = await FreelanceProposal.findById(existing._id)
    .populate(
      'freelancerProfileId',
      'username displayName headline countryCode experienceYears hourlyRate fixedStartingPrice currency'
    )
    .populate('freelancerId', 'fullName email phone')
    .lean();

  return toClientProposalDto(populated);
}
