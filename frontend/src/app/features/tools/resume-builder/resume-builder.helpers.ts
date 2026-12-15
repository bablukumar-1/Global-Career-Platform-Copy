import {
  RESUME_TEMPLATE_CATALOG,
  ResumeDesignSettings,
  ResumeRecord,
  ResumeTemplateMeta
} from '../../../core/services/tools.service';

export const DEFAULT_SECTION_ORDER: ReadonlyArray<string> = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'achievements',
  'internships',
  'volunteer',
  'publications',
  'languages',
  'interests',
  'references',
  'customSections'
];

export const SECTION_LABELS: Record<string, string> = {
  summary: 'Professional Summary & Objective',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  achievements: 'Achievements & Awards',
  internships: 'Internships',
  volunteer: 'Volunteer Experience',
  publications: 'Publications',
  languages: 'Languages',
  interests: 'Interests',
  references: 'References',
  customSections: 'Custom Sections'
};

export const DEFAULT_DESIGN_SETTINGS: ResumeDesignSettings = {
  primaryColor: '#1e3a8a',
  headingColor: '#0f172a',
  textColor: '#334155',
  fontFamily: 'NUNITO_SANS',
  fontSize: 'STANDARD',
  lineSpacing: 'NORMAL',
  showPhoto: true
};

export function emptyResumeDraft(): ResumeRecord {
  return {
    title: 'Software Engineer Resume',
    templateKey: 'MODERN_PROFESSIONAL',
    personalInfo: {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      country: '',
      locationLabel: '',
      photoDataUrl: null,
      portfolioUrl: null,
      linkedinUrl: null,
      githubUrl: null,
      otherLinks: []
    },
    summary: '',
    careerObjective: '',
    strengths: [],
    experience: [],
    education: [],
    skills: [],
    skillGroups: {
      technical: [],
      soft: [],
      proficiencies: []
    },
    projects: [],
    certifications: [],
    certificationItems: [],
    languages: [],
    awards: [],
    achievements: [],
    volunteer: [],
    internships: [],
    publications: [],
    interests: [],
    referencesText: '',
    customSections: [],
    designSettings: { ...DEFAULT_DESIGN_SETTINGS },
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hiddenSections: [],
    isDefault: false
  };
}

export function normalizeResumeDraft(raw: Partial<ResumeRecord>): ResumeRecord {
  const base = emptyResumeDraft();
  return {
    ...base,
    ...raw,
    personalInfo: {
      ...base.personalInfo,
      ...(raw.personalInfo || {}),
      otherLinks: raw.personalInfo?.otherLinks ? [...raw.personalInfo.otherLinks] : []
    },
    strengths: raw.strengths ? [...raw.strengths] : [],
    experience: raw.experience
      ? raw.experience.map((e) => ({ ...e, isCurrent: Boolean(e.isCurrent), achievements: e.achievements || '' }))
      : [],
    education: raw.education ? raw.education.map((e) => ({ ...e, grade: e.grade || '' })) : [],
    skills: raw.skills ? [...raw.skills] : [],
    skillGroups: {
      technical: raw.skillGroups?.technical ? [...raw.skillGroups.technical] : [],
      soft: raw.skillGroups?.soft ? [...raw.skillGroups.soft] : [],
      proficiencies: raw.skillGroups?.proficiencies ? [...raw.skillGroups.proficiencies] : []
    },
    projects: raw.projects
      ? raw.projects.map((p) => ({
          ...p,
          technologies: p.technologies ? [...p.technologies] : [],
          githubUrl: p.githubUrl ?? null,
          demoUrl: p.demoUrl ?? null
        }))
      : [],
    certifications: raw.certifications ? [...raw.certifications] : [],
    certificationItems: raw.certificationItems ? [...raw.certificationItems] : [],
    languages: raw.languages ? [...raw.languages] : [],
    awards: raw.awards ? [...raw.awards] : [],
    achievements: raw.achievements ? [...raw.achievements] : [],
    volunteer: raw.volunteer ? [...raw.volunteer] : [],
    internships: raw.internships ? [...raw.internships] : [],
    publications: raw.publications ? [...raw.publications] : [],
    interests: raw.interests ? [...raw.interests] : [],
    referencesText: raw.referencesText || '',
    customSections: raw.customSections ? raw.customSections.map((s) => ({ ...s, items: [...s.items] })) : [],
    designSettings: {
      ...DEFAULT_DESIGN_SETTINGS,
      ...(raw.designSettings || {})
    },
    sectionOrder:
      raw.sectionOrder && raw.sectionOrder.length > 0 ? [...raw.sectionOrder] : [...DEFAULT_SECTION_ORDER],
    hiddenSections: raw.hiddenSections ? [...raw.hiddenSections] : []
  };
}

export function getTemplateMeta(key: string): ResumeTemplateMeta {
  return (
    RESUME_TEMPLATE_CATALOG.find((t) => t.key === key) ||
    RESUME_TEMPLATE_CATALOG[0]
  );
}

export function isValidHttpsUrl(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return true;
  try {
    return new URL(value.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

export interface QualityCheckItem {
  id: string;
  status: 'PASS' | 'WARN' | 'TIP';
  label: string;
  detail: string;
}

export function analyzeResumeQuality(draft: ResumeRecord): {
  passedCount: number;
  totalChecks: number;
  checks: QualityCheckItem[];
} {
  const checks: QualityCheckItem[] = [];

  const hasContact = Boolean(
    draft.personalInfo.fullName?.trim() &&
      (draft.personalInfo.email?.trim() || draft.personalInfo.phone?.trim())
  );
  checks.push({
    id: 'contact',
    status: hasContact ? 'PASS' : 'WARN',
    label: 'Contact information present',
    detail: hasContact
      ? 'Full name and at least one direct contact method are included.'
      : 'Add your full name and email/phone so recruiters can reach you.'
  });

  const summaryLen = (draft.summary || '').trim().length;
  const objectiveLen = (draft.careerObjective || '').trim().length;
  checks.push({
    id: 'summary',
    status: summaryLen >= 40 || objectiveLen >= 40 ? (summaryLen > 900 ? 'TIP' : 'PASS') : 'WARN',
    label: 'Professional summary or objective',
    detail:
      summaryLen > 900
        ? 'Your summary is over 900 characters. Consider trimming to 3–4 crisp sentences.'
        : summaryLen >= 40 || objectiveLen >= 40
          ? 'Clear introduction present.'
          : 'Add a concise 2–4 sentence summary or career objective.'
  });

  const totalSkills =
    (draft.skills?.length || 0) +
    (draft.skillGroups?.technical?.length || 0) +
    (draft.skillGroups?.soft?.length || 0);
  checks.push({
    id: 'skills',
    status: totalSkills >= 3 ? 'PASS' : 'WARN',
    label: 'Skills section completeness',
    detail:
      totalSkills >= 3
        ? `${totalSkills} skills listed.`
        : 'Add at least 3 relevant technical or soft skills.'
  });

  const hasEducation = (draft.education?.length || 0) > 0;
  checks.push({
    id: 'education',
    status: hasEducation ? 'PASS' : 'WARN',
    label: 'Education details',
    detail: hasEducation
      ? `${draft.education.length} education entry/entries added.`
      : 'Add your degree, institution, and completion year.'
  });

  const hasExpOrProj = (draft.experience?.length || 0) > 0 || (draft.projects?.length || 0) > 0;
  checks.push({
    id: 'exp-proj',
    status: hasExpOrProj ? 'PASS' : 'WARN',
    label: 'Work experience or projects',
    detail: hasExpOrProj
      ? `${draft.experience.length} experience and ${draft.projects.length} project entries.`
      : 'Include work experience, internships, or hands-on projects.'
  });

  const missingExpDates = (draft.experience || []).some(
    (e) => !e.startDate?.trim() || (!e.isCurrent && !e.endDate?.trim())
  );
  if ((draft.experience?.length || 0) > 0) {
    checks.push({
      id: 'dates',
      status: missingExpDates ? 'WARN' : 'PASS',
      label: 'Experience date consistency',
      detail: missingExpDates
        ? 'One or more work experience entries are missing start or end dates.'
        : 'All experience entries include start and end dates.'
    });
  }

  const tpl = getTemplateMeta(draft.templateKey);
  checks.push({
    id: 'ats-layout',
    status: tpl.atsFriendly ? 'PASS' : 'TIP',
    label: 'ATS readability & layout',
    detail: tpl.atsFriendly
      ? `${tpl.label} uses a clean single-column structure suitable for ATS parsers.`
      : `${tpl.label} uses a two-column visual layout. Consider ATS-Friendly or Modern Professional for strict ATS portals.`
  });

  const passedCount = checks.filter((c) => c.status === 'PASS').length;
  return {
    passedCount,
    totalChecks: checks.length,
    checks
  };
}

export const WRITING_ASSIST_SUGGESTIONS: Record<
  'summary' | 'experience' | 'project' | 'achievement',
  ReadonlyArray<{ label: string; templateText: string }>
> = {
  summary: [
    {
      label: 'Results-Driven Professional',
      templateText:
        '[Role/Title] with [X] years of experience in [Core Domain/Technologies]. Proven track record of delivering [Key Outcome] and collaborating across cross-functional teams.'
    },
    {
      label: 'Entry-Level / Fresher',
      templateText:
        'Recent [Degree] graduate specializing in [Field/Skills]. Built [Number] academic/personal projects in [Tools] and eager to contribute to [Target Role] teams.'
    }
  ],
  experience: [
    {
      label: 'Action + Scope + Measurable Impact',
      templateText:
        'Designed and implemented [feature/process] using [tools], improving [metric] by [X]% across [team/product].'
    },
    {
      label: 'Optimization & Reliability',
      templateText:
        'Streamlined [workflow/system] by automating [task], reducing turnaround time from [X] to [Y].'
    }
  ],
  project: [
    {
      label: 'Problem -> Stack -> Outcome',
      templateText:
        'Built [Project Name] with [Tech Stack] to solve [Problem], featuring [Key Capabilities] and clean documentation.'
    }
  ],
  achievement: [
    {
      label: 'Award / Recognition Format',
      templateText:
        'Recognized for [Achievement/Award] in [Context/Year] for delivering [Specific Contribution].'
    }
  ]
};
