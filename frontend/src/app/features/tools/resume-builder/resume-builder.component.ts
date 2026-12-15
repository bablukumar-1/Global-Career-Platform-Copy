import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SeoService } from '../../../core/services/seo.service';
import {
  RESUME_TEMPLATE_CATALOG,
  ResumeDesignSettings,
  ResumeRecord,
  ResumeTemplateKey,
  ToolsService
} from '../../../core/services/tools.service';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import {
  DEFAULT_DESIGN_SETTINGS,
  DEFAULT_SECTION_ORDER,
  SECTION_LABELS,
  WRITING_ASSIST_SUGGESTIONS,
  analyzeResumeQuality,
  emptyResumeDraft,
  getTemplateMeta,
  isValidHttpsUrl,
  normalizeResumeDraft
} from './resume-builder.helpers';

type EditorTab =
  | 'templates'
  | 'personal'
  | 'summary'
  | 'experience'
  | 'skills'
  | 'more'
  | 'design'
  | 'quality';

const LOCAL_DRAFT_STORAGE_KEY = 'gljf_resume_draft_backup';

@Component({
  selector: 'app-resume-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingStateComponent],
  templateUrl: './resume-builder.component.html',
  styleUrl: './resume-builder.component.css'
})
export class ResumeBuilderComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toolsService = inject(ToolsService);
  private readonly seoService = inject(SeoService);
  readonly authService = inject(AuthService);

  readonly templateCatalog = RESUME_TEMPLATE_CATALOG;
  readonly sectionLabels = SECTION_LABELS;
  readonly writingSuggestions = WRITING_ASSIST_SUGGESTIONS;

  readonly activeTab = signal<EditorTab>('templates');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly pdfErrorMessage = signal<string | null>(null);
  readonly resumes = signal<ResumeRecord[]>([]);
  readonly draft = signal<ResumeRecord>(emptyResumeDraft());

  // Comma-separated text helpers for rapid editing
  readonly skillsText = signal('');
  readonly technicalSkillsText = signal('');
  readonly softSkillsText = signal('');
  readonly strengthsText = signal('');
  readonly certsText = signal('');
  readonly languagesText = signal('');
  readonly awardsText = signal('');
  readonly achievementsText = signal('');
  readonly volunteerText = signal('');
  readonly internshipsText = signal('');
  readonly publicationsText = signal('');
  readonly interestsText = signal('');

  // UI state: zoom, preview template, confirm delete, rename, drag-and-drop
  readonly zoomPercent = signal<number>(100);
  readonly previewTemplateOverride = signal<ResumeTemplateKey | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly draggingSectionIndex = signal<number | null>(null);
  readonly showWritingAssist = signal<'summary' | 'experience' | 'project' | 'achievement' | null>(null);

  // Autosave, recovery & undo/redo
  readonly autosaveStatus = signal<'IDLE' | 'SAVING' | 'SAVED' | 'FAILED'>('IDLE');
  readonly lastSavedAt = signal<string | null>(null);
  readonly isDirty = signal(false);
  readonly localRecoveryAvailable = signal(false);

  private undoStack: ResumeRecord[] = [];
  private redoStack: ResumeRecord[] = [];
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSavedHash = '';

  readonly effectiveTemplateKey = computed<ResumeTemplateKey>(
    () => this.previewTemplateOverride() || this.draft().templateKey
  );

  readonly activeTemplateMeta = computed(() => getTemplateMeta(this.effectiveTemplateKey()));

  readonly qualityReport = computed(() => analyzeResumeQuality(this.draft()));

  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  readonly orderedSections = computed(() => {
    const order = this.draft().sectionOrder?.length
      ? this.draft().sectionOrder!
      : [...DEFAULT_SECTION_ORDER];
    const missing = DEFAULT_SECTION_ORDER.filter((s) => !order.includes(s));
    return [...order, ...missing];
  });

  readonly urlErrors = computed(() => {
    const p = this.draft().personalInfo;
    const errs: string[] = [];
    if (!isValidHttpsUrl(p.linkedinUrl)) errs.push('LinkedIn URL must start with https://');
    if (!isValidHttpsUrl(p.githubUrl)) errs.push('GitHub URL must start with https://');
    if (!isValidHttpsUrl(p.portfolioUrl)) errs.push('Portfolio URL must start with https://');
    for (const link of p.otherLinks || []) {
      if (link.url && !isValidHttpsUrl(link.url)) {
        errs.push(`Custom link "${link.label || 'Link'}" must start with https://`);
      }
    }
    return errs;
  });

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.isDirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Professional Resume Builder — Career Tools',
      description:
        'Create ATS-friendly and modern resumes with live A4 preview, multiple templates, autosave, and A4 PDF export.',
      canonicalPath: '/tools/resume-builder'
    });

    if (isPlatformBrowser(this.platformId)) {
      const savedLocal = localStorage.getItem(LOCAL_DRAFT_STORAGE_KEY);
      if (savedLocal) {
        this.localRecoveryAvailable.set(true);
      }
    }

    if (this.authService.isAuthenticated()) {
      this.loadResumes();
    } else {
      this.syncAllTextHelpers();
      this.lastSavedHash = JSON.stringify(this.draft());
    }
  }

  ngOnDestroy(): void {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }
  }

  setTab(tab: EditorTab): void {
    this.activeTab.set(tab);
  }

  loadResumes(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.toolsService.listResumes().subscribe({
      next: (items) => {
        const normalized = items.map((it) => normalizeResumeDraft(it));
        this.resumes.set(normalized);
        if (normalized.length > 0 && !this.draft()._id) {
          this.selectResume(normalized[0]);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load saved resumes.');
        this.loading.set(false);
      }
    });
  }

  selectResume(item: ResumeRecord): void {
    const normalized = normalizeResumeDraft(JSON.parse(JSON.stringify(item)));
    this.draft.set(normalized);
    this.previewTemplateOverride.set(null);
    this.syncAllTextHelpers();
    this.undoStack = [];
    this.redoStack = [];
    this.updateUndoFlags();
    this.lastSavedHash = JSON.stringify(normalized);
    this.isDirty.set(false);
    this.autosaveStatus.set(item._id ? 'SAVED' : 'IDLE');
    this.lastSavedAt.set(item.updatedAt || null);
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  newResume(): void {
    const fresh = emptyResumeDraft();
    this.draft.set(fresh);
    this.previewTemplateOverride.set(null);
    this.syncAllTextHelpers();
    this.undoStack = [];
    this.redoStack = [];
    this.updateUndoFlags();
    this.lastSavedHash = JSON.stringify(fresh);
    this.isDirty.set(false);
    this.autosaveStatus.set('IDLE');
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  restoreLocalBackup(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const raw = localStorage.getItem(LOCAL_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = normalizeResumeDraft(JSON.parse(raw));
      this.pushUndoSnapshot();
      this.draft.set(parsed);
      this.syncAllTextHelpers();
      this.localRecoveryAvailable.set(false);
      this.successMessage.set('Recovered your latest unsaved local draft.');
    } catch {
      this.errorMessage.set('Could not parse saved local backup.');
    }
  }

  dismissLocalBackup(): void {
    this.localRecoveryAvailable.set(false);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(LOCAL_DRAFT_STORAGE_KEY);
    }
  }

  previewTemplate(tpl: ResumeTemplateKey | null): void {
    this.previewTemplateOverride.set(tpl);
  }

  setTemplate(tpl: ResumeTemplateKey): void {
    const meta = getTemplateMeta(tpl);
    this.previewTemplateOverride.set(null);
    this.mutateDraft((d) => ({
      ...d,
      templateKey: tpl,
      designSettings: {
        ...(d.designSettings || DEFAULT_DESIGN_SETTINGS),
        primaryColor: meta.defaultPrimaryColor,
        showPhoto: meta.supportsPhoto ? (d.designSettings?.showPhoto ?? true) : false
      }
    }));
  }

  updateDesign(patch: Partial<ResumeDesignSettings>): void {
    this.mutateDraft((d) => ({
      ...d,
      designSettings: {
        ...(d.designSettings || DEFAULT_DESIGN_SETTINGS),
        ...patch
      }
    }));
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.errorMessage.set('Profile photo must be PNG, JPEG, or WEBP.');
      return;
    }
    if (file.size > 300 * 1024) {
      this.errorMessage.set('Profile photo must be under 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      this.mutateDraft((d) => ({
        ...d,
        personalInfo: { ...d.personalInfo, photoDataUrl: result }
      }));
      this.errorMessage.set(null);
    };
    reader.readAsDataURL(file);
  }

  removePhoto(): void {
    this.mutateDraft((d) => ({
      ...d,
      personalInfo: { ...d.personalInfo, photoDataUrl: null }
    }));
  }

  addOtherLink(): void {
    this.mutateDraft((d) => ({
      ...d,
      personalInfo: {
        ...d.personalInfo,
        otherLinks: [...(d.personalInfo.otherLinks || []), { label: '', url: '' }]
      }
    }));
  }

  removeOtherLink(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      personalInfo: {
        ...d.personalInfo,
        otherLinks: (d.personalInfo.otherLinks || []).filter((_, i) => i !== index)
      }
    }));
  }

  addExperience(): void {
    this.mutateDraft((d) => ({
      ...d,
      experience: [
        ...d.experience,
        {
          company: '',
          role: '',
          location: '',
          startDate: '2023-01',
          endDate: 'Present',
          isCurrent: true,
          highlights: '',
          achievements: ''
        }
      ]
    }));
  }

  removeExperience(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      experience: d.experience.filter((_, i) => i !== index)
    }));
  }

  addEducation(): void {
    this.mutateDraft((d) => ({
      ...d,
      education: [
        ...d.education,
        { institution: '', degree: '', fieldOfStudy: '', startYear: '2019', endYear: '2023', grade: '' }
      ]
    }));
  }

  removeEducation(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      education: d.education.filter((_, i) => i !== index)
    }));
  }

  addProject(): void {
    this.mutateDraft((d) => ({
      ...d,
      projects: [
        ...d.projects,
        { name: '', summary: '', technologies: [], url: null, githubUrl: null, demoUrl: null }
      ]
    }));
  }

  removeProject(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      projects: d.projects.filter((_, i) => i !== index)
    }));
  }

  updateProjectTechnologies(index: number, raw: string): void {
    const techs = this.splitCsv(raw);
    this.mutateDraft((d) => ({
      ...d,
      projects: d.projects.map((p, i) => (i === index ? { ...p, technologies: techs } : p))
    }));
  }

  addCertificationItem(): void {
    this.mutateDraft((d) => ({
      ...d,
      certificationItems: [
        ...(d.certificationItems || []),
        { name: '', issuer: '', issueDate: '', credentialUrl: null }
      ]
    }));
  }

  removeCertificationItem(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      certificationItems: (d.certificationItems || []).filter((_, i) => i !== index)
    }));
  }

  addSkillProficiency(): void {
    this.mutateDraft((d) => ({
      ...d,
      skillGroups: {
        ...(d.skillGroups || { technical: [], soft: [], proficiencies: [] }),
        proficiencies: [
          ...(d.skillGroups?.proficiencies || []),
          { name: '', level: 'INTERMEDIATE' }
        ]
      }
    }));
  }

  removeSkillProficiency(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      skillGroups: {
        ...(d.skillGroups || { technical: [], soft: [], proficiencies: [] }),
        proficiencies: (d.skillGroups?.proficiencies || []).filter((_, i) => i !== index)
      }
    }));
  }

  addCustomSection(): void {
    this.mutateDraft((d) => ({
      ...d,
      customSections: [
        ...(d.customSections || []),
        { id: `custom-${Date.now()}`, title: 'Custom Section', items: [] }
      ]
    }));
  }

  removeCustomSection(index: number): void {
    this.mutateDraft((d) => ({
      ...d,
      customSections: (d.customSections || []).filter((_, i) => i !== index)
    }));
  }

  updateCustomSectionItems(index: number, raw: string): void {
    const items = raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    this.mutateDraft((d) => ({
      ...d,
      customSections: (d.customSections || []).map((sec, i) =>
        i === index ? { ...sec, items } : sec
      )
    }));
  }

  isSectionVisible(sectionKey: string): boolean {
    return !(this.draft().hiddenSections || []).includes(sectionKey);
  }

  toggleSectionVisibility(sectionKey: string): void {
    this.mutateDraft((d) => {
      const hidden = new Set(d.hiddenSections || []);
      if (hidden.has(sectionKey)) hidden.delete(sectionKey);
      else hidden.add(sectionKey);
      return { ...d, hiddenSections: Array.from(hidden) };
    });
  }

  moveSection(index: number, direction: -1 | 1): void {
    const order = [...this.orderedSections()];
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    this.mutateDraft((d) => ({ ...d, sectionOrder: order }));
  }

  onSectionDragStart(index: number): void {
    this.draggingSectionIndex.set(index);
  }

  onSectionDrop(targetIndex: number): void {
    const fromIndex = this.draggingSectionIndex();
    this.draggingSectionIndex.set(null);
    if (fromIndex === null || fromIndex === targetIndex) return;
    const order = [...this.orderedSections()];
    const [moved] = order.splice(fromIndex, 1);
    order.splice(targetIndex, 0, moved);
    this.mutateDraft((d) => ({ ...d, sectionOrder: order }));
  }

  applyWritingSnippet(target: 'summary' | 'experience' | 'project', text: string, index = 0): void {
    if (target === 'summary') {
      this.mutateDraft((d) => ({
        ...d,
        summary: d.summary ? `${d.summary}\n${text}` : text
      }));
    } else if (target === 'experience' && this.draft().experience[index]) {
      this.mutateDraft((d) => ({
        ...d,
        experience: d.experience.map((e, i) =>
          i === index ? { ...e, highlights: e.highlights ? `${e.highlights}\n${text}` : text } : e
        )
      }));
    } else if (target === 'project' && this.draft().projects[index]) {
      this.mutateDraft((d) => ({
        ...d,
        projects: d.projects.map((p, i) =>
          i === index ? { ...p, summary: p.summary ? `${p.summary}\n${text}` : text } : p
        )
      }));
    }
    this.showWritingAssist.set(null);
  }

  undo(): void {
    if (this.undoStack.length === 0) return;
    const previous = this.undoStack.pop()!;
    this.redoStack.push(JSON.parse(JSON.stringify(this.draft())));
    this.draft.set(previous);
    this.syncAllTextHelpers();
    this.updateUndoFlags();
    this.markChanged();
  }

  redo(): void {
    if (this.redoStack.length === 0) return;
    const next = this.redoStack.pop()!;
    this.undoStack.push(JSON.parse(JSON.stringify(this.draft())));
    this.draft.set(next);
    this.syncAllTextHelpers();
    this.updateUndoFlags();
    this.markChanged();
  }

  markFormChanged(): void {
    this.pushUndoSnapshot();
    this.syncArrayFieldsFromText();
    this.markChanged();
  }

  saveResume(isAutosave = false): void {
    if (!this.authService.isAuthenticated()) {
      if (!isAutosave) {
        this.errorMessage.set('Please Sign In to save resumes to your account.');
      }
      return;
    }

    this.syncArrayFieldsFromText();
    const current = this.draft();

    if (!current.personalInfo.fullName.trim() || current.title.trim().length < 2) {
      if (!isAutosave) {
        this.errorMessage.set('Resume title and full name are required before saving.');
      }
      return;
    }

    if (this.urlErrors().length > 0) {
      if (!isAutosave) {
        this.errorMessage.set(this.urlErrors()[0]);
      }
      return;
    }

    if (isAutosave) {
      this.autosaveStatus.set('SAVING');
    } else {
      this.busy.set(true);
      this.errorMessage.set(null);
      this.successMessage.set(null);
    }

    const request$ = current._id
      ? this.toolsService.updateResume(current._id, { ...current, version: current.__v })
      : this.toolsService.createResume(current);

    request$.subscribe({
      next: (saved) => {
        const normalized = normalizeResumeDraft(saved);
        this.draft.set(normalized);
        this.lastSavedHash = JSON.stringify(normalized);
        this.isDirty.set(false);
        this.autosaveStatus.set('SAVED');
        this.lastSavedAt.set(saved.updatedAt || new Date().toISOString());
        if (isPlatformBrowser(this.platformId)) {
          localStorage.removeItem(LOCAL_DRAFT_STORAGE_KEY);
          this.localRecoveryAvailable.set(false);
        }
        if (!isAutosave) {
          this.busy.set(false);
          this.successMessage.set('Resume saved to your account.');
        }
        this.loadResumes();
      },
      error: (err) => {
        if (isAutosave) {
          this.autosaveStatus.set('FAILED');
        } else {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to save resume.');
        }
      }
    });
  }

  duplicateSelected(): void {
    const id = this.draft()._id;
    if (!id) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.toolsService.duplicateResume(id).subscribe({
      next: (copy) => {
        const normalized = normalizeResumeDraft(copy);
        this.resumes.update((list) => [normalized, ...list]);
        this.selectResume(normalized);
        this.busy.set(false);
        this.successMessage.set(`Duplicated as "${normalized.title}".`);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to duplicate resume.');
      }
    });
  }

  setDefault(id: string): void {
    this.busy.set(true);
    this.toolsService.setDefaultResume(id).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set('Default resume updated.');
        this.loadResumes();
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to update default resume.');
      }
    });
  }

  deleteResume(id: string): void {
    this.busy.set(true);
    this.confirmDeleteId.set(null);
    this.toolsService.deleteResume(id).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set('Resume deleted.');
        this.newResume();
        this.loadResumes();
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete resume.');
      }
    });
  }

  setZoom(percent: number): void {
    this.zoomPercent.set(percent);
  }

  downloadPdf(): void {
    this.triggerA4Print('PDF');
  }

  printPdf(): void {
    this.triggerA4Print('PRINT');
  }

  private triggerA4Print(mode: 'PDF' | 'PRINT'): void {
    this.pdfErrorMessage.set(null);
    if (!isPlatformBrowser(this.platformId) || typeof window.print !== 'function') {
      this.pdfErrorMessage.set('PDF / Print export is only available in an interactive browser.');
      return;
    }

    const body = document.body;
    const prevTitle = document.title;
    const safeFileTitle = (this.draft().personalInfo.fullName || this.draft().title || 'Resume')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim();

    document.title = safeFileTitle || 'Resume';
    body.classList.add('printing-resume');

    const cleanup = () => {
      body.classList.remove('printing-resume');
      document.title = prevTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
      if (mode === 'PDF') {
        this.successMessage.set(
          'A4 PDF print dialog opened. Choose "Save as PDF" (with Background graphics enabled) to download with clickable links.'
        );
      }
    } catch {
      this.pdfErrorMessage.set('Unable to open browser A4 PDF print dialog.');
      cleanup();
    } finally {
      setTimeout(cleanup, 1500);
    }
  }

  exportJson(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.syncArrayFieldsFromText();
    const data = JSON.stringify(this.draft(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(this.draft().title || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  previewFontFamily(): string {
    const key = this.draft().designSettings?.fontFamily || 'NUNITO_SANS';
    if (key === 'GEORGIA') return 'Georgia, "Times New Roman", serif';
    if (key === 'INTER') return '"Inter", system-ui, sans-serif';
    if (key === 'SYSTEM_SANS') return 'system-ui, -apple-system, sans-serif';
    return '"Nunito Sans", system-ui, sans-serif';
  }

  previewFontSizePx(): string {
    const sz = this.draft().designSettings?.fontSize || 'STANDARD';
    if (sz === 'COMPACT') return '11.5px';
    if (sz === 'COMFORTABLE') return '13.5px';
    return '12.5px';
  }

  previewLineHeight(): string {
    const sp = this.draft().designSettings?.lineSpacing || 'NORMAL';
    if (sp === 'TIGHT') return '1.32';
    if (sp === 'RELAXED') return '1.62';
    return '1.46';
  }

  shouldShowPhotoInPreview(): boolean {
    const tpl = this.activeTemplateMeta();
    const d = this.draft();
    return Boolean(
      tpl.supportsPhoto &&
        (d.designSettings?.showPhoto ?? true) &&
        d.personalInfo.photoDataUrl
    );
  }

  formatLocationSummary(): string {
    const p = this.draft().personalInfo;
    return [p.locationLabel, p.country].filter((v) => Boolean(v && v.trim())).join(', ');
  }

  combinedSkills(): string[] {
    const d = this.draft();
    const set = new Set<string>([
      ...(d.skills || []),
      ...(d.skillGroups?.technical || []),
      ...(d.skillGroups?.soft || [])
    ]);
    return Array.from(set).filter(Boolean);
  }

  private mutateDraft(updater: (d: ResumeRecord) => ResumeRecord): void {
    this.pushUndoSnapshot();
    this.draft.update(updater);
    this.markChanged();
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(JSON.parse(JSON.stringify(this.draft())));
    if (this.undoStack.length > 25) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.updateUndoFlags();
  }

  private updateUndoFlags(): void {
    this.canUndo.set(this.undoStack.length > 0);
    this.canRedo.set(this.redoStack.length > 0);
  }

  private markChanged(): void {
    const serialized = JSON.stringify(this.draft());
    const changed = serialized !== this.lastSavedHash;
    this.isDirty.set(changed);

    if (changed && isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(LOCAL_DRAFT_STORAGE_KEY, serialized);
      } catch {
        // Ignore quota errors
      }
    }

    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
    }

    if (changed && this.authService.isAuthenticated() && this.draft()._id) {
      this.autosaveTimer = setTimeout(() => {
        this.saveResume(true);
      }, 1500);
    }
  }

  private splitCsv(raw: string): string[] {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  private syncArrayFieldsFromText(): void {
    const technical = this.splitCsv(this.technicalSkillsText());
    const soft = this.splitCsv(this.softSkillsText());
    const general = this.splitCsv(this.skillsText());
    const mergedSkills = Array.from(new Set([...general, ...technical, ...soft]));

    this.draft.update((d) => ({
      ...d,
      skills: mergedSkills,
      skillGroups: {
        ...(d.skillGroups || { technical: [], soft: [], proficiencies: [] }),
        technical,
        soft
      },
      strengths: this.splitCsv(this.strengthsText()),
      certifications: this.splitCsv(this.certsText()),
      languages: this.splitCsv(this.languagesText()),
      awards: this.splitCsv(this.awardsText()),
      achievements: this.splitCsv(this.achievementsText()),
      volunteer: this.splitCsv(this.volunteerText()),
      internships: this.splitCsv(this.internshipsText()),
      publications: this.splitCsv(this.publicationsText()),
      interests: this.splitCsv(this.interestsText())
    }));
  }

  private syncAllTextHelpers(): void {
    const d = this.draft();
    this.skillsText.set((d.skills || []).join(', '));
    this.technicalSkillsText.set((d.skillGroups?.technical || []).join(', '));
    this.softSkillsText.set((d.skillGroups?.soft || []).join(', '));
    this.strengthsText.set((d.strengths || []).join(', '));
    this.certsText.set((d.certifications || []).join(', '));
    this.languagesText.set((d.languages || []).join(', '));
    this.awardsText.set((d.awards || []).join(', '));
    this.achievementsText.set((d.achievements || []).join(', '));
    this.volunteerText.set((d.volunteer || []).join(', '));
    this.internshipsText.set((d.internships || []).join(', '));
    this.publicationsText.set((d.publications || []).join(', '));
    this.interestsText.set((d.interests || []).join(', '));
  }
}
