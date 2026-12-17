import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  JobEmploymentType,
  JobsService,
  JobWorkMode,
  PrivateJobRecord
} from '../../../core/services/jobs.service';
import { LikedJobsService } from '../../../core/services/liked-jobs.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { CategoryRecord, SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { JobShareMenuComponent } from '../../../shared/components/job-share-menu/job-share-menu.component';
import { ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';
import { RichTextPipe } from '../../../shared/pipes/rich-text.pipe';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-jobs-landing',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent,
    JobShareMenuComponent,
    VerificationBadgeComponent,
    RichTextPipe,
    TranslatePipe
  ],
  templateUrl: './jobs-landing.component.html',
  styleUrl: './jobs-landing.component.css'
})
export class JobsLandingComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly jobsService = inject(JobsService);
  private readonly locationService = inject(LocationService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly seoService = inject(SeoService);
  private readonly savedItemsService = inject(SavedItemsService);
  private readonly likedJobsService = inject(LikedJobsService);
  readonly i18n = inject(I18nService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly jobs = signal<PrivateJobRecord[]>([]);
  readonly selectedJob = signal<PrivateJobRecord | null>(null);
  readonly selectedSlug = signal<string | null>(null);
  readonly mobileDetailOpen = signal(false);
  readonly saveBusy = signal(false);
  readonly saveGuestPrompt = signal(false);
  readonly saveMessage = signal<string | null>(null);
  readonly likeBusy = signal(false);
  readonly likeGuestPrompt = signal(false);
  readonly likeMessage = signal<string | null>(null);
  readonly applyClickMessage = signal<string | null>(null);
  readonly coverNote = signal('');
  readonly screeningAnswersMap = signal<Record<string, string>>({});
  readonly submittingApplication = signal(false);
  readonly cards = signal<ListingCardData[]>([]);
  private lastUrlFilterSignature = '';

  // Multi-select skills filter
  readonly selectedSkillIds = signal<string[]>([]);
  readonly skillQuery = signal('');
  readonly filteredSkillOptions = computed(() => {
    const q = this.skillQuery().trim().toLowerCase();
    const list = this.skills();
    if (!q) return list.slice(0, 15);
    return list.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 15);
  });

  // Debounced What / Where autocomplete
  readonly whatSuggestions = signal<Array<{ label: string; value: string; kind: string }>>([]);
  readonly whereSuggestions = signal<Array<{ label: string; value: string; kind: string }>>([]);
  readonly whatLoading = signal(false);
  readonly whereLoading = signal(false);
  readonly whatError = signal<string | null>(null);
  readonly whereError = signal<string | null>(null);
  readonly whatOpen = signal(false);
  readonly whereOpen = signal(false);
  readonly whatActiveIndex = signal(-1);
  readonly whereActiveIndex = signal(-1);
  private whatDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private whereDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly platformId = inject(PLATFORM_ID);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  readonly locations = signal<LocationNode[]>([]);
  readonly categories = signal<CategoryRecord[]>([]);
  readonly skills = signal<SkillRecord[]>([]);
  readonly mobileFiltersOpen = signal(false);
  private readonly filterRevision = signal(0);
  readonly openGroups = signal<Record<string, boolean>>({
    location: true,
    experience: true,
    salary: true,
    type: true,
    workMode: true,
    datePosted: true,
    taxonomy: true
  });

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    where: [''],
    countryCode: [''],
    locationId: [''],
    categoryId: [''],
    skillId: [''],
    employmentType: ['' as JobEmploymentType | ''],
    workMode: ['' as JobWorkMode | ''],
    applyMode: ['' as 'EXTERNAL' | 'INTERNAL' | ''],
    experienceYears: [''],
    salaryMin: [''],
    salaryMax: [''],
    salaryCurrency: [''],
    datePostedDays: [''],
    sort: ['newest' as 'relevance' | 'newest' | 'salary_desc' | 'experience_asc']
  });

  readonly activeFilterChips = computed(() => {
    this.filterRevision();
    const raw = this.filterForm.getRawValue();
    const chips: Array<{ key: string; label: string }> = [];
    if (raw.q.trim()) chips.push({ key: 'q', label: `What: ${raw.q.trim()}` });
    if (raw.where.trim()) chips.push({ key: 'where', label: `Where: ${raw.where.trim()}` });
    if (raw.countryCode) chips.push({ key: 'countryCode', label: `Country: ${raw.countryCode}` });
    if (raw.locationId) {
      const loc = this.locations().find((l) => l._id === raw.locationId);
      chips.push({ key: 'locationId', label: `Location: ${loc?.name || 'Selected'}` });
    }
    if (raw.employmentType) chips.push({ key: 'employmentType', label: raw.employmentType.replace('_', ' ') });
    if (raw.workMode) chips.push({ key: 'workMode', label: raw.workMode });
    if (raw.applyMode === 'INTERNAL') chips.push({ key: 'applyMode', label: 'Easily Apply' });
    if (raw.experienceYears !== '') chips.push({ key: 'experienceYears', label: `${raw.experienceYears}+ yrs exp` });
    if (raw.salaryMin !== '') chips.push({ key: 'salaryMin', label: `Min Salary: ${raw.salaryCurrency || ''} ${raw.salaryMin}`.trim() });
    if (raw.salaryMax !== '') chips.push({ key: 'salaryMax', label: `Max Salary: ${raw.salaryCurrency || ''} ${raw.salaryMax}`.trim() });
    if (raw.datePostedDays) chips.push({ key: 'datePostedDays', label: `Last ${raw.datePostedDays}d` });
    if (raw.categoryId) {
      const cat = this.categories().find((c) => c._id === raw.categoryId);
      chips.push({ key: 'categoryId', label: `Industry: ${cat?.name || 'Selected'}` });
    }
    for (const skId of this.selectedSkillIds()) {
      const sk = this.skills().find((s) => s._id === skId);
      chips.push({ key: `skill:${skId}`, label: `Skill: ${sk?.name || 'Selected'}` });
    }
    return chips;
  });

  toggleGroup(group: string): void {
    this.openGroups.update((curr) => ({ ...curr, [group]: !curr[group] }));
  }

  toggleSkillSelection(skillId: string): void {
    this.selectedSkillIds.update((list) =>
      list.includes(skillId) ? list.filter((id) => id !== skillId) : [...list, skillId]
    );
    this.loadJobs(1);
  }

  isSkillSelected(skillId: string): boolean {
    return this.selectedSkillIds().includes(skillId);
  }

  removeChip(key: string): void {
    if (key.startsWith('skill:')) {
      const id = key.slice(6);
      this.selectedSkillIds.update((list) => list.filter((s) => s !== id));
      this.loadJobs(1);
      return;
    }
    const ctrl = this.filterForm.get(key);
    if (ctrl) {
      ctrl.setValue('');
      if (key === 'countryCode') {
        this.locations.set([]);
        this.filterForm.controls.locationId.setValue('');
      }
      this.loadJobs(1);
    }
  }

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Global Private Jobs — Global Career Platform',
      description: 'Search verified private-sector opportunities across India, USA, UAE, UK, Russia, and remote roles.',
      canonicalPath: '/jobs'
    });

    this.savedItemsService.ensureLoaded();
    this.likedJobsService.ensureLoaded();
    this.loadFilterLookups();

    this.route.queryParamMap.subscribe((qp) => {
      const page = Math.max(1, Number(qp.get('page') || 1) || 1);
      const selected = qp.get('selected');
      this.selectedSlug.set(selected);

      const skillIdsParam = qp.get('skillIds') || qp.get('skillId') || '';
      const parsedSkills = skillIdsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      this.selectedSkillIds.set(parsedSkills);

      const incoming = {
        q: qp.get('q') || '',
        where: qp.get('where') || '',
        countryCode: qp.get('countryCode') || '',
        locationId: qp.get('locationId') || '',
        categoryId: qp.get('categoryId') || '',
        skillId: qp.get('skillId') || '',
        employmentType: (qp.get('employmentType') || '') as JobEmploymentType | '',
        workMode: (qp.get('workMode') || '') as JobWorkMode | '',
        applyMode: (qp.get('applyMode') || '') as 'EXTERNAL' | 'INTERNAL' | '',
        experienceYears: qp.get('experienceYears') || '',
        salaryMin: qp.get('salaryMin') || '',
        salaryMax: qp.get('salaryMax') || '',
        salaryCurrency: qp.get('salaryCurrency') || '',
        datePostedDays: qp.get('datePostedDays') || '',
        sort: (qp.get('sort') as 'relevance' | 'newest' | 'salary_desc' | 'experience_asc') || 'newest'
      };
      const sig = JSON.stringify({ ...incoming, skillIds: parsedSkills, page });

      if (sig === this.lastUrlFilterSignature && this.jobs().length > 0) {
        if (selected) {
          const found = this.jobs().find((j) => j.slug === selected);
          if (found && this.selectedJob()?._id !== found._id) {
            this.selectedJob.set(found);
          }
        }
        return;
      }

      this.lastUrlFilterSignature = sig;
      this.filterForm.patchValue(incoming, { emitEvent: false });
      if (incoming.countryCode && this.locations().length === 0) {
        this.loadLocations(incoming.countryCode);
      }
      this.loadJobs(page, false);
    });
  }

  onCountryChange(): void {
    const code = this.filterForm.controls.countryCode.value;
    if (code) {
      this.siteContext.setCountry(code);
      this.filterForm.controls.locationId.setValue('');
      this.loadLocations(code);
    } else {
      this.locations.set([]);
    }
    this.loadJobs(1);
  }

  loadFilterLookups(): void {
    const code = this.filterForm.controls.countryCode.value;
    if (code) {
      this.loadLocations(code);
    }
    this.taxonomyService.listCategories({ portal: 'PRIVATE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });
    this.taxonomyService.listSkills({ limit: 50 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.skills.set([])
    });
  }

  loadLocations(countryCode: string): void {
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }

  loadJobs(page: number, syncUrl = true): void {
    this.filterRevision.update((n) => n + 1);
    const raw = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    if (syncUrl) {
      const sigObj = { ...raw, skillIds: this.selectedSkillIds(), page };
      this.lastUrlFilterSignature = JSON.stringify(sigObj);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: raw.q.trim() || null,
          where: raw.where.trim() || null,
          countryCode: raw.countryCode || null,
          locationId: raw.locationId || null,
          categoryId: raw.categoryId || null,
          skillIds: this.selectedSkillIds().length > 0 ? this.selectedSkillIds().join(',') : null,
          skillId: null,
          employmentType: raw.employmentType || null,
          workMode: raw.workMode || null,
          applyMode: raw.applyMode || null,
          experienceYears: raw.experienceYears !== '' ? raw.experienceYears : null,
          salaryMin: raw.salaryMin !== '' ? raw.salaryMin : null,
          salaryMax: raw.salaryMax !== '' ? raw.salaryMax : null,
          salaryCurrency: raw.salaryCurrency.trim() || null,
          datePostedDays: raw.datePostedDays || null,
          sort: raw.sort !== 'newest' ? raw.sort : null,
          page: page > 1 ? page : null,
          selected: null
        },
        queryParamsHandling: 'merge'
      });
    }

    let publishedAfter: string | undefined;
    if (raw.datePostedDays) {
      const days = Number(raw.datePostedDays);
      if (Number.isFinite(days) && days > 0) {
        publishedAfter = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      }
    }

    let resolvedCountryCode = raw.countryCode || undefined;
    let resolvedLocationId = raw.locationId || undefined;
    let resolvedWorkMode = raw.workMode || undefined;
    let resolvedQ = raw.q.trim();

    const whereTrim = raw.where.trim();
    if (whereTrim) {
      const lower = whereTrim.toLowerCase();
      if (lower === 'remote') {
        resolvedWorkMode = resolvedWorkMode || 'REMOTE';
      } else {
        const matchedCountry = this.siteContext
          .countries()
          .find((c) => c.code.toLowerCase() === lower || c.name.toLowerCase() === lower);
        if (matchedCountry) {
          resolvedCountryCode = resolvedCountryCode || matchedCountry.code;
        } else {
          const matchedLocation = this.locations().find((l) => l.name.toLowerCase() === lower);
          if (matchedLocation) {
            resolvedLocationId = resolvedLocationId || matchedLocation._id;
          } else {
            resolvedQ = [resolvedQ, whereTrim].filter(Boolean).join(' ');
          }
        }
      }
    }

    const mergedSkillIds = this.selectedSkillIds().length > 0
      ? this.selectedSkillIds().join(',')
      : raw.skillId || undefined;

    this.jobsService
      .listPublicJobs({
        q: resolvedQ || undefined,
        countryCode: resolvedCountryCode,
        locationId: resolvedLocationId,
        categoryId: raw.categoryId || undefined,
        skillIds: mergedSkillIds,
        employmentType: raw.employmentType || undefined,
        workMode: resolvedWorkMode,
        applyMode: raw.applyMode || undefined,
        experienceYears: raw.experienceYears !== '' ? Number(raw.experienceYears) : null,
        salaryMin: raw.salaryMin !== '' ? Number(raw.salaryMin) : null,
        salaryMax: raw.salaryMax !== '' ? Number(raw.salaryMax) : null,
        salaryCurrency: raw.salaryCurrency.trim() || undefined,
        publishedAfter,
        sort: raw.sort,
        page,
        limit: 10
      })
      .subscribe({
        next: (res) => {
          this.jobs.set(res.items);
          this.cards.set(res.items.map((j) => this.toCard(j)));
          this.meta.set(res.meta);
          const wantedSlug = this.selectedSlug();
          const matched = (wantedSlug && res.items.find((j) => j.slug === wantedSlug)) || res.items[0] || null;
          this.selectedJob.set(matched);
          this.selectedSlug.set(matched ? matched.slug : null);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load private jobs.');
          this.loading.set(false);
        }
      });
  }

  onPageChange(page: number): void {
    this.selectedSlug.set(null);
    this.mobileDetailOpen.set(false);
    this.loadJobs(page, true);
    if (isPlatformBrowser(this.platformId) && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  selectJob(job: PrivateJobRecord, openMobile = true): void {
    this.selectedJob.set(job);
    this.selectedSlug.set(job.slug);
    this.applyClickMessage.set(null);
    this.saveMessage.set(null);
    this.saveGuestPrompt.set(false);
    this.coverNote.set('');
    this.screeningAnswersMap.set({});
    if (openMobile) {
      this.mobileDetailOpen.set(true);
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { selected: job.slug },
      queryParamsHandling: 'merge'
    });
  }

  closeMobileDetail(): void {
    this.mobileDetailOpen.set(false);
  }

  isSaved(jobId: string): boolean {
    return this.savedItemsService.isSaved('JOB', jobId);
  }

  onToggleSave(jobId: string, event?: Event): void {
    event?.stopPropagation();
    if (this.saveBusy()) return;
    this.saveBusy.set(true);
    this.saveGuestPrompt.set(false);
    this.saveMessage.set(null);

    this.savedItemsService.toggleSave('JOB', jobId).subscribe({
      next: (res) => {
        this.saveBusy.set(false);
        if (res.requiresAuth) {
          this.saveGuestPrompt.set(true);
          return;
        }
        this.saveMessage.set(
          res.saved
            ? 'Job saved. View it anytime in Dashboard → Saved Items.'
            : 'Job removed from your saved items.'
        );
      },
      error: (err) => {
        this.saveBusy.set(false);
        this.saveMessage.set(err?.error?.error?.message || 'Unable to update saved state.');
      }
    });
  }

  setScreeningAnswer(questionId: string, value: string): void {
    this.screeningAnswersMap.update((prev) => ({ ...prev, [questionId]: value }));
  }

  onApplySelected(record: PrivateJobRecord, event?: Event): void {
    if (!this.authService.isAuthenticated()) {
      event?.preventDefault();
      void this.router.navigate(['/auth/login'], {
        queryParams: {
          returnUrl: `/jobs/detail/${record.slug}`,
          applyJobId: record._id,
          intent: 'apply'
        }
      });
      return;
    }

    if (record.applyMode === 'INTERNAL') {
      if (!this.authService.hasRole(['CANDIDATE'])) {
        this.applyClickMessage.set('Only candidate accounts can submit internal job applications.');
        return;
      }
      const answers = (record.screeningQuestions || [])
        .map((q) => ({
          questionId: q.questionId,
          answer: (this.screeningAnswersMap()[q.questionId] || '').trim()
        }))
        .filter((a) => a.answer.length > 0);
      this.submittingApplication.set(true);
      this.applyClickMessage.set(null);
      this.jobsService.applyInternalJob(record.slug, this.coverNote().trim() || null, answers).subscribe({
        next: () => {
          this.submittingApplication.set(false);
          this.coverNote.set('');
          this.screeningAnswersMap.set({});
          this.applyClickMessage.set(
            'Application submitted. You can track it in Dashboard → My Applications.'
          );
        },
        error: (err) => {
          this.submittingApplication.set(false);
          this.applyClickMessage.set(err?.error?.error?.message || 'Unable to submit application.');
        }
      });
      return;
    }

    this.jobsService.recordApplyClick(record.slug).subscribe({
      next: (res) => {
        if (res.applicationStatus === 'APPLICATION_LINK_OPENED') {
          this.applyClickMessage.set(
            'External application link opened and recorded in your Applications history (status: APPLICATION_LINK_OPENED).'
          );
        }
      },
      error: () => {}
    });
  }

  ngOnDestroy(): void {
    if (this.whatDebounceTimer) clearTimeout(this.whatDebounceTimer);
    if (this.whereDebounceTimer) clearTimeout(this.whereDebounceTimer);
  }

  onWhatInput(value: string): void {
    this.whatOpen.set(true);
    this.whatActiveIndex.set(-1);
    if (this.whatDebounceTimer) clearTimeout(this.whatDebounceTimer);
    const trimmed = value.trim();
    if (!trimmed) {
      this.whatSuggestions.set([]);
      this.whatLoading.set(false);
      this.whatError.set(null);
      return;
    }
    this.whatLoading.set(true);
    this.whatError.set(null);
    this.whatDebounceTimer = setTimeout(() => {
      this.jobsService.autocomplete('what', trimmed).subscribe({
        next: (items) => {
          this.whatSuggestions.set(items);
          this.whatLoading.set(false);
        },
        error: () => {
          this.whatSuggestions.set([]);
          this.whatError.set('Unable to load suggestions.');
          this.whatLoading.set(false);
        }
      });
    }, 250);
  }

  onWhereInput(value: string): void {
    this.whereOpen.set(true);
    this.whereActiveIndex.set(-1);
    if (this.whereDebounceTimer) clearTimeout(this.whereDebounceTimer);
    const trimmed = value.trim();
    if (!trimmed) {
      this.whereSuggestions.set([]);
      this.whereLoading.set(false);
      this.whereError.set(null);
      return;
    }
    this.whereLoading.set(true);
    this.whereError.set(null);
    this.whereDebounceTimer = setTimeout(() => {
      this.jobsService.autocomplete('where', trimmed).subscribe({
        next: (items) => {
          this.whereSuggestions.set(items);
          this.whereLoading.set(false);
        },
        error: () => {
          this.whereSuggestions.set([]);
          this.whereError.set('Unable to load locations.');
          this.whereLoading.set(false);
        }
      });
    }, 250);
  }

  selectSuggestion(type: 'what' | 'where', value: string): void {
    if (type === 'what') {
      this.filterForm.controls.q.setValue(value);
      this.whatOpen.set(false);
      this.whatActiveIndex.set(-1);
    } else {
      this.filterForm.controls.where.setValue(value);
      this.whereOpen.set(false);
      this.whereActiveIndex.set(-1);
    }
    this.loadJobs(1);
  }

  onAutocompleteKeydown(type: 'what' | 'where', event: KeyboardEvent): void {
    const list = type === 'what' ? this.whatSuggestions() : this.whereSuggestions();
    const activeSig = type === 'what' ? this.whatActiveIndex : this.whereActiveIndex;
    const openSig = type === 'what' ? this.whatOpen : this.whereOpen;

    if (event.key === 'Escape') {
      openSig.set(false);
      activeSig.set(-1);
      return;
    }
    if (!openSig() || list.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeSig.set((activeSig() + 1) % list.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeSig.set((activeSig() - 1 + list.length) % list.length);
    } else if (event.key === 'Enter' && activeSig() >= 0) {
      event.preventDefault();
      const chosen = list[activeSig()];
      if (chosen) this.selectSuggestion(type, chosen.value);
    }
  }

  closeAutocompleteLater(type: 'what' | 'where'): void {
    setTimeout(() => {
      if (type === 'what') this.whatOpen.set(false);
      else this.whereOpen.set(false);
    }, 150);
  }

  isLiked(jobId: string): boolean {
    return this.likedJobsService.isLiked(jobId);
  }

  onToggleLike(jobId: string, event?: Event): void {
    event?.stopPropagation();
    if (this.likeBusy()) return;
    this.likeBusy.set(true);
    this.likeGuestPrompt.set(false);
    this.likeMessage.set(null);

    this.likedJobsService.toggleLike(jobId).subscribe({
      next: (res) => {
        this.likeBusy.set(false);
        if (res.requiresAuth) {
          this.likeGuestPrompt.set(true);
          return;
        }
        this.likeMessage.set(
          res.liked
            ? 'Job liked. View it anytime in Dashboard → Liked Jobs.'
            : 'Job removed from your liked jobs.'
        );
      },
      error: (err) => {
        this.likeBusy.set(false);
        this.likeMessage.set(err?.error?.error?.message || 'Unable to update liked state.');
      }
    });
  }

  formatJobLocation(job: PrivateJobRecord): string {
    if (job.workMode === 'REMOTE') {
      return job.workLocation || `Remote (${job.countryCode})`;
    }
    const parts = [
      job.city,
      job.stateRegion,
      job.locationIds?.map((l) => l.name).join(', '),
      job.countryCode
    ].filter((v) => Boolean(v && v.trim()));
    return Array.from(new Set(parts)).join(', ');
  }

  formatJobSalary(job: PrivateJobRecord): string | null {
    if (job.salaryVisible === false) return null;
    if (job.salaryMin === null || job.salaryMin === undefined) return null;
    const periodMap: Record<string, string> = {
      HOURLY: '/hr',
      MONTHLY: '/mo',
      YEARLY: '/yr'
    };
    const suffix = job.salaryPeriod ? periodMap[job.salaryPeriod] || '' : '';
    return `${job.salaryCurrency || ''} ${job.salaryMin}${job.salaryMax ? ' - ' + job.salaryMax : '+'}${suffix}`.trim();
  }

  formatWorkMode(mode: JobWorkMode): string {
    const map: Record<JobWorkMode, string> = {
      REMOTE: 'Remote',
      HYBRID: 'Hybrid',
      ONSITE: 'On-site'
    };
    return map[mode] || mode;
  }

  formatEmploymentType(type: JobEmploymentType): string {
    const map: Record<JobEmploymentType, string> = {
      FULL_TIME: 'Full-time',
      PART_TIME: 'Part-time',
      CONTRACT: 'Contract',
      INTERNSHIP: 'Internship'
    };
    return map[type] || type.replace('_', ' ');
  }

  resetFilters(): void {
    this.filterForm.reset({
      q: '',
      where: '',
      countryCode: '',
      locationId: '',
      categoryId: '',
      skillId: '',
      employmentType: '',
      workMode: '',
      applyMode: '',
      experienceYears: '',
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: '',
      datePostedDays: '',
      sort: 'newest'
    });
    this.selectedSkillIds.set([]);
    this.skillQuery.set('');
    this.locations.set([]);
    this.mobileFiltersOpen.set(false);
    this.loadJobs(1);
  }

  private toCard(job: PrivateJobRecord): ListingCardData {
    const loc =
      job.workMode === 'REMOTE'
        ? `Remote (${job.countryCode})`
        : job.locationIds?.map((l) => l.name).join(', ') || job.countryCode;

    const salaryLabel =
      job.salaryMin !== null && job.salaryMin !== undefined
        ? `${job.salaryCurrency || ''} ${job.salaryMin}${job.salaryMax ? '-' + job.salaryMax : '+'}`.trim()
        : undefined;

    const workModeMap: Record<string, string> = {
      REMOTE: 'Remote',
      HYBRID: 'Hybrid',
      ONSITE: 'On-site'
    };
    const employmentTypeMap: Record<string, string> = {
      FULL_TIME: 'Full-time',
      PART_TIME: 'Part-time',
      CONTRACT: 'Contract',
      INTERNSHIP: 'Internship'
    };

    return {
      itemType: 'JOB',
      itemId: job._id,
      title: job.title,
      organization: job.companyName,
      companyLogoUrl:
        typeof job.employerId === 'object' && job.employerId !== null
          ? (job.employerId.logoUrl ?? null)
          : null,
      portalLabel: 'Private Jobs',
      countryCode: job.countryCode,
      locationLabel: loc,
      publishedLabel: job.publishedAt
        ? `Posted ${new Date(job.publishedAt).toLocaleDateString()}`
        : undefined,
      employmentTypeLabel: employmentTypeMap[job.employmentType] || job.employmentType.replace('_', ' '),
      workModeLabel: workModeMap[job.workMode] || job.workMode,
      experienceLabel: `${job.experienceMinYears}${job.experienceMaxYears ? '-' + job.experienceMaxYears : '+'} yrs exp`,
      salaryLabel,
      skills: job.skillIds?.map((s) => s.name) || [],
      verified: job.verificationStatus === 'VERIFIED',
      verifiedAt: null,
      route: `/jobs/detail/${job.slug}`,
      actionLabel: 'View Details / Apply'
    };
  }
}
