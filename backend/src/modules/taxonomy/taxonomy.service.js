import { Category } from '../../models/category.model.js';
import { Skill } from '../../models/skill.model.js';
import { AppError } from '../../utils/appError.js';
import { slugify } from '../../utils/slugify.js';
import { createAuditLog } from '../audit/audit.service.js';

/**
 * Lists categories with optional portal, search, active filter, and pagination.
 */
export async function listCategories(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 50));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };
  if (!filters.includeInactive) {
    query.isActive = true;
  }
  if (filters.portal) {
    query.portalScope = filters.portal;
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.name = { $regex: escaped, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    Category.find(query).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Category.countDocuments(query)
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
 * Creates a category with unique slug enforcement and audit logging.
 */
export async function createCategory(input, actor, context = {}) {
  const slug = slugify(input.name);
  if (!slug) {
    throw new AppError('Category name must contain alphanumeric characters', 400, 'INVALID_NAME');
  }

  try {
    const created = await Category.create({
      name: input.name,
      slug,
      description: input.description ?? '',
      portalScope: [...new Set(input.portalScope)],
      parentId: input.parentId ?? null,
      isActive: input.isActive ?? true
    });

    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'CATEGORY_CREATED',
      resourceType: 'Category',
      resourceId: created._id.toString(),
      afterSnapshot: { name: created.name, slug: created.slug, portalScope: created.portalScope },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });

    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('A category with this name/slug already exists', 409, 'CATEGORY_EXISTS');
    }
    throw err;
  }
}

/**
 * Updates a category with OCC check and audit logging.
 */
export async function updateCategory(id, input, actor, context = {}) {
  const category = await Category.findOne({ _id: id, isDeleted: false });
  if (!category) {
    throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  if (typeof input.version === 'number' && category.__v !== input.version) {
    throw new AppError('Category was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = {
    name: category.name,
    portalScope: category.portalScope,
    isActive: category.isActive
  };

  if (input.name !== undefined) {
    category.name = input.name;
    category.slug = slugify(input.name);
  }
  if (input.description !== undefined) {
    category.description = input.description;
  }
  if (input.portalScope !== undefined) {
    category.portalScope = [...new Set(input.portalScope)];
  }
  if (input.isActive !== undefined) {
    category.isActive = input.isActive;
  }

  try {
    await category.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('A category with this slug already exists', 409, 'CATEGORY_EXISTS');
    }
    throw err;
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'CATEGORY_UPDATED',
    resourceType: 'Category',
    resourceId: category._id.toString(),
    beforeSnapshot,
    afterSnapshot: {
      name: category.name,
      portalScope: category.portalScope,
      isActive: category.isActive
    },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return category.toObject();
}

/**
 * Lists skills with search, categoryId filter, active filter, and pagination.
 */
export async function listSkills(filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
  const skip = (page - 1) * limit;

  const query = { isDeleted: false };
  if (!filters.includeInactive) {
    query.isActive = true;
  }
  if (filters.categoryId) {
    query.categoryId = filters.categoryId;
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.normalizedName = { $regex: escaped.toLowerCase(), $options: 'i' };
  }

  const [items, total] = await Promise.all([
    Skill.find(query).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Skill.countDocuments(query)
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
 * Creates a normalized skill with duplicate prevention and audit logging.
 */
export async function createSkill(input, actor, context = {}) {
  const normalizedName = input.name.trim().toLowerCase();
  const slug = slugify(input.name);
  if (!slug) {
    throw new AppError('Skill name must contain alphanumeric characters', 400, 'INVALID_NAME');
  }

  try {
    const created = await Skill.create({
      name: input.name.trim(),
      normalizedName,
      slug,
      categoryId: input.categoryId ?? null,
      isActive: input.isActive ?? true
    });

    await createAuditLog({
      actorId: actor.id,
      actorRole: actor.roleCode,
      action: 'SKILL_CREATED',
      resourceType: 'Skill',
      resourceId: created._id.toString(),
      afterSnapshot: { name: created.name, slug: created.slug },
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent ?? null
    });

    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('A skill with this name already exists', 409, 'SKILL_EXISTS');
    }
    throw err;
  }
}

/**
 * Updates a skill with OCC check and audit logging.
 */
export async function updateSkill(id, input, actor, context = {}) {
  const skill = await Skill.findOne({ _id: id, isDeleted: false });
  if (!skill) {
    throw new AppError('Skill not found', 404, 'SKILL_NOT_FOUND');
  }

  if (typeof input.version === 'number' && skill.__v !== input.version) {
    throw new AppError('Skill was modified concurrently', 409, 'CONFLICT');
  }

  const beforeSnapshot = { name: skill.name, isActive: skill.isActive };

  if (input.name !== undefined) {
    skill.name = input.name.trim();
    skill.normalizedName = input.name.trim().toLowerCase();
    skill.slug = slugify(input.name);
  }
  if (input.categoryId !== undefined) {
    skill.categoryId = input.categoryId;
  }
  if (input.isActive !== undefined) {
    skill.isActive = input.isActive;
  }

  try {
    await skill.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError('A skill with this name already exists', 409, 'SKILL_EXISTS');
    }
    throw err;
  }

  await createAuditLog({
    actorId: actor.id,
    actorRole: actor.roleCode,
    action: 'SKILL_UPDATED',
    resourceType: 'Skill',
    resourceId: skill._id.toString(),
    beforeSnapshot,
    afterSnapshot: { name: skill.name, isActive: skill.isActive },
    ipAddress: context.ipAddress ?? null,
    userAgent: context.userAgent ?? null
  });

  return skill.toObject();
}
