/**
 * @fileoverview Express controllers for robots.txt, XML sitemaps, and OD-07 SEO lifecycle checks.
 */

import { z } from 'zod';
import {
  getBlogSitemapXml,
  getFreelanceSitemapXml,
  getGovSitemapXml,
  getJobsSitemapXml,
  getRobotsTxt,
  getSitemapIndexXml,
  getStaticSitemapXml,
  resolveListingSeoLifecycle
} from './seo.service.js';

export const listingLifecycleQuerySchema = z.object({
  query: z.object({
    type: z.enum(['GOV_POST', 'JOB', 'FREELANCE_PROJECT', 'BLOG_POST']),
    slug: z.string().trim().min(1).max(200)
  })
});

export function robotsTxtHandler(_req, res) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(getRobotsTxt());
}

export async function sitemapIndexHandler(_req, res, next) {
  try {
    const xml = await getSitemapIndexXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function staticSitemapHandler(_req, res, next) {
  try {
    const xml = await getStaticSitemapXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function govSitemapHandler(req, res, next) {
  try {
    const xml = await getGovSitemapXml(req.params.country);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function jobsSitemapHandler(_req, res, next) {
  try {
    const xml = await getJobsSitemapXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function freelanceSitemapHandler(_req, res, next) {
  try {
    const xml = await getFreelanceSitemapXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function blogSitemapHandler(_req, res, next) {
  try {
    const xml = await getBlogSitemapXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}

export async function listingSeoLifecycleHandler(req, res, next) {
  try {
    const result = await resolveListingSeoLifecycle(req.validated?.query ?? req.query);
    res.status(result.httpStatus).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
