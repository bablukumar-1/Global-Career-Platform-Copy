import {
  createCategory,
  createSkill,
  listCategories,
  listSkills,
  updateCategory,
  updateSkill
} from './taxonomy.service.js';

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

export async function listCategoriesHandler(req, res, next) {
  try {
    const result = await listCategories(req.query);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function createCategoryHandler(req, res, next) {
  try {
    const category = await createCategory(req.body, req.user, getRequestContext(req));
    res.status(201).json({
      success: true,
      data: { category }
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCategoryHandler(req, res, next) {
  try {
    const category = await updateCategory(
      req.params.id,
      req.body,
      req.user,
      getRequestContext(req)
    );
    res.status(200).json({
      success: true,
      data: { category }
    });
  } catch (err) {
    next(err);
  }
}

export async function listSkillsHandler(req, res, next) {
  try {
    const result = await listSkills(req.query);
    res.status(200).json({
      success: true,
      data: { items: result.items },
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
}

export async function createSkillHandler(req, res, next) {
  try {
    const skill = await createSkill(req.body, req.user, getRequestContext(req));
    res.status(201).json({
      success: true,
      data: { skill }
    });
  } catch (err) {
    next(err);
  }
}

export async function updateSkillHandler(req, res, next) {
  try {
    const skill = await updateSkill(req.params.id, req.body, req.user, getRequestContext(req));
    res.status(200).json({
      success: true,
      data: { skill }
    });
  } catch (err) {
    next(err);
  }
}
