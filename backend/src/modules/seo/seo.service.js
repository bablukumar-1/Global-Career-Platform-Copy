/**
 * @fileoverview Dynamic XML Sitemaps, robots.txt, and OD-07 lifecycle SEO status service.
 * Strictly excludes disabled portals (OD-13), drafts, hidden, soft-deleted, and expired records.
 */

import { env } from '../../config/env.js';
import { BlogPost } from '../../models/blogPost.model.js';
import { FreelanceProject } from '../../models/freelanceProject.model.js';
import { FreelancerProfile } from '../../models/freelancerProfile.model.js';
import { GovernmentPost } from '../../models/governmentPost.model.js';
import { Job } from '../../models/job.model.js';
import { AppError } from '../../utils/appError.js';
import { getAllPortalConfigs } from '../portals/portals.service.js';

const SITEMAP_CACHE_TTL_MS = 60 * 1000;
const sitemapCache = new Map();

/**
 * Escapes XML special characters.
 *
 * @param {string} value
 * @returns {string}
 */
function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getCached(key) {
  const entry = sitemapCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sitemapCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  sitemapCache.set(key, { value, expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS });
  return value;
}

/**
 * Clears the in-memory SEO sitemap cache.
 */
export function invalidateSeoCache() {
  sitemapCache.clear();
}

/**
 * Generates `robots.txt` disallowing private/admin/auth/API/parameterized search routes.
 *
 * @returns {string}
 */
export function getRobotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /dashboard/',
    'Disallow: /employer/',
    'Disallow: /freelancer/',
    'Disallow: /client/',
    'Disallow: /auth/',
    'Disallow: /notifications',
    'Disallow: /portal-unavailable',
    'Disallow: /api/',
    'Disallow: /search?',
    `Sitemap: ${env.publicSiteUrl}/sitemap.xml`,
    ''
  ].join('\n');
}

function renderUrlSet(entries) {
  const body = entries
    .map((e) => {
      const loc = `${env.publicSiteUrl}${e.path.startsWith('/') ? e.path : `/${e.path}`}`;
      const lastmod = e.lastmod ? `<lastmod>${escapeXml(new Date(e.lastmod).toISOString())}</lastmod>` : '';
      const changefreq = e.changefreq ? `<changefreq>${escapeXml(e.changefreq)}</changefreq>` : '';
      const priority = e.priority ? `<priority>${escapeXml(e.priority)}</priority>` : '';
      return `  <url><loc>${escapeXml(loc)}</loc>${lastmod}${changefreq}${priority}</url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

async function getEnabledPortalsSet() {
  const { items } = await getAllPortalConfigs();
  return new Set((items || []).filter((p) => p.enabled).map((p) => p.code));
}

/**
 * Generates `/sitemap.xml` Sitemap Index respecting OD-13 portal availability.
 *
 * @returns {Promise<string>}
 */
export async function getSitemapIndexXml() {
  const cached = getCached('index');
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  const sitemaps = [`${env.publicSiteUrl}/sitemaps/static.xml`];

  if (enabled.has('GOV')) {
    const countries = await GovernmentPost.distinct('countryCode', {
      isDeleted: false,
      verificationStatus: 'PUBLISHED',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
    });
    for (const c of countries.sort()) {
      if (c) {
        sitemaps.push(`${env.publicSiteUrl}/sitemaps/gov-${String(c).toLowerCase()}.xml`);
      }
    }
  }
  if (enabled.has('PRIVATE')) {
    sitemaps.push(`${env.publicSiteUrl}/sitemaps/jobs.xml`);
  }
  if (enabled.has('FREELANCE')) {
    sitemaps.push(`${env.publicSiteUrl}/sitemaps/freelance.xml`);
  }
  if (enabled.has('BLOG')) {
    sitemaps.push(`${env.publicSiteUrl}/sitemaps/blog.xml`);
  }

  const body = sitemaps
    .map((loc) => `  <sitemap><loc>${escapeXml(loc)}</loc></sitemap>`)
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
  return setCached('index', xml);
}

/**
 * Generates `/sitemaps/static.xml`.
 *
 * @returns {Promise<string>}
 */
export async function getStaticSitemapXml() {
  const cached = getCached('static');
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  const urls = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/alerts', changefreq: 'hourly', priority: '0.8' },
    { path: '/privacy', changefreq: 'monthly', priority: '0.3' },
    { path: '/terms', changefreq: 'monthly', priority: '0.3' },
    { path: '/disclaimer', changefreq: 'monthly', priority: '0.3' }
  ];

  if (enabled.has('GOV')) urls.push({ path: '/gov', changefreq: 'hourly', priority: '0.9' });
  if (enabled.has('PRIVATE')) urls.push({ path: '/jobs', changefreq: 'hourly', priority: '0.9' });
  if (enabled.has('FREELANCE')) urls.push({ path: '/freelance', changefreq: 'daily', priority: '0.9' });
  if (enabled.has('TOOLS')) {
    urls.push(
      { path: '/tools', changefreq: 'weekly', priority: '0.8' },
      { path: '/tools/ats-checker', changefreq: 'weekly', priority: '0.7' },
      { path: '/tools/age-eligibility-calculator', changefreq: 'weekly', priority: '0.7' },
      { path: '/tools/salary-calculator', changefreq: 'weekly', priority: '0.7' },
      { path: '/tools/resume-builder', changefreq: 'weekly', priority: '0.7' }
    );
  }
  if (enabled.has('BLOG')) urls.push({ path: '/blog', changefreq: 'daily', priority: '0.8' });

  return setCached('static', renderUrlSet(urls));
}

const GOV_TYPE_SEGMENTS = Object.freeze({
  JOB: 'jobs',
  RESULT: 'results',
  ADMIT_CARD: 'admit-cards',
  ANSWER_KEY: 'answer-keys',
  SCHOLARSHIP: 'scholarships',
  ADMISSION: 'admissions',
  EXAM_CALENDAR: 'exam-calendars',
  NOTIFICATION: 'notifications'
});

/**
 * Generates `/sitemaps/gov-:country.xml` (excludes disabled GOV, drafts, deleted, and expired).
 *
 * @param {string} countryParam
 * @returns {Promise<string>}
 */
export async function getGovSitemapXml(countryParam) {
  const countryCode = String(countryParam || '').trim().toUpperCase();
  const cacheKey = `gov:${countryCode}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  if (!enabled.has('GOV')) {
    return setCached(cacheKey, renderUrlSet([]));
  }

  const now = new Date();
  const posts = await GovernmentPost.find({
    countryCode,
    isDeleted: false,
    verificationStatus: 'PUBLISHED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .select('slug postType updatedAt publishedAt')
    .sort({ publishedAt: -1 })
    .limit(5000)
    .lean();

  const urls = posts.map((p) => ({
    path: `/gov/${countryCode.toLowerCase()}/${GOV_TYPE_SEGMENTS[p.postType] || 'jobs'}/${p.slug}`,
    lastmod: p.updatedAt || p.publishedAt,
    changefreq: 'daily',
    priority: '0.8'
  }));

  return setCached(cacheKey, renderUrlSet(urls));
}

/**
 * Generates `/sitemaps/jobs.xml` (excludes disabled PRIVATE, drafts, deleted, and expired).
 *
 * @returns {Promise<string>}
 */
export async function getJobsSitemapXml() {
  const cached = getCached('jobs');
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  if (!enabled.has('PRIVATE')) {
    return setCached('jobs', renderUrlSet([]));
  }

  const now = new Date();
  const jobs = await Job.find({
    isDeleted: false,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
  })
    .select('slug updatedAt publishedAt')
    .sort({ publishedAt: -1 })
    .limit(5000)
    .lean();

  const urls = jobs.map((j) => ({
    path: `/jobs/${j.slug}`,
    lastmod: j.updatedAt || j.publishedAt,
    changefreq: 'daily',
    priority: '0.8'
  }));

  return setCached('jobs', renderUrlSet(urls));
}

/**
 * Generates `/sitemaps/freelance.xml` (approved public profiles and open approved projects).
 *
 * @returns {Promise<string>}
 */
export async function getFreelanceSitemapXml() {
  const cached = getCached('freelance');
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  if (!enabled.has('FREELANCE')) {
    return setCached('freelance', renderUrlSet([]));
  }

  const [profiles, projects] = await Promise.all([
    FreelancerProfile.find({
      isDeleted: false,
      moderationStatus: 'APPROVED',
      isPublic: true,
      isComplete: true
    })
      .select('username updatedAt')
      .sort({ updatedAt: -1 })
      .limit(2500)
      .lean(),
    FreelanceProject.find({
      isDeleted: false,
      moderationStatus: 'APPROVED',
      projectStatus: 'OPEN'
    })
      .select('slug updatedAt publishedAt')
      .sort({ publishedAt: -1 })
      .limit(2500)
      .lean()
  ]);

  const urls = [
    ...profiles.map((p) => ({
      path: `/freelance/freelancers/${p.username}`,
      lastmod: p.updatedAt,
      changefreq: 'weekly',
      priority: '0.7'
    })),
    ...projects.map((p) => ({
      path: `/freelance/projects/${p.slug}`,
      lastmod: p.updatedAt || p.publishedAt,
      changefreq: 'daily',
      priority: '0.7'
    }))
  ];

  return setCached('freelance', renderUrlSet(urls));
}

/**
 * Generates `/sitemaps/blog.xml` (published non-deleted articles).
 *
 * @returns {Promise<string>}
 */
export async function getBlogSitemapXml() {
  const cached = getCached('blog');
  if (cached) return cached;

  const enabled = await getEnabledPortalsSet();
  if (!enabled.has('BLOG')) {
    return setCached('blog', renderUrlSet([]));
  }

  const posts = await BlogPost.find({
    isDeleted: false,
    status: 'PUBLISHED'
  })
    .select('slug updatedAt publishedAt')
    .sort({ publishedAt: -1 })
    .limit(5000)
    .lean();

  const urls = posts.map((p) => ({
    path: `/blog/${p.slug}`,
    lastmod: p.updatedAt || p.publishedAt,
    changefreq: 'weekly',
    priority: '0.7'
  }));

  return setCached('blog', renderUrlSet(urls));
}

/**
 * Resolves OD-07 listing SEO lifecycle status:
 * - Permanently removed (`isDeleted: true` or `ARCHIVED`) -> throws `410 GONE` (without exposing content).
 * - Temporarily closed/expired -> returns `{ httpStatus: 200, indexable: false, lifecycleState: 'EXPIRED_OR_CLOSED' }`.
 * - Active published -> returns `{ httpStatus: 200, indexable: true, lifecycleState: 'ACTIVE' }`.
 * - Non-existent, draft, or `HIDDEN` -> throws `404 NOT_FOUND` (never exposes hidden/draft content).
 *
 * @param {{ type: 'GOV_POST' | 'JOB' | 'FREELANCE_PROJECT' | 'BLOG_POST', slug: string }} params
 * @returns {Promise<{ httpStatus: number, indexable: boolean, lifecycleState: string }>}
 */
export async function resolveListingSeoLifecycle({ type, slug }) {
  const now = new Date();

  if (type === 'GOV_POST') {
    const doc = await GovernmentPost.findOne({ slug })
      .select('isDeleted verificationStatus expiresAt')
      .lean();
    if (!doc) throw new AppError('Listing not found', 404, 'NOT_FOUND');
    if (doc.isDeleted) throw new AppError('Listing permanently removed', 410, 'GONE');
    if (doc.verificationStatus === 'EXPIRED' || (doc.verificationStatus === 'PUBLISHED' && doc.expiresAt && doc.expiresAt <= now)) {
      return { httpStatus: 200, indexable: false, lifecycleState: 'EXPIRED_OR_CLOSED' };
    }
    if (doc.verificationStatus !== 'PUBLISHED') throw new AppError('Listing not found', 404, 'NOT_FOUND');
    return { httpStatus: 200, indexable: true, lifecycleState: 'ACTIVE' };
  }

  if (type === 'JOB') {
    const doc = await Job.findOne({ slug })
      .select('isDeleted publicationStatus verificationStatus expiresAt')
      .lean();
    if (!doc) throw new AppError('Listing not found', 404, 'NOT_FOUND');
    if (doc.isDeleted || doc.publicationStatus === 'ARCHIVED') {
      throw new AppError('Listing permanently removed', 410, 'GONE');
    }
    if (
      doc.publicationStatus === 'EXPIRED' ||
      doc.publicationStatus === 'CLOSED' ||
      (doc.publicationStatus === 'PUBLISHED' && doc.expiresAt && doc.expiresAt <= now)
    ) {
      return { httpStatus: 200, indexable: false, lifecycleState: 'EXPIRED_OR_CLOSED' };
    }
    if (doc.publicationStatus !== 'PUBLISHED' || doc.verificationStatus !== 'VERIFIED') {
      throw new AppError('Listing not found', 404, 'NOT_FOUND');
    }
    return { httpStatus: 200, indexable: true, lifecycleState: 'ACTIVE' };
  }

  if (type === 'FREELANCE_PROJECT') {
    const doc = await FreelanceProject.findOne({ slug })
      .select('isDeleted moderationStatus projectStatus expiresAt')
      .lean();
    if (!doc || doc.moderationStatus === 'HIDDEN') throw new AppError('Listing not found', 404, 'NOT_FOUND');
    if (doc.isDeleted) throw new AppError('Listing permanently removed', 410, 'GONE');
    if (doc.moderationStatus !== 'APPROVED') throw new AppError('Listing not found', 404, 'NOT_FOUND');
    if (
      doc.projectStatus === 'CLOSED' ||
      doc.projectStatus === 'CANCELLED' ||
      doc.projectStatus === 'COMPLETED' ||
      (doc.expiresAt && doc.expiresAt <= now)
    ) {
      return { httpStatus: 200, indexable: false, lifecycleState: 'EXPIRED_OR_CLOSED' };
    }
    return { httpStatus: 200, indexable: true, lifecycleState: 'ACTIVE' };
  }

  const doc = await BlogPost.findOne({ slug }).select('isDeleted status').lean();
  if (!doc) throw new AppError('Listing not found', 404, 'NOT_FOUND');
  if (doc.isDeleted || doc.status === 'ARCHIVED') {
    throw new AppError('Listing permanently removed', 410, 'GONE');
  }
  if (doc.status !== 'PUBLISHED') throw new AppError('Listing not found', 404, 'NOT_FOUND');
  return { httpStatus: 200, indexable: true, lifecycleState: 'ACTIVE' };
}
