/**
 * @fileoverview Root-level SEO routes (`/robots.txt`, `/sitemap.xml`, `/sitemaps/*.xml`).
 */

import { Router } from 'express';
import {
  blogSitemapHandler,
  freelanceSitemapHandler,
  govSitemapHandler,
  jobsSitemapHandler,
  robotsTxtHandler,
  sitemapIndexHandler,
  staticSitemapHandler
} from './seo.controller.js';

const router = Router();

router.get('/robots.txt', robotsTxtHandler);
router.get('/sitemap.xml', sitemapIndexHandler);
router.get('/sitemaps/static.xml', staticSitemapHandler);
router.get('/sitemaps/gov-:country.xml', govSitemapHandler);
router.get('/sitemaps/jobs.xml', jobsSitemapHandler);
router.get('/sitemaps/freelance.xml', freelanceSitemapHandler);
router.get('/sitemaps/blog.xml', blogSitemapHandler);

export default router;
