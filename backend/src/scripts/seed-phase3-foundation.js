import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Category } from '../models/category.model.js';
import { Location } from '../models/location.model.js';
import { Setting } from '../models/setting.model.js';
import { Skill } from '../models/skill.model.js';
import {
  DEFAULT_COUNTRY_HIERARCHIES,
  LOCATION_HIERARCHIES_KEY
} from '../modules/locations/locations.service.js';
import { slugify } from '../utils/slugify.js';

const INITIAL_CATEGORIES = [
  { name: 'Government Jobs', portalScope: ['GOV'], description: 'Verified public-sector recruitments' },
  { name: 'Results', portalScope: ['GOV'], description: 'Official examination results' },
  { name: 'Admit Cards', portalScope: ['GOV'], description: 'Exam hall tickets and call letters' },
  { name: 'Scholarships', portalScope: ['GOV'], description: 'Government and institutional scholarships' },
  { name: 'Admissions', portalScope: ['GOV'], description: 'University and entrance admissions' },
  { name: 'Private Jobs', portalScope: ['PRIVATE'], description: 'Global private-sector openings' },
  { name: 'Freelancing', portalScope: ['FREELANCE'], description: 'Freelance projects and client engagements' },
  { name: 'Career Tools', portalScope: ['TOOLS'], description: 'Resume, ATS, and career calculators' },
  { name: 'Career Blog', portalScope: ['BLOG'], description: 'Career guides and exam preparation' }
];

const INITIAL_SKILLS = [
  'JavaScript',
  'Angular',
  'Node.js',
  'MongoDB',
  'Python',
  'Data Analysis',
  'Project Management',
  'Technical Writing'
];

/**
 * Sample initial hierarchy nodes (1 depth-1 region + 1 depth-2/3 sample city per country)
 * to demonstrate multi-country hierarchy browsing without inventing full geographic datasets.
 */
const SAMPLE_LOCATIONS = [
  {
    countryCode: 'IN',
    root: { name: 'Delhi', levelKey: 'state', levelDepth: 1, code: 'DL' },
    child: { name: 'New Delhi', levelKey: 'district', levelDepth: 2, code: 'NDL' }
  },
  {
    countryCode: 'US',
    root: { name: 'California', levelKey: 'state', levelDepth: 1, code: 'CA' },
    child: { name: 'Los Angeles County', levelKey: 'county', levelDepth: 2, code: 'LAC' }
  },
  {
    countryCode: 'AE',
    root: { name: 'Dubai', levelKey: 'emirate', levelDepth: 1, code: 'DXB' },
    child: { name: 'Dubai City', levelKey: 'city', levelDepth: 2, code: 'DXBC' }
  },
  {
    countryCode: 'GB',
    root: { name: 'Greater London', levelKey: 'region', levelDepth: 1, code: 'LDN' },
    child: { name: 'London', levelKey: 'county', levelDepth: 2, code: 'LON' }
  },
  {
    countryCode: 'RU',
    root: { name: 'Central Federal District', levelKey: 'federal_district', levelDepth: 1, code: 'CFD' },
    child: { name: 'Moscow', levelKey: 'region', levelDepth: 2, code: 'MOW' }
  }
];

/**
 * Runs idempotent, non-destructive seeding for Phase 3 Milestone 2.
 */
async function seed() {
  await connectDatabase();

  try {
    await Setting.findOneAndUpdate(
      { key: LOCATION_HIERARCHIES_KEY },
      {
        $setOnInsert: {
          key: LOCATION_HIERARCHIES_KEY,
          value: DEFAULT_COUNTRY_HIERARCHIES,
          description: 'Configurable per-country location hierarchies',
          isPublic: true
        }
      },
      { upsert: true }
    );

    await Setting.findOneAndUpdate(
      { key: 'platform_info' },
      {
        $setOnInsert: {
          key: 'platform_info',
          value: {
            platformName: 'Global Career Platform',
            defaultLocale: 'en',
            initialCountries: ['IN', 'US', 'AE', 'GB', 'RU']
          },
          description: 'Public platform configuration metadata',
          isPublic: true
        }
      },
      { upsert: true }
    );

    for (const cat of INITIAL_CATEGORIES) {
      const slug = slugify(cat.name);
      await Category.findOneAndUpdate(
        { slug },
        {
          $setOnInsert: {
            name: cat.name,
            slug,
            description: cat.description,
            portalScope: cat.portalScope,
            isActive: true
          }
        },
        { upsert: true }
      );
    }

    for (const skillName of INITIAL_SKILLS) {
      const normalizedName = skillName.toLowerCase();
      const slug = slugify(skillName);
      await Skill.findOneAndUpdate(
        { normalizedName },
        {
          $setOnInsert: {
            name: skillName,
            normalizedName,
            slug,
            isActive: true
          }
        },
        { upsert: true }
      );
    }

    for (const sample of SAMPLE_LOCATIONS) {
      const rootSlug = slugify(sample.root.name);
      const rootDoc = await Location.findOneAndUpdate(
        { countryCode: sample.countryCode, parentId: null, slug: rootSlug },
        {
          $setOnInsert: {
            countryCode: sample.countryCode,
            levelKey: sample.root.levelKey,
            levelDepth: sample.root.levelDepth,
            name: sample.root.name,
            slug: rootSlug,
            code: sample.root.code,
            parentId: null,
            ancestorIds: [],
            isActive: true
          }
        },
        { upsert: true, new: true }
      );

      const childSlug = slugify(sample.child.name);
      await Location.findOneAndUpdate(
        { countryCode: sample.countryCode, parentId: rootDoc._id, slug: childSlug },
        {
          $setOnInsert: {
            countryCode: sample.countryCode,
            levelKey: sample.child.levelKey,
            levelDepth: sample.child.levelDepth,
            name: sample.child.name,
            slug: childSlug,
            code: sample.child.code,
            parentId: rootDoc._id,
            ancestorIds: [rootDoc._id],
            isActive: true
          }
        },
        { upsert: true }
      );
    }

    console.info('[SEED] Phase 3 Milestone 2 seed completed idempotently.');
  } finally {
    await disconnectDatabase();
  }
}

void seed();
