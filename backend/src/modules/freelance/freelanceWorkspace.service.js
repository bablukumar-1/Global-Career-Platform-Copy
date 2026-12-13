/**
 * @fileoverview Service layer for Phase 4.4 Active Project Workspace, Completion, Cancellation & Disputes.
 * Enforces OD-30 through OD-35 and all six architectural safeguards.
 */

import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { ClientProfile } from '../../models/clientProfile.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelanceProposal } from '../../models/freelanceProposal.model.js';
import { FreelanceReview } from '../../models/freelanceReview.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { AppError } from '../../utils/appError.js';
import { stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { createUserNotification } from '../notifications/notifications.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

function assertFreelanceCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) return;
  const scopedCountries = actor.delegatedScope?.countries || [];
  if (scopedCountries.length > 0 && !scopedCountries.includes(countryCode)) {
    throw new AppError('You do not have permission for this country scope', 403, 'COUNTRY_SCOPE_DENIED');
  }
}

function assertParticipant(project, actor) {
  const isClient = project.clientId?._id?.toString() === actor.id || project.clientId?.toString() === actor.id;
  const isFreelancer =
    project.acceptedFreelancerId?._id?.toString() === actor.id ||
    project.acceptedFreelancerId?.toString() === actor.id;
  if (!isClient && !isFreelancer) {
    throw new AppError('You are not a participant of this project workspace', 403, 'WORKSPACE_FORBIDDEN');
  }
  return { isClient, isFreelancer };
}

function assertNotCompletedOrDisputed(project) {
  if (project.projectStatus === 'COMPLETED') {
    throw new AppError(
      'Completed projects cannot be modified or reopened',
      409,
      'PROJECT_COMPLETED'
    );
  }
  if (project.projectStatus !== 'IN_PROGRESS') {
    throw new AppError(
      'Action is only allowed while project is IN_PROGRESS',
      409,
      'PROJECT_NOT_IN_PROGRESS'
    );
  }
  if (project.lifecycleStage === 'DISPUTED') {
    throw new AppError(
      'Project lifecycle actions are frozen while DISPUTED until authorized resolution (OD-33)',
      409,
      'PROJECT_DISPUTED'
    );
  }
}

function appendActivity(project, entry) {
  project.activityLog.push({
    type: entry.type,
    actorId: entry.actorId,
    actorRole: entry.actorRole,
    summary: stripHtmlToText(entry.summary || '').slice(0, 1000),
    links: entry.links || [],
    at: entry.at || new Date()
  });
  if (project.activityLog.length > 100) {
    project.activityLog = project.activityLog.slice(-100);
  }
}

function toWorkspaceDto(project, actor) {
  const clientUser = project.clientId && typeof project.clientId === 'object' ? project.clientId : null;
  const flUser =
    project.acceptedFreelancerId && typeof project.acceptedFreelancerId === 'object'
      ? project.acceptedFreelancerId
      : null;

  const isClient = (clientUser?._id?.toString() ?? project.clientId?.toString()) === actor.id;
  const isFreelancer =
    (flUser?._id?.toString() ?? project.acceptedFreelancerId?.toString()) === actor.id;

  const isOverdue = Boolean(
    project.projectStatus === 'IN_PROGRESS' &&
      project.deadlineAt &&
      new Date(project.deadlineAt).getTime() < Date.now()
  );

  return {
    id: project._id?.toString(),
    title: project.title,
    slug: project.slug,
    pricingType: project.pricingType,
    budgetMin: project.budgetMin,
    budgetMax: project.budgetMax,
    currency: project.currency,
    workMode: project.workMode,
    countryCode: project.countryCode,
    projectStatus: project.projectStatus,
    lifecycleStage: project.lifecycleStage || 'ACTIVE',
    isOverdue,
    deadlineAt: project.deadlineAt ?? null,
    startedAt: project.startedAt ?? null,
    completionRequestedAt: project.completionRequestedAt ?? null,
    completionNote: project.completionNote ?? null,
    completionDeliverables: project.completionDeliverables || [],
    completedAt: project.completedAt ?? null,
    cancellationRequestedBy: project.cancellationRequestedBy?.toString() ?? null,
    cancellationRequestedAt: project.cancellationRequestedAt ?? null,
    cancellationReason: project.cancellationReason ?? null,
    closedAt: project.closedAt ?? null,
    closedReason: project.closedReason ?? null,
    disputeStatus: project.disputeStatus || 'NONE',
    disputeReason: project.disputeReason ?? null,
    disputeOpenedBy: project.disputeOpenedBy?.toString() ?? null,
    disputeOpenedAt: project.disputeOpenedAt ?? null,
    disputeResolutionNote: project.disputeResolutionNote ?? null,
    disputeResolvedAt: project.disputeResolvedAt ?? null,
    activityLog: project.activityLog || [],
    viewerRole: isClient ? 'CLIENT' : isFreelancer ? 'FREELANCER' : actor.roleCode,
    matchedCounterparty: isClient && flUser
      ? { role: 'FREELANCER', fullName: flUser.fullName, email: flUser.email, phone: flUser.phone ?? null }
      : isFreelancer && clientUser
        ? { role: 'CLIENT', fullName: clientUser.fullName, email: clientUser.email, phone: clientUser.phone ?? null }
        : null,
    __v: project.__v
  };
}

async function loadWorkspaceProject(projectId) {
  const project = await FreelanceProject.findOne({ _id: projectId, isDeleted: false })
    .populate('clientId', 'fullName email phone')
    .populate('acceptedFreelancerId', 'fullName email phone');

  if (!project || !project.acceptedFreelancerId) {
    throw new AppError('Active project workspace not found', 404, 'WORKSPACE_NOT_FOUND');
  }
  return project;
}

/**
 * Retrieves active/completed/cancelled/disputed project workspace for matched participants.
 *
 * @param {string} projectId
 * @param {{ id: string, roleCode: string }} actor
 */
export async function getProjectWorkspace(projectId, actor) {
  const project = await loadWorkspaceProject(projectId);
  assertParticipant(project, actor);
  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * Appends a progress update note (and optional HTTPS links) to an active workspace.
 */
export async function postProjectProgress(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  assertNotCompletedOrDisputed(project);

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  appendActivity(project, {
    type: 'PROGRESS_UPDATE',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: input.summary,
    links: input.links || [],
    at: now
  });
  await project.save();

  const recipientId = isClient
    ? project.acceptedFreelancerId._id.toString()
    : project.clientId._id.toString();

  await createUserNotification({
    userId: recipientId,
    roleScope: isClient ? 'FREELANCER' : 'CLIENT',
    type: 'PROJECT_PROGRESS_UPDATED',
    title: 'Project Progress Update',
    message: `New progress update posted on "${project.title}".`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_progress_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_PROGRESS_UPDATED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-30: Only the accepted Freelancer can request project completion.
 */
export async function requestProjectCompletion(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isFreelancer } = assertParticipant(project, actor);
  if (!isFreelancer) {
    throw new AppError(
      'Only the accepted Freelancer can request completion (OD-30)',
      403,
      'FREELANCER_ONLY_ACTION'
    );
  }
  assertNotCompletedOrDisputed(project);

  if (project.lifecycleStage === 'COMPLETION_REQUESTED') {
    throw new AppError('Completion has already been requested', 409, 'ALREADY_REQUESTED');
  }
  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  project.lifecycleStage = 'COMPLETION_REQUESTED';
  project.completionRequestedAt = now;
  project.completionNote = stripHtmlToText(input.note).slice(0, 2000);
  project.completionDeliverables = input.deliverables || [];
  appendActivity(project, {
    type: 'COMPLETION_REQUESTED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: project.completionNote,
    links: project.completionDeliverables,
    at: now
  });
  await project.save();

  await createUserNotification({
    userId: project.clientId._id.toString(),
    roleScope: 'CLIENT',
    type: 'COMPLETION_REQUESTED',
    title: 'Completion Requested',
    message: `The freelancer requested completion for "${project.title}". Please review deliverables.`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_comp_req_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_COMPLETION_REQUESTED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-30 + Safeguard 2: Client confirms completion atomically with FreelancerProfile.completedProjectsCount++.
 */
export async function confirmProjectCompletion(projectId, actor, input = {}, context = {}) {
  const existing = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(existing, actor);
  if (!isClient) {
    throw new AppError('Only the project Client can confirm completion (OD-30)', 403, 'CLIENT_ONLY_ACTION');
  }
  assertNotCompletedOrDisputed(existing);

  if (existing.lifecycleStage !== 'COMPLETION_REQUESTED') {
    throw new AppError(
      'Freelancer must request completion before Client confirmation (OD-30)',
      400,
      'COMPLETION_NOT_REQUESTED'
    );
  }

  const now = new Date();
  const session = await mongoose.startSession();
  let updatedDoc;

  try {
    await session.withTransaction(async () => {
      const filter = {
        _id: existing._id,
        clientId: actor.id,
        isDeleted: false,
        projectStatus: 'IN_PROGRESS',
        lifecycleStage: 'COMPLETION_REQUESTED'
      };
      if (input.version !== undefined) filter.__v = input.version;

      updatedDoc = await FreelanceProject.findOneAndUpdate(
        filter,
        {
          $set: {
            projectStatus: 'COMPLETED',
            lifecycleStage: 'ACTIVE',
            completedAt: now
          },
          $push: {
            activityLog: {
              type: 'COMPLETION_CONFIRMED',
              actorId: actor.id,
              actorRole: actor.roleCode,
              summary: 'Client confirmed project completion.',
              links: [],
              at: now
            }
          },
          $inc: { __v: 1 }
        },
        { session, new: true }
      );

      if (!updatedDoc) {
        throw new AppError(
          'Project could not be marked COMPLETED (concurrent update or invalid state)',
          409,
          'COMPLETION_CONFLICT'
        );
      }

      await FreelancerProfile.updateOne(
        { userId: existing.acceptedFreelancerId._id, isDeleted: false },
        { $inc: { completedProjectsCount: 1 } },
        { session }
      );
      await ClientProfile.updateOne(
        { userId: existing.clientId._id, isDeleted: false },
        { $inc: { completedProjectsCount: 1 } },
        { session }
      );

      await AuditLog.create(
        [
          {
            actorId: actor.id,
            actorRole: actor.roleCode,
            action: 'FREELANCE_PROJECT_COMPLETED',
            resourceType: 'FreelanceProject',
            resourceId: existing._id.toString(),
            beforeSnapshot: { projectStatus: 'IN_PROGRESS', lifecycleStage: 'COMPLETION_REQUESTED' },
            afterSnapshot: { projectStatus: 'COMPLETED' },
            metadata: {
              portal: 'FREELANCE',
              freelancerId: existing.acceptedFreelancerId._id.toString()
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
    userId: existing.acceptedFreelancerId._id.toString(),
    roleScope: 'FREELANCER',
    type: 'COMPLETION_CONFIRMED',
    title: 'Project Completed!',
    message: `Client confirmed completion for "${existing.title}".`,
    actionRoute: `/freelance/workspace/${existing._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: existing._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_comp_conf_${existing._id.toString()}`
  }).catch(() => {});

  return getProjectWorkspace(projectId, actor);
}

/**
 * OD-31: Client rejects completion request with mandatory reason (>= 10 chars), returning to ACTIVE IN_PROGRESS.
 */
export async function rejectProjectCompletion(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  if (!isClient) {
    throw new AppError('Only the project Client can reject a completion request', 403, 'CLIENT_ONLY_ACTION');
  }
  assertNotCompletedOrDisputed(project);

  if (project.lifecycleStage !== 'COMPLETION_REQUESTED') {
    throw new AppError('No pending completion request to reject', 400, 'COMPLETION_NOT_REQUESTED');
  }
  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const cleanReason = stripHtmlToText(input.reason).slice(0, 500);
  if (cleanReason.length < 10) {
    throw new AppError('Rejection reason must be at least 10 characters', 400, 'REASON_TOO_SHORT');
  }

  project.lifecycleStage = 'ACTIVE';
  appendActivity(project, {
    type: 'COMPLETION_REJECTED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: `Completion rejected: ${cleanReason}`,
    at: new Date()
  });
  await project.save();

  await createUserNotification({
    userId: project.acceptedFreelancerId._id.toString(),
    roleScope: 'FREELANCER',
    type: 'COMPLETION_REJECTED',
    title: 'Completion Request Returned',
    message: `Client requested revisions on "${project.title}": ${cleanReason}`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_comp_rej_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_COMPLETION_REJECTED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-35: Client may extend project deadline forward by up to 365 days.
 */
export async function extendProjectDeadline(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  if (!isClient) {
    throw new AppError('Only the project Client can extend the deadline', 403, 'CLIENT_ONLY_ACTION');
  }
  assertNotCompletedOrDisputed(project);

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  if (project.deadlineAt && input.deadlineAt.getTime() <= new Date(project.deadlineAt).getTime()) {
    throw new AppError(
      'New deadline must be later than the current deadline (OD-35)',
      400,
      'DEADLINE_NOT_EXTENDED'
    );
  }

  const prev = project.deadlineAt;
  project.deadlineAt = input.deadlineAt;
  appendActivity(project, {
    type: 'DEADLINE_EXTENDED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: input.reason
      ? `Deadline extended to ${input.deadlineAt.toISOString().slice(0, 10)}: ${input.reason}`
      : `Deadline extended to ${input.deadlineAt.toISOString().slice(0, 10)}.`,
    at: new Date()
  });
  await project.save();

  await createUserNotification({
    userId: project.acceptedFreelancerId._id.toString(),
    roleScope: 'FREELANCER',
    type: 'DEADLINE_EXTENDED',
    title: 'Project Deadline Extended',
    message: `Client extended the deadline for "${project.title}" to ${input.deadlineAt.toISOString().slice(0, 10)}.`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_deadline_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_DEADLINE_EXTENDED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    beforeSnapshot: { deadlineAt: prev },
    afterSnapshot: { deadlineAt: project.deadlineAt },
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-32: Either matched party may request mutual cancellation.
 */
export async function requestProjectCancellation(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  assertNotCompletedOrDisputed(project);

  if (project.lifecycleStage === 'CANCELLATION_REQUESTED') {
    throw new AppError('Cancellation has already been requested', 409, 'ALREADY_REQUESTED');
  }
  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  const cleanReason = stripHtmlToText(input.reason).slice(0, 500);
  project.lifecycleStage = 'CANCELLATION_REQUESTED';
  project.cancellationRequestedBy = actor.id;
  project.cancellationRequestedAt = now;
  project.cancellationReason = cleanReason;
  appendActivity(project, {
    type: 'CANCELLATION_REQUESTED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: `Cancellation requested: ${cleanReason}`,
    at: now
  });
  await project.save();

  const recipientId = isClient
    ? project.acceptedFreelancerId._id.toString()
    : project.clientId._id.toString();

  await createUserNotification({
    userId: recipientId,
    roleScope: isClient ? 'FREELANCER' : 'CLIENT',
    type: 'CANCELLATION_REQUESTED',
    title: 'Cancellation Requested',
    message: `Mutual cancellation was requested for "${project.title}".`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_cancel_req_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_CANCELLATION_REQUESTED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-32: Counterparty confirms mutual cancellation -> CANCELLED.
 */
export async function confirmProjectCancellation(projectId, actor, input = {}, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  assertNotCompletedOrDisputed(project);

  if (project.lifecycleStage !== 'CANCELLATION_REQUESTED') {
    throw new AppError('No pending cancellation request to confirm', 400, 'CANCELLATION_NOT_REQUESTED');
  }
  if (project.cancellationRequestedBy?.toString() === actor.id) {
    throw new AppError(
      'Counterparty must confirm mutual cancellation (OD-32)',
      403,
      'COUNTERPARTY_CONFIRMATION_REQUIRED'
    );
  }
  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  project.projectStatus = 'CANCELLED';
  project.lifecycleStage = 'ACTIVE';
  project.closedAt = now;
  project.closedReason = project.cancellationReason || 'Mutual cancellation';
  appendActivity(project, {
    type: 'PROJECT_CANCELLED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: `Mutual cancellation confirmed: ${project.closedReason}`,
    at: now
  });
  await project.save();

  const recipientId = isClient
    ? project.acceptedFreelancerId._id.toString()
    : project.clientId._id.toString();

  await createUserNotification({
    userId: recipientId,
    roleScope: isClient ? 'FREELANCER' : 'CLIENT',
    type: 'PROJECT_CANCELLED',
    title: 'Project Cancelled',
    message: `Mutual cancellation confirmed for "${project.title}".`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_cancel_conf_${project._id.toString()}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_CANCELLED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE' },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-33 + Safeguard 5: Either matched party may open a dispute, freezing unilateral actions.
 */
export async function openProjectDispute(projectId, actor, input, context = {}) {
  const project = await loadWorkspaceProject(projectId);
  const { isClient } = assertParticipant(project, actor);
  assertNotCompletedOrDisputed(project);

  if (input.version !== undefined && project.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const now = new Date();
  const cleanReason = stripHtmlToText(input.reason).slice(0, 1000);
  project.lifecycleStage = 'DISPUTED';
  project.disputeStatus = 'OPEN';
  project.disputeReason = cleanReason;
  project.disputeOpenedBy = actor.id;
  project.disputeOpenedAt = now;
  appendActivity(project, {
    type: 'DISPUTE_OPENED',
    actorId: actor.id,
    actorRole: actor.roleCode,
    summary: `Dispute opened: ${cleanReason}`,
    at: now
  });
  await project.save();

  const recipientId = isClient
    ? project.acceptedFreelancerId._id.toString()
    : project.clientId._id.toString();

  await createUserNotification({
    userId: recipientId,
    roleScope: isClient ? 'FREELANCER' : 'CLIENT',
    type: 'DISPUTE_OPENED',
    title: 'Project Dispute Opened',
    message: `A dispute was opened on "${project.title}". Lifecycle actions are paused pending moderation review.`,
    actionRoute: `/freelance/workspace/${project._id.toString()}`,
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    actorId: actor.id,
    idempotencyKey: `ws_dispute_open_${project._id.toString()}_${project.activityLog.length}`
  }).catch(() => {});

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'FREELANCE_PROJECT_DISPUTE_OPENED',
    resourceType: 'FreelanceProject',
    resourceId: project._id.toString(),
    metadata: { portal: 'FREELANCE', countryCode: project.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return toWorkspaceDto(project.toObject(), actor);
}

/**
 * OD-33 + Safeguard 3: Owner or country-scoped Admin resolves a DISPUTED project.
 */
export async function resolveProjectDispute(projectId, actor, input, context = {}) {
  const existing = await loadWorkspaceProject(projectId);
  assertFreelanceCountryScope(actor, existing.countryCode);

  if (existing.projectStatus !== 'IN_PROGRESS' || existing.lifecycleStage !== 'DISPUTED') {
    throw new AppError('Only DISPUTED IN_PROGRESS projects can be resolved', 400, 'NOT_DISPUTED');
  }
  if (input.version !== undefined && existing.__v !== input.version) {
    throw new AppError('Project was modified concurrently. Please refresh.', 409, 'CONFLICT_VERSION');
  }

  const cleanNote = stripHtmlToText(input.resolutionNote).slice(0, 1000);
  const now = new Date();
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const updateSet = {
        projectStatus: input.outcome,
        lifecycleStage: 'ACTIVE',
        disputeStatus: 'RESOLVED',
        disputeResolutionNote: cleanNote,
        disputeResolvedBy: actor.id,
        disputeResolvedAt: now
      };
      if (input.outcome === 'COMPLETED') {
        updateSet.completedAt = now;
      } else if (input.outcome === 'CANCELLED') {
        updateSet.closedAt = now;
        updateSet.closedReason = cleanNote;
      }

      const resolved = await FreelanceProject.findOneAndUpdate(
        {
          _id: existing._id,
          isDeleted: false,
          projectStatus: 'IN_PROGRESS',
          lifecycleStage: 'DISPUTED'
        },
        {
          $set: updateSet,
          $push: {
            activityLog: {
              type: 'DISPUTE_RESOLVED',
              actorId: actor.id,
              actorRole: actor.roleCode,
              summary: `Dispute resolved as ${input.outcome}: ${cleanNote}`,
              links: [],
              at: now
            }
          },
          $inc: { __v: 1 }
        },
        { session, new: true }
      );

      if (!resolved) {
        throw new AppError('Dispute resolution conflict. Please refresh.', 409, 'DISPUTE_CONFLICT');
      }

      if (input.outcome === 'COMPLETED') {
        await FreelancerProfile.updateOne(
          { userId: existing.acceptedFreelancerId._id, isDeleted: false },
          { $inc: { completedProjectsCount: 1 } },
          { session }
        );
        await ClientProfile.updateOne(
          { userId: existing.clientId._id, isDeleted: false },
          { $inc: { completedProjectsCount: 1 } },
          { session }
        );
      }

      await AuditLog.create(
        [
          {
            actorId: actor.id,
            actorRole: actor.roleCode,
            action: 'FREELANCE_PROJECT_DISPUTE_RESOLVED',
            resourceType: 'FreelanceProject',
            resourceId: existing._id.toString(),
            beforeSnapshot: { projectStatus: 'IN_PROGRESS', lifecycleStage: 'DISPUTED' },
            afterSnapshot: { projectStatus: input.outcome, disputeStatus: 'RESOLVED', resolutionNote: cleanNote },
            metadata: {
              portal: 'FREELANCE',
              countryCode: existing.countryCode,
              outcome: input.outcome,
              reason: cleanNote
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

  // Also trigger OwnerNotification when resolved by ADMIN (outside transaction, best-effort via createAuditLog pattern)
  if (actor.roleCode === ROLES.ADMIN) {
    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'FREELANCE_PROJECT_DISPUTE_RESOLVED',
      resourceType: 'FreelanceProject',
      resourceId: existing._id.toString(),
      beforeSnapshot: { lifecycleStage: 'DISPUTED' },
      afterSnapshot: { projectStatus: input.outcome, disputeStatus: 'RESOLVED' },
      metadata: { portal: 'FREELANCE', countryCode: existing.countryCode, outcome: input.outcome },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    }).catch(() => {});
  }

  // Notify both matched participants
  const baseKey = `ws_dispute_res_${existing._id.toString()}_${now.getTime()}`;
  await Promise.allSettled([
    createUserNotification({
      userId: existing.clientId._id.toString(),
      roleScope: 'CLIENT',
      type: 'DISPUTE_RESOLVED',
      title: 'Project Dispute Resolved',
      message: `Dispute on "${existing.title}" was resolved as ${input.outcome}.`,
      actionRoute: `/freelance/workspace/${existing._id.toString()}`,
      resourceType: 'FreelanceProject',
      resourceId: existing._id.toString(),
      actorId: actor.id,
      idempotencyKey: `${baseKey}_c`
    }),
    createUserNotification({
      userId: existing.acceptedFreelancerId._id.toString(),
      roleScope: 'FREELANCER',
      type: 'DISPUTE_RESOLVED',
      title: 'Project Dispute Resolved',
      message: `Dispute on "${existing.title}" was resolved as ${input.outcome}.`,
      actionRoute: `/freelance/workspace/${existing._id.toString()}`,
      resourceType: 'FreelanceProject',
      resourceId: existing._id.toString(),
      actorId: actor.id,
      idempotencyKey: `${baseKey}_f`
    })
  ]);

  return FreelanceProject.findById(existing._id).lean();
}

/**
 * Phase 4.7 (OD-41): Freelancer Dashboard Overview Metrics & Active Workspaces.
 */
export async function getFreelancerDashboardOverview(actor) {
  const flId = new mongoose.Types.ObjectId(actor.id);
  const [profile, proposalAgg, activeProjects, completedProjects] = await Promise.all([
    FreelancerProfile.findOne({ userId: flId, isDeleted: false })
      .select('username displayName moderationStatus isComplete isPublic completedProjectsCount ratingAverage ratingCount')
      .lean(),
    FreelanceProposal.aggregate([
      { $match: { freelancerId: flId, isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    FreelanceProject.find({
      acceptedFreelancerId: flId,
      projectStatus: 'IN_PROGRESS',
      isDeleted: false
    })
      .select('title slug projectStatus lifecycleStage deadlineAt currency budgetMin budgetMax updatedAt')
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean(),
    FreelanceProject.find({
      acceptedFreelancerId: flId,
      projectStatus: 'COMPLETED',
      isDeleted: false
    })
      .select('_id title slug completedAt')
      .sort({ completedAt: -1 })
      .limit(20)
      .lean()
  ]);

  const proposalsByStatus = { SUBMITTED: 0, SHORTLISTED: 0, ACCEPTED: 0, REJECTED: 0, WITHDRAWN: 0 };
  for (const row of proposalAgg) {
    if (row._id && Object.prototype.hasOwnProperty.call(proposalsByStatus, row._id)) {
      proposalsByStatus[row._id] = row.count;
    }
  }

  const completedIds = completedProjects.map((p) => p._id);
  const submittedReviewProjectIds =
    completedIds.length > 0
      ? await FreelanceReview.distinct('projectId', {
          projectId: { $in: completedIds },
          reviewerId: flId,
          isDeleted: false
        })
      : [];
  const reviewedSet = new Set(submittedReviewProjectIds.map((id) => id.toString()));

  return {
    profile: profile || null,
    proposals: proposalsByStatus,
    activeWorkspaces: activeProjects.map((p) => ({
      id: p._id.toString(),
      title: p.title,
      slug: p.slug,
      lifecycleStage: p.lifecycleStage || 'ACTIVE',
      deadlineAt: p.deadlineAt ?? null,
      isOverdue: Boolean(p.deadlineAt && new Date(p.deadlineAt).getTime() < Date.now())
    })),
    pendingReviews: completedProjects
      .filter((p) => !reviewedSet.has(p._id.toString()))
      .map((p) => ({ id: p._id.toString(), title: p.title, completedAt: p.completedAt }))
  };
}

/**
 * Phase 4.7 (OD-41): Client Dashboard Overview Metrics & Active Workspaces.
 */
export async function getClientDashboardOverview(actor) {
  const clientId = new mongoose.Types.ObjectId(actor.id);
  const [profile, projectAgg, activeProjects, completedProjects] = await Promise.all([
    ClientProfile.findOne({ userId: clientId, isDeleted: false })
      .select('displayName clientType companyName countryCode completedProjectsCount ratingAverage ratingCount')
      .lean(),
    FreelanceProject.aggregate([
      { $match: { clientId, isDeleted: false } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$projectStatus', count: { $sum: 1 } } }],
          pendingModeration: [{ $match: { moderationStatus: 'PENDING_REVIEW' } }, { $count: 'count' }],
          disputed: [{ $match: { lifecycleStage: 'DISPUTED' } }, { $count: 'count' }],
          pendingCompletionConfirm: [
            { $match: { projectStatus: 'IN_PROGRESS', lifecycleStage: 'COMPLETION_REQUESTED' } },
            { $count: 'count' }
          ]
        }
      }
    ]),
    FreelanceProject.find({
      clientId,
      projectStatus: 'IN_PROGRESS',
      isDeleted: false
    })
      .select('title slug projectStatus lifecycleStage deadlineAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(10)
      .lean(),
    FreelanceProject.find({
      clientId,
      projectStatus: 'COMPLETED',
      isDeleted: false
    })
      .select('_id title slug completedAt')
      .sort({ completedAt: -1 })
      .limit(20)
      .lean()
  ]);

  const agg = projectAgg[0] || {};
  const projectsByStatus = { OPEN: 0, IN_PROGRESS: 0, COMPLETED: 0, CLOSED: 0, CANCELLED: 0 };
  for (const row of agg.byStatus || []) {
    if (row._id && Object.prototype.hasOwnProperty.call(projectsByStatus, row._id)) {
      projectsByStatus[row._id] = row.count;
    }
  }

  const completedIds = completedProjects.map((p) => p._id);
  const submittedReviewProjectIds =
    completedIds.length > 0
      ? await FreelanceReview.distinct('projectId', {
          projectId: { $in: completedIds },
          reviewerId: clientId,
          isDeleted: false
        })
      : [];
  const reviewedSet = new Set(submittedReviewProjectIds.map((id) => id.toString()));

  return {
    profile: profile || null,
    projects: {
      byStatus: projectsByStatus,
      pendingModeration: agg.pendingModeration?.[0]?.count ?? 0,
      disputed: agg.disputed?.[0]?.count ?? 0,
      pendingCompletionConfirm: agg.pendingCompletionConfirm?.[0]?.count ?? 0
    },
    activeWorkspaces: activeProjects.map((p) => ({
      id: p._id.toString(),
      title: p.title,
      slug: p.slug,
      lifecycleStage: p.lifecycleStage || 'ACTIVE',
      deadlineAt: p.deadlineAt ?? null,
      isOverdue: Boolean(p.deadlineAt && new Date(p.deadlineAt).getTime() < Date.now())
    })),
    pendingReviews: completedProjects
      .filter((p) => !reviewedSet.has(p._id.toString()))
      .map((p) => ({ id: p._id.toString(), title: p.title, completedAt: p.completedAt }))
  };
}
