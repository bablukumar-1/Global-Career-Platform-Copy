import {
  applyInternalJob,
  archiveEmployerJob,
  autocompleteJobs,
  createEmployerJob,
  getAdminJobDetail,
  getEmployerApplicantDetail,
  getEmployerOverview,
  getOwnEmployerProfile,
  getPublicJobDetail,
  getRecommendedJobs,
  getSeekerProfile,
  likePrivateJob,
  listAdminEmployers,
  listAdminJobs,
  listEmployerApplicants,
  listEmployerJobs,
  listMyApplications,
  listMyLikedJobs,
  listPublicJobs,
  recordJobApplyClick,
  transitionAdminJob,
  unlikePrivateJob,
  updateEmployerApplicantStatus,
  updateEmployerJob,
  upsertEmployerProfile,
  upsertSeekerProfile,
  verifyAdminEmployer
} from './jobs.service.js';

function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

export async function listPublicJobsHandler(req, res, next) {
  try {
    const result = await listPublicJobs(req.query);
    res.status(200).json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getPublicJobDetailHandler(req, res, next) {
  try {
    const job = await getPublicJobDetail(req.params.slug);
    res.status(200).json({ success: true, data: { job } });
  } catch (err) {
    next(err);
  }
}

export async function recordJobApplyClickHandler(req, res, next) {
  try {
    const result = await recordJobApplyClick(req.params.slug, req.user?.id ?? null);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function applyInternalJobHandler(req, res, next) {
  try {
    const application = await applyInternalJob(
      req.params.slug,
      req.user,
      req.body,
      getRequestContext(req)
    );
    res.status(201).json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
}

export async function listEmployerApplicantsHandler(req, res, next) {
  try {
    const result = await listEmployerApplicants(req.user.id, req.query);
    res.status(200).json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getEmployerApplicantDetailHandler(req, res, next) {
  try {
    const detail = await getEmployerApplicantDetail(req.user.id, req.params.applicationId);
    res.status(200).json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
}

export async function updateEmployerApplicantStatusHandler(req, res, next) {
  try {
    const application = await updateEmployerApplicantStatus(
      req.user.id,
      req.params.applicationId,
      req.body,
      getRequestContext(req)
    );
    res.status(200).json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
}

export async function listMyApplicationsHandler(req, res, next) {
  try {
    const result = await listMyApplications(req.user.id, req.query);
    res.status(200).json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getSeekerProfileHandler(req, res, next) {
  try {
    const profile = await getSeekerProfile(req.user.id);
    res.status(200).json({ success: true, data: { profile } });
  } catch (err) {
    next(err);
  }
}

export async function upsertSeekerProfileHandler(req, res, next) {
  try {
    const profile = await upsertSeekerProfile(req.user.id, req.body);
    res.status(200).json({ success: true, data: { profile } });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendedJobsHandler(req, res, next) {
  try {
    const result = await getRecommendedJobs(req.user.id, req.query);
    res.status(200).json({
      success: true,
      data: { profileComplete: result.profileComplete, items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function getEmployerProfileHandler(req, res, next) {
  try {
    const employer = await getOwnEmployerProfile(req.user.id);
    res.status(200).json({ success: true, data: { employer } });
  } catch (err) {
    next(err);
  }
}

export async function upsertEmployerProfileHandler(req, res, next) {
  try {
    const employer = await upsertEmployerProfile(req.user.id, req.body, getRequestContext(req));
    res.status(200).json({ success: true, data: { employer } });
  } catch (err) {
    next(err);
  }
}

export async function getEmployerOverviewHandler(req, res, next) {
  try {
    const overview = await getEmployerOverview(req.user.id);
    res.status(200).json({ success: true, data: { overview } });
  } catch (err) {
    next(err);
  }
}

export async function listEmployerJobsHandler(req, res, next) {
  try {
    const result = await listEmployerJobs(req.user.id, req.query);
    res.status(200).json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createEmployerJobHandler(req, res, next) {
  try {
    const job = await createEmployerJob(req.user.id, req.body, getRequestContext(req));
    res.status(201).json({ success: true, data: { job } });
  } catch (err) {
    next(err);
  }
}

export async function updateEmployerJobHandler(req, res, next) {
  try {
    const job = await updateEmployerJob(
      req.user.id,
      req.params.id,
      req.body,
      getRequestContext(req)
    );
    res.status(200).json({ success: true, data: { job } });
  } catch (err) {
    next(err);
  }
}

export async function archiveEmployerJobHandler(req, res, next) {
  try {
    const job = await archiveEmployerJob(req.user.id, req.params.id, getRequestContext(req));
    res.status(200).json({ success: true, data: { job } });
  } catch (err) {
    next(err);
  }
}

export async function listAdminJobsHandler(req, res, next) {
  try {
    const result = await listAdminJobs(req.query, req.user);
    res.status(200).json({
      success: true,
      data: { items: result.items, statusCounts: result.statusCounts },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminJobDetailHandler(req, res, next) {
  try {
    const detail = await getAdminJobDetail(req.params.id, req.user);
    res.status(200).json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
}

export async function transitionAdminJobHandler(req, res, next) {
  try {
    const job = await transitionAdminJob(req.params.id, req.body, req.user, getRequestContext(req));
    res.status(200).json({ success: true, data: { job } });
  } catch (err) {
    next(err);
  }
}

export async function autocompleteJobsHandler(req, res, next) {
  try {
    const items = await autocompleteJobs(req.query);
    res.status(200).json({ success: true, data: { items } });
  } catch (err) {
    next(err);
  }
}

export async function likeJobHandler(req, res, next) {
  try {
    const data = await likePrivateJob(req.user.id, req.params.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function unlikeJobHandler(req, res, next) {
  try {
    const data = await unlikePrivateJob(req.user.id, req.params.id);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listMyLikedJobsHandler(req, res, next) {
  try {
    const data = await listMyLikedJobs(req.user.id, req.query.page, req.query.limit);
    res.status(200).json({ success: true, data: { items: data.items, likedJobIds: data.likedJobIds }, meta: data.meta });
  } catch (err) {
    next(err);
  }
}

export async function listAdminEmployersHandler(req, res, next) {
  try {
    const data = await listAdminEmployers(req.query, req.user);
    res.status(200).json({ success: true, data: { items: data.items }, meta: data.meta });
  } catch (err) {
    next(err);
  }
}

export async function verifyAdminEmployerHandler(req, res, next) {
  try {
    const employer = await verifyAdminEmployer(req.params.employerId, req.body, req.user, getRequestContext(req));
    res.status(200).json({ success: true, data: { employer } });
  } catch (err) {
    next(err);
  }
}
