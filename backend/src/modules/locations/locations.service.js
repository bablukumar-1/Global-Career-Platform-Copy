import mongoose from 'mongoose';
import { Location } from '../../models/location.model.js';
import { Setting } from '../../models/setting.model.js';
import { AppError } from '../../utils/appError.js';
import { slugify } from '../../utils/slugify.js';
import { createAuditLog } from '../audit/audit.service.js';

export const LOCATION_HIERARCHIES_KEY = 'location_hierarchies';

/**
 * Default extensible country hierarchy definitions matching GLOBAL_LOCATION_ARCHITECTURE.md.
 * Used as fallback if not yet seeded in `settings`.
 */
export const DEFAULT_COUNTRY_HIERARCHIES = Object.freeze({
  IN: {
    countryName: 'India',
    levels: [
      { depth: 1, key: 'state', label: 'State / UT' },
      { depth: 2, key: 'district', label: 'District' },
      { depth: 3, key: 'city', label: 'City / Town' },
      { depth: 4, key: 'locality', label: 'Locality' }
    ]
  },
  US: {
    countryName: 'United States',
    levels: [
      { depth: 1, key: 'state', label: 'State' },
      { depth: 2, key: 'county', label: 'County' },
      { depth: 3, key: 'city', label: 'City / Town' },
      { depth: 4, key: 'locality', label: 'Locality' }
    ]
  },
  AE: {
    countryName: 'United Arab Emirates',
    levels: [
      { depth: 1, key: 'emirate', label: 'Emirate' },
      { depth: 2, key: 'city', label: 'City' },
      { depth: 3, key: 'area', label: 'Area' }
    ]
  },
  GB: {
    countryName: 'United Kingdom',
    levels: [
      { depth: 1, key: 'region', label: 'Region' },
      { depth: 2, key: 'county', label: 'County' },
      { depth: 3, key: 'town_city', label: 'Town / City' },
      { depth: 4, key: 'locality', label: 'Locality' }
    ]
  },
  RU: {
    countryName: 'Russia',
    levels: [
      { depth: 1, key: 'federal_district', label: 'Federal District' },
      { depth: 2, key: 'region', label: 'Federal Subject / Region' },
      { depth: 3, key: 'city', label: 'City / Town' },
      { depth: 4, key: 'locality', label: 'Locality' }
    ]
  }
});

/**
 * Loads the country hierarchy map from `settings` (or default fallback).
 *
 * @returns {Promise<Record<string, { countryName: string, levels: Array<{ depth: number, key: string, label: string }> }>>}
 */
export async function getHierarchiesMap() {
  const doc = await Setting.findOne({ key: LOCATION_HIERARCHIES_KEY }).lean();
  if (doc && doc.value && typeof doc.value === 'object') {
    return doc.value;
  }
  return { ...DEFAULT_COUNTRY_HIERARCHIES };
}

/**
 * Lists all configured countries and their extensible location hierarchy levels.
 *
 * @returns {Promise<Array<{ countryCode: string, countryName: string, levels: Array<{ depth: number, key: string, label: string }> }>>}
 */
export async function listConfiguredCountries() {
  const map = await getHierarchiesMap();
  return Object.entries(map).map(([countryCode, config]) => ({
    countryCode,
    countryName: config.countryName,
    levels: config.levels
  }));
}

/**
 * Defines or updates a country's configurable location hierarchy in `settings` (OWNER only).
 *
 * @param {string} countryCode
 * @param {{ countryName: string, levels: Array<{ depth: number, key: string, label: string }> }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function upsertCountryHierarchy(countryCode, input, actor, context = {}) {
  const code = countryCode.toUpperCase();
  const sortedLevels = [...input.levels].sort((a, b) => a.depth - b.depth);
  for (let i = 0; i < sortedLevels.length; i += 1) {
    if (sortedLevels[i].depth !== i + 1) {
      throw new AppError(
        'Hierarchy levels must have sequential depths starting at 1',
        400,
        'INVALID_HIERARCHY_DEPTHS'
      );
    }
  }

  const dbSession = await mongoose.startSession();
  let updatedMap;

  try {
    await dbSession.withTransaction(async () => {
      const existing = await Setting.findOne({ key: LOCATION_HIERARCHIES_KEY }).session(dbSession);
      const currentMap = existing?.value ? { ...existing.value } : { ...DEFAULT_COUNTRY_HIERARCHIES };

      currentMap[code] = {
        countryName: input.countryName,
        levels: sortedLevels
      };

      if (existing) {
        existing.value = currentMap;
        existing.updatedBy = actor.id;
        existing.markModified('value');
        await existing.save({ session: dbSession });
      } else {
        await Setting.create(
          [
            {
              key: LOCATION_HIERARCHIES_KEY,
              value: currentMap,
              description: 'Configurable per-country location hierarchies',
              isPublic: true,
              updatedBy: actor.id
            }
          ],
          { session: dbSession }
        );
      }

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: 'COUNTRY_HIERARCHY_UPDATED',
        resourceType: 'Setting',
        resourceId: code,
        afterSnapshot: currentMap[code],
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedMap = currentMap[code];
    });
  } finally {
    await dbSession.endSession();
  }

  return { countryCode: code, ...updatedMap };
}

/**
 * Queries location nodes for a country with parent, levelKey, depth, search, and pagination.
 *
 * @param {string} countryCode
 * @param {{
 *   parentId?: string,
 *   levelKey?: string,
 *   depth?: number,
 *   q?: string,
 *   includeInactive?: boolean,
 *   page?: number,
 *   limit?: number
 * }} filters
 */
export async function listLocationNodes(countryCode, filters = {}) {
  const code = countryCode.toUpperCase();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
  const skip = (page - 1) * limit;

  const query = {
    countryCode: code,
    isDeleted: false
  };

  if (!filters.includeInactive) {
    query.isActive = true;
  }

  if (filters.parentId === 'null') {
    query.parentId = null;
  } else if (filters.parentId) {
    query.parentId = filters.parentId;
  }

  if (filters.levelKey) {
    query.levelKey = filters.levelKey.toLowerCase();
  }

  if (filters.depth !== undefined) {
    query.levelDepth = Number(filters.depth);
  }

  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.name = { $regex: escaped, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    Location.find(query).sort({ levelDepth: 1, name: 1 }).skip(skip).limit(limit).lean(),
    Location.countDocuments(query)
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

/**
 * Creates a location node while validating against the country's configured hierarchy
 * and verifying parent-child depth consistency.
 *
 * @param {string} countryCode
 * @param {{
 *   name: string,
 *   levelKey: string,
 *   levelDepth: number,
 *   parentId?: string | null,
 *   code?: string | null,
 *   isActive?: boolean
 * }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function createLocationNode(countryCode, input, actor, context = {}) {
  const code = countryCode.toUpperCase();
  const hierarchies = await getHierarchiesMap();
  const countryConfig = hierarchies[code];

  if (!countryConfig) {
    throw new AppError(`Country ${code} is not configured`, 400, 'COUNTRY_NOT_CONFIGURED');
  }

  const expectedLevel = countryConfig.levels.find(
    (lvl) => lvl.depth === input.levelDepth && lvl.key === input.levelKey
  );
  if (!expectedLevel) {
    throw new AppError(
      `Invalid levelKey '${input.levelKey}' at depth ${input.levelDepth} for ${code}`,
      400,
      'INVALID_LOCATION_LEVEL'
    );
  }

  let parentDoc = null;
  let ancestorIds = [];

  if (input.levelDepth === 1) {
    if (input.parentId) {
      throw new AppError('Depth 1 location nodes cannot have a parentId', 400, 'INVALID_PARENT');
    }
  } else {
    if (!input.parentId) {
      throw new AppError(
        `Depth ${input.levelDepth} location nodes require a parentId`,
        400,
        'PARENT_REQUIRED'
      );
    }
    parentDoc = await Location.findOne({ _id: input.parentId, isDeleted: false }).lean();
    if (!parentDoc) {
      throw new AppError('Parent location node not found', 404, 'PARENT_NOT_FOUND');
    }
    if (parentDoc.countryCode !== code) {
      throw new AppError(
        'Parent location node belongs to a different country',
        400,
        'CROSS_COUNTRY_PARENT'
      );
    }
    if (parentDoc.levelDepth !== input.levelDepth - 1) {
      throw new AppError(
        `Parent node must be at depth ${input.levelDepth - 1}`,
        400,
        'INVALID_PARENT_DEPTH'
      );
    }
    ancestorIds = [...(parentDoc.ancestorIds || []), parentDoc._id];
  }

  const slug = slugify(input.name);
  if (!slug) {
    throw new AppError('Location name must contain alphanumeric characters', 400, 'INVALID_NAME');
  }

  try {
    const created = await Location.create({
      countryCode: code,
      levelKey: input.levelKey,
      levelDepth: input.levelDepth,
      name: input.name,
      slug,
      code: input.code ?? null,
      parentId: parentDoc ? parentDoc._id : null,
      ancestorIds,
      isActive: input.isActive ?? true
    });

    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'LOCATION_NODE_CREATED',
      resourceType: 'Location',
      resourceId: created._id.toString(),
      afterSnapshot: {
        countryCode: code,
        levelKey: created.levelKey,
        levelDepth: created.levelDepth,
        name: created.name,
        slug: created.slug
      },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });

    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'A location with this name already exists under the selected parent',
        409,
        'LOCATION_EXISTS'
      );
    }
    throw err;
  }
}

/**
 * Updates a location node's name, code, or active status.
 * Enforces country-scope check for delegated Admins.
 *
 * @param {string} id
 * @param {{ name?: string, code?: string | null, isActive?: boolean, version?: number }} input
 * @param {{ id: string, roleCode: string, delegatedScope?: { countries?: string[] } }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} context
 */
export async function updateLocationNode(id, input, actor, context = {}) {
  const node = await Location.findOne({ _id: id, isDeleted: false });
  if (!node) {
    throw new AppError('Location node not found', 404, 'LOCATION_NOT_FOUND');
  }

  if (actor.roleCode === 'ADMIN') {
    const allowedCountries = actor.delegatedScope?.countries || [];
    if (!allowedCountries.includes(node.countryCode)) {
      throw new AppError('Access denied outside delegated country scope', 403, 'FORBIDDEN');
    }
  }

  if (typeof input.version === 'number' && node.__v !== input.version) {
    throw new AppError('Location was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = { name: node.name, code: node.code, isActive: node.isActive };

  if (input.name !== undefined) {
    node.name = input.name;
    node.slug = slugify(input.name);
  }
  if (input.code !== undefined) {
    node.code = input.code;
  }
  if (input.isActive !== undefined) {
    node.isActive = input.isActive;
  }

  try {
    await node.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('Duplicate location slug under this parent', 409, 'LOCATION_EXISTS');
    }
    throw err;
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'LOCATION_NODE_UPDATED',
    resourceType: 'Location',
    resourceId: node._id.toString(),
    beforeSnapshot,
    afterSnapshot: { name: node.name, code: node.code, isActive: node.isActive },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return node.toObject();
}
