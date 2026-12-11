import mongoose from 'mongoose';
import { AuditLog } from '../../models/auditLog.model.js';
import { Setting } from '../../models/setting.model.js';
import { AppError } from '../../utils/appError.js';
import { createAuditLog } from '../audit/audit.service.js';
import { PORTAL_SCOPES } from '../rbac/rbac.constants.js';

export const PORTAL_CONFIG_KEY = 'portal_configs';

export const DEFAULT_PORTAL_DEFINITIONS = Object.freeze({
  GOV: {
    code: 'GOV',
    name: 'Government Jobs & Information',
    description:
      'Multi-country government jobs, exam results, admit cards, answer keys, scholarships, admissions, exam calendars, and notifications.',
    enabled: true,
    maintenanceMessage: 'The Government Jobs & Information Portal is currently disabled by the Platform Owner.'
  },
  PRIVATE: {
    code: 'PRIVATE',
    name: 'Global Private Jobs',
    description:
      'Worldwide private-sector hiring, employer profiles, personalized job recommendations, and candidate application tracking.',
    enabled: true,
    maintenanceMessage: 'The Global Private Jobs Portal is currently disabled by the Platform Owner.'
  },
  FREELANCE: {
    code: 'FREELANCE',
    name: 'Freelancing Marketplace',
    description:
      'Global freelance project marketplace connecting clients and independent specialists.',
    enabled: true,
    maintenanceMessage: 'The Freelancing Marketplace is currently disabled by the Platform Owner.'
  },
  TOOLS: {
    code: 'TOOLS',
    name: 'Career Tools',
    description:
      'Resume builder, ATS keyword readiness checker, and career/eligibility calculators.',
    enabled: true,
    maintenanceMessage: 'Career Tools are currently disabled by the Platform Owner.'
  },
  BLOG: {
    code: 'BLOG',
    name: 'Career Blog & Information',
    description:
      'Editorial career guides, exam preparation strategies, and country-specific hiring insights.',
    enabled: true,
    maintenanceMessage: 'The Career Blog is currently disabled by the Platform Owner.'
  }
});

/**
 * Merges stored `portal_configs` setting with canonical defaults for all 5 `PORTAL_SCOPES`.
 *
 * @param {Record<string, any> | null | undefined} storedValue
 * @returns {Record<string, any>}
 */
function mergePortalConfigs(storedValue) {
  const merged = {};
  for (const code of PORTAL_SCOPES) {
    const def = DEFAULT_PORTAL_DEFINITIONS[code];
    const stored = storedValue && typeof storedValue === 'object' ? storedValue[code] : null;
    merged[code] = {
      code,
      name: def.name,
      description: def.description,
      enabled: typeof stored?.enabled === 'boolean' ? stored.enabled : def.enabled,
      maintenanceMessage:
        typeof stored?.maintenanceMessage === 'string' && stored.maintenanceMessage.trim()
          ? stored.maintenanceMessage.trim()
          : def.maintenanceMessage,
      updatedAt: stored?.updatedAt ?? null,
      updatedBy: stored?.updatedBy ?? null
    };
  }
  return merged;
}

/**
 * Retrieves all 5 portal configurations without mutating the database.
 *
 * @returns {Promise<{ portals: Record<string, any>, items: any[], version: number | null }>}
 */
export async function getAllPortalConfigs() {
  const doc = await Setting.findOne({ key: PORTAL_CONFIG_KEY }).lean();
  const portals = mergePortalConfigs(doc?.value);
  return {
    portals,
    items: PORTAL_SCOPES.map((code) => portals[code]),
    version: typeof doc?.__v === 'number' ? doc.__v : null
  };
}

/**
 * Retrieves a single portal configuration and its recent audit history.
 *
 * @param {string} code
 * @returns {Promise<{ portal: Record<string, any>, version: number | null, auditLogs: any[] }>}
 */
export async function getPortalConfigDetail(code) {
  const normalized = code.toUpperCase();
  if (!PORTAL_SCOPES.includes(normalized)) {
    throw new AppError(`Invalid portal code: ${code}`, 400, 'INVALID_PORTAL_CODE');
  }
  const { portals, version } = await getAllPortalConfigs();
  const auditLogs = await AuditLog.find({
    resourceType: 'Setting',
    resourceId: PORTAL_CONFIG_KEY,
    'metadata.portalCode': normalized
  })
    .select('actorRole action status beforeSnapshot afterSnapshot metadata createdAt')
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  return {
    portal: portals[normalized],
    version,
    auditLogs
  };
}

/**
 * Checks whether a portal is currently enabled.
 *
 * @param {string} portalCode
 * @returns {Promise<{ enabled: boolean, portal: Record<string, any> }>}
 */
export async function getPortalAvailability(portalCode) {
  const { portals } = await getAllPortalConfigs();
  const portal = portals[portalCode];
  return {
    enabled: Boolean(portal?.enabled),
    portal
  };
}

/**
 * Express middleware that blocks public routes with 503 PORTAL_DISABLED when a portal is disabled.
 *
 * @param {'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG'} portalCode
 * @returns {import('express').RequestHandler}
 */
export function requirePortalEnabled(portalCode) {
  return async (_req, _res, next) => {
    try {
      const { enabled, portal } = await getPortalAvailability(portalCode);
      if (!enabled) {
        throw new AppError(
          portal?.maintenanceMessage || `${portalCode} portal is currently disabled`,
          503,
          'PORTAL_DISABLED'
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Blocks publishing/public-facing creation actions when a portal is disabled (per OD-13).
 *
 * @param {'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG'} portalCode
 * @returns {Promise<void>}
 */
export async function assertPortalPublishingAllowed(portalCode) {
  const { enabled, portal } = await getPortalAvailability(portalCode);
  if (!enabled) {
    throw new AppError(
      `Publishing is blocked while ${portal?.name || portalCode} is disabled`,
      503,
      'PORTAL_DISABLED'
    );
  }
}

/**
 * Owner-only atomic enable/disable of a portal stored in `Setting` (`portal_configs`),
 * with OCC protection and immutable `AuditLog` recording.
 *
 * @param {string} code
 * @param {{ enabled: boolean, maintenanceMessage?: string, reason?: string, version?: number }} input
 * @param {{ id: string, roleCode: string }} actor
 * @param {{ ipAddress?: string | null, userAgent?: string | null }} [context]
 * @returns {Promise<{ portal: Record<string, any>, portals: Record<string, any>, version: number }>}
 */
export async function updatePortalStatus(code, input, actor, context = {}) {
  const normalized = code.toUpperCase();
  if (!PORTAL_SCOPES.includes(normalized)) {
    throw new AppError(`Invalid portal code: ${code}`, 400, 'INVALID_PORTAL_CODE');
  }

  const dbSession = await mongoose.startSession();
  let updatedPortals;
  let updatedVersion = 0;

  try {
    await dbSession.withTransaction(async () => {
      const existing = await Setting.findOne({ key: PORTAL_CONFIG_KEY }).session(dbSession);
      if (existing && typeof input.version === 'number' && existing.__v !== input.version) {
        throw new AppError(
          'Portal configuration was modified concurrently. Please refresh.',
          409,
          'CONFLICT'
        );
      }

      const currentMerged = mergePortalConfigs(existing?.value);
      const prevEntry = currentMerged[normalized];
      const now = new Date();

      const nextValue = {
        ...currentMerged,
        [normalized]: {
          ...prevEntry,
          enabled: input.enabled,
          maintenanceMessage:
            input.maintenanceMessage !== undefined && input.maintenanceMessage.trim()
              ? input.maintenanceMessage.trim()
              : prevEntry.maintenanceMessage,
          updatedAt: now.toISOString(),
          updatedBy: actor.id
        }
      };

      if (existing) {
        existing.value = nextValue;
        existing.isPublic = true;
        existing.updatedBy = actor.id;
        await existing.save({ session: dbSession });
        updatedVersion = existing.__v;
      } else {
        const [created] = await Setting.create(
          [
            {
              key: PORTAL_CONFIG_KEY,
              value: nextValue,
              description: 'Owner-controlled visibility and availability for all 5 portals',
              isPublic: true,
              updatedBy: actor.id
            }
          ],
          { session: dbSession }
        );
        updatedVersion = created.__v;
      }

      await createAuditLog({
        actorId: actor.id,
        actorRole: actor.roleCode,
        action: input.enabled ? 'PORTAL_ENABLED' : 'PORTAL_DISABLED',
        resourceType: 'Setting',
        resourceId: PORTAL_CONFIG_KEY,
        beforeSnapshot: {
          portalCode: normalized,
          enabled: prevEntry.enabled,
          maintenanceMessage: prevEntry.maintenanceMessage
        },
        afterSnapshot: {
          portalCode: normalized,
          enabled: nextValue[normalized].enabled,
          maintenanceMessage: nextValue[normalized].maintenanceMessage
        },
        metadata: {
          portalCode: normalized,
          reason: input.reason || null
        },
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent ?? null,
        session: dbSession
      });

      updatedPortals = nextValue;
    });
  } finally {
    await dbSession.endSession();
  }

  return {
    portal: updatedPortals[normalized],
    portals: updatedPortals,
    version: updatedVersion
  };
}
