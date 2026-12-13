/**
 * @fileoverview Mongoose model for Career Blog Posts (`blog_posts` collection — Phase 5.3).
 */

import mongoose from 'mongoose';

export const BLOG_POST_STATUSES = Object.freeze(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']);
export const BLOG_RELATED_PORTALS = Object.freeze(['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'GENERAL']);

const blogPostSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 200
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 220
    },
    excerpt: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 500
    },
    contentHtml: {
      type: String,
      required: true,
      minlength: 30,
      maxlength: 100000
    },
    coverImageUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    tags: {
      type: [String],
      default: []
    },
    countryCode: {
      type: String,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2}$/,
      default: null
    },
    relatedPortal: {
      type: String,
      enum: BLOG_RELATED_PORTALS,
      default: 'GENERAL'
    },
    status: {
      type: String,
      enum: BLOG_POST_STATUSES,
      default: 'DRAFT'
    },
    scheduledFor: {
      type: Date,
      default: null
    },
    publishedAt: {
      type: Date,
      default: null
    },
    seoTitle: {
      type: String,
      trim: true,
      maxlength: 160,
      default: null
    },
    seoDescription: {
      type: String,
      trim: true,
      maxlength: 320,
      default: null
    },
    viewCount: {
      type: Number,
      min: 0,
      default: 0
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: '__v',
    optimisticConcurrency: true,
    collection: 'blog_posts'
  }
);

blogPostSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } }
);
blogPostSchema.index({ status: 1, isDeleted: 1, publishedAt: -1 });
blogPostSchema.index({ status: 1, scheduledFor: 1, isDeleted: 1 });
blogPostSchema.index({ categoryId: 1, status: 1, isDeleted: 1, publishedAt: -1 });
blogPostSchema.index({ countryCode: 1, status: 1, isDeleted: 1, publishedAt: -1 });
blogPostSchema.index({ tags: 1, status: 1, isDeleted: 1 });

export const BlogPost = mongoose.model('BlogPost', blogPostSchema);
