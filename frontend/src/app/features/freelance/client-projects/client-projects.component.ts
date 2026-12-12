import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import {
  ClientProfileRecord,
  ClientType,
  FreelanceProjectRecord,
  FreelanceService,
  ProjectLifecycleStatus,
  ProjectModerationStatus
} from '../../../core/services/freelance.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-client-projects',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './client-projects.component.html',
  styleUrl: './client-projects.component.css'
})
export class ClientProjectsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly freelanceService = inject(FreelanceService);
  private readonly locationService = inject(LocationService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly profileBusy = signal(false);
  readonly showProfileForm = signal(false);

  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly profileError = signal<string | null>(null);
  readonly profileSuccess = signal<string | null>(null);

  readonly clientProfile = signal<ClientProfileRecord | null>(null);
  readonly locations = signal<LocationNode[]>([]);
  readonly projects = signal<FreelanceProjectRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly moderationFilter = signal<ProjectModerationStatus | ''>('');
  readonly lifecycleFilter = signal<ProjectLifecycleStatus | ''>('');
  readonly searchQuery = signal('');

  readonly closeTarget = signal<FreelanceProjectRecord | null>(null);
  readonly closeReason = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    clientType: ['INDIVIDUAL' as ClientType, [Validators.required]],
    companyName: [''],
    countryCode: ['US', [Validators.required]],
    locationId: [''],
    bio: [''],
    websiteUrl: ['']
  });

  ngOnInit(): void {
    this.loadClientProfile();
    this.loadProjects(1);
  }

  loadClientProfile(): void {
    this.freelanceService.getOwnClientProfile().subscribe({
      next: (profile) => {
        this.clientProfile.set(profile);
        const locId =
          typeof profile.locationId === 'object' && profile.locationId
            ? profile.locationId._id
            : (profile.locationId as string) || '';
        this.profileForm.patchValue({
          displayName: profile.displayName,
          clientType: profile.clientType,
          companyName: profile.companyName || '',
          countryCode: profile.countryCode,
          locationId: locId,
          bio: profile.bio || '',
          websiteUrl: profile.websiteUrl || ''
        });
        if (profile.countryCode) {
          this.loadLocations(profile.countryCode);
        }
      },
      error: (err) => {
        this.profileError.set(err?.error?.error?.message || 'Unable to load client profile.');
      }
    });
  }

  onProfileCountryChange(code: string): void {
    this.profileForm.patchValue({ locationId: '' });
    this.locations.set([]);
    if (code) {
      this.loadLocations(code);
    }
  }

  saveClientProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.profileBusy.set(true);
    this.profileError.set(null);
    this.profileSuccess.set(null);
    const val = this.profileForm.getRawValue();

    this.freelanceService
      .updateOwnClientProfile({
        displayName: val.displayName.trim(),
        clientType: val.clientType,
        companyName: val.clientType === 'COMPANY' ? val.companyName.trim() : null,
        countryCode: val.countryCode,
        locationId: val.locationId || null,
        bio: val.bio.trim(),
        websiteUrl: val.websiteUrl.trim() || null,
        version: this.clientProfile()?.__v
      })
      .subscribe({
        next: (updated) => {
          this.clientProfile.set(updated);
          this.profileSuccess.set('Client profile updated.');
          this.profileBusy.set(false);
          this.showProfileForm.set(false);
        },
        error: (err) => {
          this.profileError.set(err?.error?.error?.message || 'Failed to update client profile.');
          this.profileBusy.set(false);
        }
      });
  }

  loadProjects(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listClientProjects({
        moderationStatus: this.moderationFilter(),
        projectStatus: this.lifecycleFilter(),
        q: this.searchQuery().trim() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.projects.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load your projects.');
          this.loading.set(false);
        }
      });
  }

  submitProject(project: FreelanceProjectRecord): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService.submitClientProject(project._id, project.__v).subscribe({
      next: () => {
        this.successMessage.set(`Project "${project.title}" submitted for moderation (PENDING_REVIEW).`);
        this.busy.set(false);
        this.loadProjects(this.meta().page);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Failed to submit project.');
        this.busy.set(false);
      }
    });
  }

  openCloseModal(project: FreelanceProjectRecord): void {
    this.closeTarget.set(project);
    this.closeReason.set('');
  }

  confirmCloseProject(): void {
    const target = this.closeTarget();
    if (!target) return;
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .closeClientProject(target._id, {
        reason: this.closeReason().trim() || undefined,
        version: target.__v
      })
      .subscribe({
        next: () => {
          this.successMessage.set(`Project "${target.title}" closed.`);
          this.closeTarget.set(null);
          this.busy.set(false);
          this.loadProjects(this.meta().page);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Failed to close project.');
          this.busy.set(false);
        }
      });
  }

  private loadLocations(code: string): void {
    this.locationService.listNodes(code, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }
}
