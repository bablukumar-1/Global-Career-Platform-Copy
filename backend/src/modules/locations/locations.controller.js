import {
  createLocationNode,
  listConfiguredCountries,
  listLocationNodes,
  updateLocationNode,
  upsertCountryHierarchy
} from './locations.service.js';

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

/**
 * GET /api/v1/locations/countries
 */
export async function listCountriesHandler(_req, res, next) {
  try {
    const countries = await listConfiguredCountries();
    res.status(200).json({
      success: true,
      data: { countries }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/locations/:countryCode/nodes
 */
export async function listLocationNodesHandler(req, res, next) {
  try {
    const result = await listLocationNodes(req.params.countryCode, req.query);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/locations/:countryCode/hierarchy (OWNER only)
 */
export async function upsertCountryHierarchyHandler(req, res, next) {
  try {
    const country = await upsertCountryHierarchy(
      req.params.countryCode,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { country }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/locations/:countryCode/nodes
 */
export async function createLocationNodeHandler(req, res, next) {
  try {
    const node = await createLocationNode(
      req.params.countryCode,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(201).json({
      success: true,
      data: { node }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/v1/locations/nodes/:id
 */
export async function updateLocationNodeHandler(req, res, next) {
  try {
    const node = await updateLocationNode(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { node }
    });
  } catch (err) {
    next(err);
  }
}
