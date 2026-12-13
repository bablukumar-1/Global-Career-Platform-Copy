/**
 * @fileoverview Express HTTP handlers for Phase 5.3 Career Blog & Admin CMS.
 */

import {
  changeBlogPostStatus,
  createAdminBlogPost,
  deleteAdminBlogPost,
  getPublicBlogPostBySlug,
  listAdminBlogPosts,
  listPublicBlogCategories,
  listPublicBlogPosts,
  updateAdminBlogPost
} from './blog.service.js';

function reqMeta(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null
  };
}

export async function listPublicBlogCategoriesHandler(_req, res, next) {
  try {
    const items = await listPublicBlogCategories();
    return res.json({ success: true, data: { items } });
  } catch (err) {
    return next(err);
  }
}

export async function listPublicBlogPostsHandler(req, res, next) {
  try {
    const result = await listPublicBlogPosts(req.query);
    return res.json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    return next(err);
  }
}

export async function getPublicBlogPostHandler(req, res, next) {
  try {
    const data = await getPublicBlogPostBySlug(req.params.slug);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function listAdminBlogPostsHandler(req, res, next) {
  try {
    const result = await listAdminBlogPosts(req.user, req.query);
    return res.json({ success: true, data: { items: result.items }, meta: result.meta });
  } catch (err) {
    return next(err);
  }
}

export async function createAdminBlogPostHandler(req, res, next) {
  try {
    const post = await createAdminBlogPost(req.user, req.body, reqMeta(req));
    return res.status(201).json({ success: true, data: { post } });
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminBlogPostHandler(req, res, next) {
  try {
    const post = await updateAdminBlogPost(req.user, req.params.id, req.body, reqMeta(req));
    return res.json({ success: true, data: { post } });
  } catch (err) {
    return next(err);
  }
}

export async function changeBlogPostStatusHandler(req, res, next) {
  try {
    const post = await changeBlogPostStatus(req.user, req.params.id, req.body, reqMeta(req));
    return res.json({ success: true, data: { post } });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAdminBlogPostHandler(req, res, next) {
  try {
    const result = await deleteAdminBlogPost(req.user, req.params.id, reqMeta(req));
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}
