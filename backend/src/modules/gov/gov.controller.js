import {
  createGovPost,
  getPublicGovPostDetail,
  listAdminGovPosts,
  listPublicGovPosts,
  transitionGovPostStatus,
  updateGovPost
} from './gov.service.js';

/**
 * @param {import('express').Request} req
 * @returns {{ ipAddress: string | null, userAgent: string | null }}
 */
function getRequestContext(req) {
  return {
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get('user-agent') || null
  };
}

export async function listPublicGovPostsHandler(req, res, next) {
  try {
    const result = await listPublicGovPosts(req.query);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublicGovPostDetailHandler(req, res, next) {
  try {
    const post = await getPublicGovPostDetail(
      req.params.countryCode,
      req.params.postType,
      req.params.slug
    );
    res.status(200).json({
      success: true,
      data: { post }
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminGovPostsHandler(req, res, next) {
  try {
    const result = await listAdminGovPosts(req.query, req.user);
    res.status(200).json({
      success: true,
      data: {
        items: result.items,
        statusCounts: result.statusCounts
      },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function createGovPostHandler(req, res, next) {
  try {
    const post = await createGovPost(req.body, req.user, getRequestContext(req));
    res.status(201).json({
      success: true,
      data: { post }
    });
  } catch (err) {
    next(err);
  }
}

export async function updateGovPostHandler(req, res, next) {
  try {
    const post = await updateGovPost(req.params.id, req.body, req.user, getRequestContext(req));
    res.status(200).json({
      success: true,
      data: { post }
    });
  } catch (err) {
    next(err);
  }
}

export async function transitionGovPostStatusHandler(req, res, next) {
  try {
    const post = await transitionGovPostStatus(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { post }
    });
  } catch (err) {
    next(err);
  }
}
