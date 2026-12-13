/**
 * @fileoverview Service layer for Phase 5.3 Career Blog & Admin CMS (OD-43, OD-44, OD-13, OD-23).
 */

import crypto from 'node:crypto';
import { BlogPost } from '../../models/blogPost.model.js';
import { Category } from '../../models/category.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { AppError } from '../../utils/appError.js';
import { sanitizeJobHtml, stripHtmlToText } from '../../utils/htmlSanitizer.js';
import { createAuditLog } from '../audit/audit.service.js';
import { getAllPortalConfigs, getPortalAvailability } from '../portals/portals.service.js';
import { ROLES } from '../rbac/rbac.constants.js';

function assertCountryScope(actor, countryCode) {
  if (actor.roleCode === ROLES.OWNER) return;
  const scoped = actor.delegatedScope?.countries || [];
  if (scoped.length > 0 && countryCode && !scoped.includes(countryCode)) {
    throw new AppError('You do not have permission for this country scope', 403, 'COUNTRY_SCOPE_DENIED');
  }
  if (scoped.length > 0 && !countryCode) {
    throw new AppError('Country-scoped Admins must assign an allowed countryCode', 403, 'COUNTRY_SCOPE_DENIED');
  }
}

function slugifyTitle(title) {
  const base = String(title || 'article')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
  return `${base || 'article'}-${crypto.randomBytes(3).toString('hex')}`;
}

async function assertBlogCategory(categoryId) {
  const cat = await Category.findOne({
    _id: categoryId,
    isDeleted: false,
    isActive: true,
    portalScope: 'BLOG'
  }).lean();
  if (!cat) {
    throw new AppError('Valid active BLOG category is required', 400, 'INVALID_BLOG_CATEGORY');
  }
  return cat;
}

/**
 * OD-44: Atomically promotes due SCHEDULED blog posts to PUBLISHED.
 */
export async function promoteDueScheduledPosts() {
  const now = new Date();
  await BlogPost.updateMany(
    { status: 'SCHEDULED', scheduledFor: { $lte: now }, isDeleted: false },
    { $set: { status: 'PUBLISHED', publishedAt: now }, $inc: { __v: 1 } }
  );
}

/**
 * Public blog categories (portalScope: 'BLOG').
 */
export async function listPublicBlogCategories() {
  return Category.find({ portalScope: 'BLOG', isActive: true, isDeleted: false })
    .select('name slug')
    .sort({ name: 1 })
    .lean();
}

/**
 * Public blog listing with lazy scheduled promotion, filters, and pagination.
 */
export async function listPublicBlogPosts(query = {}) {
  await promoteDueScheduledPosts();

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(30, Math.max(1, Number(query.limit) || 12));
  const filter = { status: 'PUBLISHED', isDeleted: false };

  if (query.countryCode) filter.countryCode = query.countryCode;
  if (query.relatedPortal) filter.relatedPortal = query.relatedPortal;
  if (query.tag) filter.tags = query.tag;
  if (query.categorySlug) {
    const cat = await Category.findOne({ slug: query.categorySlug, portalScope: 'BLOG', isDeleted: false }).lean();
    if (!cat) {
      return { items: [], meta: { page, limit, total: 0, totalPages: 1 } };
    }
    filter.categoryId = cat._id;
  }
  if (query.q) {
    const regex = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { excerpt: regex }, { tags: regex }];
  }

  const [items, total] = await Promise.all([
    BlogPost.find(filter)
      .select('title slug excerpt coverImageUrl categoryId tags countryCode relatedPortal publishedAt viewCount authorId')
      .populate('categoryId', 'name slug')
      .populate('authorId', 'fullName')
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    BlogPost.countDocuments(filter)
  ]);

  return {
    items: items.map((p) => ({
      id: p._id.toString(),
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt,
      coverImageUrl: p.coverImageUrl ?? null,
      category: p.categoryId ? { id: p.categoryId._id.toString(), name: p.categoryId.name, slug: p.categoryId.slug } : null,
      tags: p.tags || [],
      countryCode: p.countryCode ?? null,
      relatedPortal: p.relatedPortal,
      authorName: p.authorId?.fullName || 'Editorial Team',
      publishedAt: p.publishedAt,
      viewCount: p.viewCount || 0
    })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Public blog post detail with atomic viewCount increment and related enabled listings.
 */
export async function getPublicBlogPostBySlug(slug) {
  await promoteDueScheduledPosts();

  const post = await BlogPost.findOneAndUpdate(
    { slug: slug.toLowerCase(), status: 'PUBLISHED', isDeleted: false },
    { $inc: { viewCount: 1 } },
    { new: true }
  )
    .populate('categoryId', 'name slug')
    .populate('authorId', 'fullName')
    .lean();

  if (!post) {
    throw new AppError('Blog article not found', 404, 'BLOG_POST_NOT_FOUND');
  }

  const { portals } = await getAllPortalConfigs();
  const now = new Date();
  const relatedListings = [];

  if (portals.GOV?.enabled && (post.relatedPortal === 'GOV' || post.relatedPortal === 'GENERAL')) {
    const govFilter = {
      isDeleted: false,
      verificationStatus: 'PUBLISHED',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      ...(post.countryCode ? { countryCode: post.countryCode } : {})
    };
    const govs = await GovernmentPost.find(govFilter)
      .select('title slug postType countryCode publishedAt')
      .sort({ publishedAt: -1 })
      .limit(3)
      .lean();
    for (const g of govs) {
      relatedListings.push({
        portal: 'GOV',
        title: g.title,
        route: `/gov/${g.countryCode.toLowerCase()}/jobs/${g.slug}`
      });
    }
  }

  if (portals.PRIVATE?.enabled && (post.relatedPortal === 'PRIVATE' || post.relatedPortal === 'GENERAL')) {
    const jobFilter = {
      isDeleted: false,
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'VERIFIED',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      ...(post.countryCode ? { countryCode: post.countryCode } : {})
    };
    const jobs = await Job.find(jobFilter)
      .select('title slug companyName publishedAt')
      .sort({ publishedAt: -1 })
      .limit(3)
      .lean();
    for (const j of jobs) {
      relatedListings.push({
        portal: 'PRIVATE',
        title: `${j.title} — ${j.companyName}`,
        route: `/jobs/detail/${j.slug}`
      });
    }
  }

  return {
    post: {
      id: post._id.toString(),
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      contentHtml: post.contentHtml,
      coverImageUrl: post.coverImageUrl ?? null,
      category: post.categoryId
        ? { id: post.categoryId._id.toString(), name: post.categoryId.name, slug: post.categoryId.slug }
        : null,
      tags: post.tags || [],
      countryCode: post.countryCode ?? null,
      relatedPortal: post.relatedPortal,
      authorName: post.authorId?.fullName || 'Editorial Team',
      seoTitle: post.seoTitle ?? null,
      seoDescription: post.seoDescription ?? null,
      publishedAt: post.publishedAt,
      viewCount: post.viewCount || 0
    },
    relatedListings
  };
}

/**
 * Admin/Owner CMS: List blog posts with country scope.
 */
export async function listAdminBlogPosts(actor, query = {}) {
  await promoteDueScheduledPosts();

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const filter = { isDeleted: false };

  if (query.status) filter.status = query.status;
  if (query.q) {
    const regex = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { slug: regex }, { tags: regex }];
  }

  const scopedCountries = actor.roleCode === ROLES.OWNER ? [] : actor.delegatedScope?.countries || [];
  if (query.countryCode) {
    assertCountryScope(actor, query.countryCode);
    filter.countryCode = query.countryCode;
  } else if (scopedCountries.length > 0) {
    filter.countryCode = { $in: scopedCountries };
  }

  const [items, total] = await Promise.all([
    BlogPost.find(filter)
      .populate('categoryId', 'name slug')
      .populate('authorId', 'fullName')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    BlogPost.countDocuments(filter)
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

/**
 * Admin/Owner CMS: Create DRAFT blog post (requires blog:write).
 */
export async function createAdminBlogPost(actor, input, context = {}) {
  assertCountryScope(actor, input.countryCode);
  await assertBlogCategory(input.categoryId);

  const sanitizedHtml = sanitizeJobHtml(input.contentHtml);
  if (stripHtmlToText(sanitizedHtml).length < 20) {
    throw new AppError('Article content must contain meaningful text after sanitization', 400, 'VALIDATION_ERROR');
  }

  const slug = input.slug || slugifyTitle(input.title);
  const created = await BlogPost.create({
    title: input.title,
    slug,
    excerpt: input.excerpt,
    contentHtml: sanitizedHtml,
    coverImageUrl: input.coverImageUrl ?? null,
    authorId: actor.id,
    categoryId: input.categoryId,
    tags: input.tags || [],
    countryCode: input.countryCode ?? null,
    relatedPortal: input.relatedPortal || 'GENERAL',
    seoTitle: input.seoTitle ?? null,
    seoDescription: input.seoDescription ?? null,
    status: 'DRAFT'
  });

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'BLOG_POST_CREATED',
    resourceType: 'BlogPost',
    resourceId: created._id.toString(),
    metadata: { portal: 'BLOG', countryCode: created.countryCode, status: created.status },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return created.toObject();
}

/**
 * Admin/Owner CMS: Update blog post content (requires blog:write).
 */
export async function updateAdminBlogPost(actor, postId, input, context = {}) {
  const doc = await BlogPost.findOne({ _id: postId, isDeleted: false });
  if (!doc) throw new AppError('Blog post not found', 404, 'BLOG_POST_NOT_FOUND');

  assertCountryScope(actor, doc.countryCode);
  assertCountryScope(actor, input.countryCode);
  await assertBlogCategory(input.categoryId);

  if (input.version !== undefined && doc.__v !== input.version) {
    throw new AppError('Blog post was modified concurrently', 409, 'CONFLICT_VERSION');
  }

  const sanitizedHtml = sanitizeJobHtml(input.contentHtml);
  if (stripHtmlToText(sanitizedHtml).length < 20) {
    throw new AppError('Article content must contain meaningful text after sanitization', 400, 'VALIDATION_ERROR');
  }

  doc.title = input.title;
  if (input.slug) doc.slug = input.slug;
  doc.excerpt = input.excerpt;
  doc.contentHtml = sanitizedHtml;
  doc.coverImageUrl = input.coverImageUrl ?? null;
  doc.categoryId = input.categoryId;
  doc.tags = input.tags || [];
  doc.countryCode = input.countryCode ?? null;
  doc.relatedPortal = input.relatedPortal || 'GENERAL';
  doc.seoTitle = input.seoTitle ?? null;
  doc.seoDescription = input.seoDescription ?? null;
  await doc.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'BLOG_POST_UPDATED',
    resourceType: 'BlogPost',
    resourceId: doc._id.toString(),
    metadata: { portal: 'BLOG', countryCode: doc.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return doc.toObject();
}

/**
 * OD-43 + OD-44 + OD-13: Publish, Schedule, Archive, or Unpublish a blog post (requires blog:publish).
 */
export async function changeBlogPostStatus(actor, postId, input, context = {}) {
  const doc = await BlogPost.findOne({ _id: postId, isDeleted: false });
  if (!doc) throw new AppError('Blog post not found', 404, 'BLOG_POST_NOT_FOUND');
  assertCountryScope(actor, doc.countryCode);

  if (input.version !== undefined && doc.__v !== input.version) {
    throw new AppError('Blog post was modified concurrently', 409, 'CONFLICT_VERSION');
  }

  if (input.action === 'PUBLISH' || input.action === 'SCHEDULE') {
    const blogPortal = await getPortalAvailability('BLOG');
    if (!blogPortal.enabled) {
      throw new AppError(
        blogPortal.maintenanceMessage || 'Cannot publish or schedule while BLOG portal is disabled (OD-13).',
        503,
        'PORTAL_DISABLED'
      );
    }
  }

  const prevStatus = doc.status;
  const now = new Date();
  let auditAction = 'BLOG_POST_UPDATED';

  if (input.action === 'PUBLISH') {
    doc.status = 'PUBLISHED';
    doc.publishedAt = doc.publishedAt || now;
    doc.scheduledFor = null;
    auditAction = 'BLOG_POST_PUBLISHED';
  } else if (input.action === 'SCHEDULE') {
    if (!input.scheduledFor || Number.isNaN(input.scheduledFor.getTime()) || input.scheduledFor <= now) {
      throw new AppError('scheduledFor must be a valid future date/time', 400, 'INVALID_SCHEDULE_DATE');
    }
    doc.status = 'SCHEDULED';
    doc.scheduledFor = input.scheduledFor;
    auditAction = 'BLOG_POST_SCHEDULED';
  } else if (input.action === 'ARCHIVE') {
    doc.status = 'ARCHIVED';
    auditAction = 'BLOG_POST_ARCHIVED';
  } else if (input.action === 'UNPUBLISH') {
    doc.status = 'DRAFT';
    doc.scheduledFor = null;
  }

  doc.moderatedBy = actor.id;
  await doc.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: auditAction,
    resourceType: 'BlogPost',
    resourceId: doc._id.toString(),
    beforeSnapshot: { status: prevStatus },
    afterSnapshot: { status: doc.status, scheduledFor: doc.scheduledFor },
    metadata: { portal: 'BLOG', countryCode: doc.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return doc.toObject();
}

/**
 * Admin/Owner CMS: Soft-delete blog post (requires blog:delete).
 */
export async function deleteAdminBlogPost(actor, postId, context = {}) {
  const doc = await BlogPost.findOne({ _id: postId, isDeleted: false });
  if (!doc) throw new AppError('Blog post not found', 404, 'BLOG_POST_NOT_FOUND');
  assertCountryScope(actor, doc.countryCode);

  doc.isDeleted = true;
  doc.deletedAt = new Date();
  await doc.save();

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'BLOG_POST_DELETED',
    resourceType: 'BlogPost',
    resourceId: doc._id.toString(),
    metadata: { portal: 'BLOG', countryCode: doc.countryCode },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return { deleted: true, id: doc._id.toString() };
}
