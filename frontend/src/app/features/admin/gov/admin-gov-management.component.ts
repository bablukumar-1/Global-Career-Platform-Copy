import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  GOV_SECTIONS,
  GovPostRecord,
  GovPostType,
  GovService,
  GovVerificationStatus
} from '../../../core/services/gov.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-gov-management',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-gov-management.component.html',
  styleUrl: './admin-gov-management.component.css'
})
export class AdminGovManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly govService = inject(GovService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly sections = GOV_SECTIONS;
  readonly heading = signal('Government Portal Management');
  readonly lockedPostType = signal<GovPostType | null>(null);
  readonly queueMode = signal(false);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<GovPostRecord[]>([]);
  readonly statusCounts = signal<Partial<Record<GovVerificationStatus, number>>>({});
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly canWrite = computed(() => this.authService.hasPermission('gov:write'));
  readonly canVerify = computed(() => this.authService.hasPermission('gov:verify'));
  readonly canArchive = computed(() => this.authService.hasPermission('gov:delete'));
  readonly isOwner = computed(() => this.authService.isOwner());

  readonly filterForm = this.fb.nonNullable.group({
    countryCode: [''],
    verificationStatus: [''],
    q: ['']
  });

  readonly createForm = this.fb.nonNullable.group({
    postType: ['JOB' as GovPostType, [Validators.required]],
    title: ['', [Validators.required, Validators.minLength(3)]],
    departmentName: ['', [Validators.required, Validators.minLength(2)]],
    countryCode: ['IN', [Validators.required]],
    isNational: [true],
    qualification: [''],
    lastDate: [''],
    sourceOrganization: ['', [Validators.required, Validators.minLength(2)]],
    sourceUrl: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/i)]],
    officialNotificationUrl: [''],
    officialApplicationUrl: [''],
    submitForVerification: [true]
  });

  ngOnInit(): void {
    this.route.data.subscribe((data) => {
      this.heading.set(data['heading'] || 'Government Portal Management');
      this.lockedPostType.set(data['postType'] ?? null);
      this.queueMode.set(Boolean(data['queueMode']));

      if (data['postType']) {
        this.createForm.controls.postType.setValue(data['postType']);
      }
      if (data['queueMode']) {
        this.filterForm.controls.verificationStatus.setValue('PENDING_VERIFICATION');
      } else {
        this.filterForm.controls.verificationStatus.setValue('');
      }
      this.loadPosts(1);
    });
  }

  loadPosts(page: number): void {
    const { countryCode, verificationStatus, q } = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.govService
      .listAdminPosts({
        countryCode: countryCode || undefined,
        postType: this.lockedPostType() || undefined,
        verificationStatus: (verificationStatus as GovVerificationStatus) || undefined,
        q: q.trim() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.statusCounts.set(res.statusCounts);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(
            err?.error?.error?.message || 'Unable to load government listings.'
          );
          this.loading.set(false);
        }
      });
  }

  onCreate(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.getRawValue();
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.govService
      .createPost({
        postType: raw.postType,
        title: raw.title,
        departmentName: raw.departmentName,
        countryCode: raw.countryCode,
        isNational: raw.isNational,
        qualification: raw.qualification || null,
        lastDate: raw.lastDate || null,
        sourceOrganization: raw.sourceOrganization,
        sourceUrl: raw.sourceUrl,
        officialNotificationUrl: raw.officialNotificationUrl || null,
        officialApplicationUrl: raw.officialApplicationUrl || null,
        submitForVerification: raw.submitForVerification
      })
      .subscribe({
        next: (created) => {
          this.submitting.set(false);
          this.successMessage.set(
            `Listing "${created.title}" created with status ${created.verificationStatus}.`
          );
          this.createForm.patchValue({
            title: '',
            departmentName: '',
            qualification: '',
            lastDate: '',
            sourceOrganization: '',
            sourceUrl: '',
            officialNotificationUrl: '',
            officialApplicationUrl: ''
          });
          this.loadPosts(1);
        },
        error: (err) => {
          this.submitting.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to create listing.');
        }
      });
  }

  runTransition(
    post: GovPostRecord,
    action: 'SUBMIT' | 'VERIFY' | 'REJECT' | 'PUBLISH' | 'ARCHIVE'
  ): void {
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.govService.transitionStatus(post._id, action).subscribe({
      next: (updated) => {
        this.submitting.set(false);
        this.successMessage.set(
          `Listing "${updated.title}" transitioned to ${updated.verificationStatus}.`
        );
        this.loadPosts(this.meta().page);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Status transition failed.');
      }
    });
  }
}
