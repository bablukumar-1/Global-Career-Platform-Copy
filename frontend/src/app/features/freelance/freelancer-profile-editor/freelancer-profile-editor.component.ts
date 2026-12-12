import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  FreelanceCertification,
  FreelanceEducation,
  FreelanceLanguage,
  FreelancePortfolioItem,
  FreelancerAvailabilityStatus,
  FreelancerCurrency,
  FreelancerPricingModel,
  FreelancerProfileRecord,
  FreelanceService
} from '../../../core/services/freelance.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { CategoryRecord, SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-freelancer-profile-editor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './freelancer-profile-editor.component.html',
  styleUrl: './freelancer-profile-editor.component.css'
})
export class FreelancerProfileEditorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly freelanceService = inject(FreelanceService);
  private readonly locationService = inject(LocationService);
  private readonly taxonomyService = inject(TaxonomyService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly submitting = signal(false);
  readonly previewOpen = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly usernameStatus = signal<{ available: boolean; reason?: string } | null>(null);

  readonly profile = signal<FreelancerProfileRecord | null>(null);
  readonly missingFields = signal<string[]>([]);
  readonly locations = signal<LocationNode[]>([]);
  readonly categories = signal<CategoryRecord[]>([]);
  readonly skills = signal<SkillRecord[]>([]);

  readonly selectedCategoryIds = signal<string[]>([]);
  readonly selectedSkillIds = signal<string[]>([]);
  readonly languages = signal<FreelanceLanguage[]>([{ name: 'English', proficiency: 'FLUENT' }]);
  readonly portfolioItems = signal<FreelancePortfolioItem[]>([]);
  readonly educationList = signal<FreelanceEducation[]>([]);
  readonly certificationsList = signal<FreelanceCertification[]>([]);

  readonly form = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-z0-9][a-z0-9-]{2,39}$/)]],
    profilePhotoUrl: [''],
    headline: [''],
    bio: [''],
    countryCode: [this.siteContext.selectedCountryCode()],
    locationId: [''],
    experienceYears: [0],
    pricingModel: ['HOURLY' as FreelancerPricingModel],
    hourlyRate: [''],
    fixedStartingPrice: [''],
    currency: ['USD' as FreelancerCurrency],
    availabilityStatus: ['AVAILABLE' as FreelancerAvailabilityStatus],
    isPublic: [true]
  });

  ngOnInit(): void {
    const user = this.authService.currentUser();
    if (user) {
      this.form.patchValue({
        displayName: user.fullName,
        countryCode: user.countryCode || this.siteContext.selectedCountryCode()
      });
    }

    this.taxonomyService.listCategories({ portal: 'FREELANCE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });
    this.taxonomyService.listSkills({ limit: 100 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.skills.set([])
    });

    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService.getOwnProfile().subscribe({
      next: (res) => {
        this.profile.set(res.profile);
        this.missingFields.set(res.missingFields);
        if (res.profile) {
          this.patchFromProfile(res.profile);
        } else {
          this.loadLocations(this.form.controls.countryCode.value);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelancer profile.');
        this.loading.set(false);
      }
    });
  }

  private patchFromProfile(prof: FreelancerProfileRecord): void {
    const locId =
      prof.locationId && typeof prof.locationId === 'object'
        ? prof.locationId._id
        : (prof.locationId ?? '');
    this.form.patchValue({
      displayName: prof.displayName,
      username: prof.username,
      profilePhotoUrl: prof.profilePhotoUrl || '',
      headline: prof.headline || '',
      bio: prof.bio || '',
      countryCode: prof.countryCode,
      locationId: locId,
      experienceYears: prof.experienceYears ?? 0,
      pricingModel: prof.pricingModel,
      hourlyRate: prof.hourlyRate !== null && prof.hourlyRate !== undefined ? String(prof.hourlyRate) : '',
      fixedStartingPrice:
        prof.fixedStartingPrice !== null && prof.fixedStartingPrice !== undefined
          ? String(prof.fixedStartingPrice)
          : '',
      currency: prof.currency,
      availabilityStatus: prof.availabilityStatus,
      isPublic: prof.isPublic
    });
    this.selectedCategoryIds.set(
      (prof.categoryIds || []).map((c) => (typeof c === 'object' ? c._id : c))
    );
    this.selectedSkillIds.set((prof.skillIds || []).map((s) => (typeof s === 'object' ? s._id : s)));
    this.languages.set(prof.languages?.length ? [...prof.languages] : []);
    this.portfolioItems.set(prof.portfolioItems?.length ? [...prof.portfolioItems] : []);
    this.educationList.set(prof.education?.length ? [...prof.education] : []);
    this.certificationsList.set(prof.certifications?.length ? [...prof.certifications] : []);
    this.loadLocations(prof.countryCode);
  }

  onCountryChange(): void {
    const code = this.form.controls.countryCode.value;
    this.form.controls.locationId.setValue('');
    this.loadLocations(code);
  }

  loadLocations(countryCode: string): void {
    if (!countryCode) {
      this.locations.set([]);
      return;
    }
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }

  onCheckUsername(): void {
    const username = this.form.controls.username.value.trim().toLowerCase();
    if (!username || this.form.controls.username.invalid) {
      this.usernameStatus.set({ available: false, reason: 'Use 3-40 lowercase letters, numbers, or hyphens.' });
      return;
    }
    this.freelanceService.checkUsername(username).subscribe({
      next: (res) => this.usernameStatus.set(res),
      error: () => this.usernameStatus.set(null)
    });
  }

  toggleSelection(listSignal: typeof this.selectedCategoryIds, id: string, max: number): void {
    listSignal.update((curr) => {
      if (curr.includes(id)) {
        return curr.filter((x) => x !== id);
      }
      return curr.length >= max ? curr : [...curr, id];
    });
  }

  addLanguage(): void {
    if (this.languages().length < 10) {
      this.languages.update((l) => [...l, { name: '', proficiency: 'CONVERSATIONAL' }]);
    }
  }
  removeLanguage(idx: number): void {
    this.languages.update((l) => l.filter((_, i) => i !== idx));
  }

  addPortfolioItem(): void {
    if (this.portfolioItems().length < 10) {
      this.portfolioItems.update((items) => [
        ...items,
        { title: '', description: '', projectUrl: null, repositoryUrl: null, imageUrl: null, skillsUsed: [] }
      ]);
    }
  }
  removePortfolioItem(idx: number): void {
    this.portfolioItems.update((items) => items.filter((_, i) => i !== idx));
  }

  addEducation(): void {
    if (this.educationList().length < 10) {
      this.educationList.update((items) => [
        ...items,
        { institution: '', degree: '', fieldOfStudy: '', startYear: null, endYear: null }
      ]);
    }
  }
  removeEducation(idx: number): void {
    this.educationList.update((items) => items.filter((_, i) => i !== idx));
  }

  addCertification(): void {
    if (this.certificationsList().length < 10) {
      this.certificationsList.update((items) => [
        ...items,
        { name: '', issuer: '', issueYear: null, credentialUrl: null }
      ]);
    }
  }
  removeCertification(idx: number): void {
    this.certificationsList.update((items) => items.filter((_, i) => i !== idx));
  }

  onSave(submitForReview = false): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Please fix the highlighted fields before saving.');
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);

    this.freelanceService
      .upsertOwnProfile({
        displayName: raw.displayName.trim(),
        username: raw.username.trim().toLowerCase(),
        profilePhotoUrl: raw.profilePhotoUrl.trim() || null,
        headline: raw.headline.trim(),
        bio: raw.bio.trim(),
        countryCode: raw.countryCode,
        locationId: raw.locationId || null,
        experienceYears: Number(raw.experienceYears) || 0,
        categoryIds: this.selectedCategoryIds(),
        skillIds: this.selectedSkillIds(),
        languages: this.languages().filter((l) => l.name.trim().length >= 2),
        pricingModel: raw.pricingModel,
        hourlyRate: raw.hourlyRate !== '' ? Number(raw.hourlyRate) : null,
        fixedStartingPrice: raw.fixedStartingPrice !== '' ? Number(raw.fixedStartingPrice) : null,
        currency: raw.currency,
        availabilityStatus: raw.availabilityStatus,
        portfolioItems: this.portfolioItems()
          .filter((p) => p.title.trim().length >= 2)
          .map((p) => ({
            ...p,
            projectUrl: p.projectUrl?.trim() || null,
            repositoryUrl: p.repositoryUrl?.trim() || null,
            imageUrl: p.imageUrl?.trim() || null
          })),
        education: this.educationList().filter((e) => e.institution.trim() && e.degree.trim()),
        certifications: this.certificationsList()
          .filter((c) => c.name.trim() && c.issuer.trim())
          .map((c) => ({ ...c, credentialUrl: c.credentialUrl?.trim() || null })),
        isPublic: raw.isPublic,
        submitForReview,
        version: this.profile()?.__v
      })
      .subscribe({
        next: (res) => {
          this.profile.set(res.profile);
          this.missingFields.set(res.missingFields);
          if (res.profile) {
            this.patchFromProfile(res.profile);
          }
          this.saving.set(false);
          this.successMessage.set(
            submitForReview
              ? 'Profile saved and submitted for Admin/Owner pre-moderation.'
              : 'Freelancer profile saved successfully.'
          );
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to save freelancer profile.');
        }
      });
  }

  onToggleVisibility(): void {
    const prof = this.profile();
    if (!prof) return;
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.submitting.set(true);

    this.freelanceService
      .updateOwnVisibility({ isPublic: !prof.isPublic, version: prof.__v })
      .subscribe({
        next: (res) => {
          this.profile.set(res.profile);
          this.missingFields.set(res.missingFields);
          this.submitting.set(false);
          this.successMessage.set(
            res.profile?.isPublic ? 'Profile visibility set to Public.' : 'Profile hidden from public directory.'
          );
        },
        error: (err) => {
          this.submitting.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update visibility.');
        }
      });
  }

  onResubmit(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.submitting.set(true);
    this.freelanceService.submitOwnProfile().subscribe({
      next: (res) => {
        this.profile.set(res.profile);
        this.missingFields.set(res.missingFields);
        this.submitting.set(false);
        this.successMessage.set('Profile submitted for pre-moderation review.');
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to submit profile.');
      }
    });
  }
}
