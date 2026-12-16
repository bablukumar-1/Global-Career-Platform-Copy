import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GOV_SECTIONS, GovPostRecord, GovService } from '../../../core/services/gov.service';
import { I18nService } from '../../../core/services/i18n.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-gov-landing',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    ListingCardComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    TranslatePipe
  ],
  templateUrl: './gov-landing.component.html',
  styleUrl: './gov-landing.component.css'
})
export class GovLandingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly govService = inject(GovService);
  private readonly seoService = inject(SeoService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly sections = GOV_SECTIONS;
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly latestCards = signal<ListingCardData[]>([]);
  readonly deadlineCards = signal<ListingCardData[]>([]);

  readonly searchForm = this.fb.nonNullable.group({
    q: [''],
    section: ['jobs']
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const country = params.get('country');
      if (country) {
        this.siteContext.setCountry(country);
      }
      this.updateSeo();
      this.loadHighlights();
    });
  }

  onCountryChange(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    this.siteContext.setCountry(code);
    void this.router.navigate(['/gov', code.toLowerCase()]);
  }

  onSearchSubmit(): void {
    const { q, section } = this.searchForm.getRawValue();
    const country = this.siteContext.selectedCountryCode().toLowerCase();
    void this.router.navigate(['/gov', country, section], {
      queryParams: { q: q.trim() || null }
    });
  }

  loadHighlights(): void {
    const countryCode = this.siteContext.selectedCountryCode();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.loadTabPosts(this.activeTabSegment());
    this.govService.listPublicPosts({ countryCode, sort: 'latest', limit: 6 }).subscribe({
      next: (latestRes) => {
        this.latestCards.set(latestRes.items.map((p) => this.toCard(p)));
        this.govService.listPublicPosts({ countryCode, sort: 'deadline', limit: 4 }).subscribe({
          next: (deadlineRes) => {
            this.deadlineCards.set(
              deadlineRes.items
                .filter((p) => Boolean(p.lastDate))
                .map((p) => this.toCard(p))
            );
            this.loading.set(false);
          },
          error: () => {
            this.loading.set(false);
          }
        });
      },
      error: (err) => {
        this.errorMessage.set(
          err?.error?.error?.message || 'Unable to load Government Portal listings.'
        );
        this.loading.set(false);
      }
    });
  }

  readonly activeTabSegment = signal<string>('jobs');
  readonly tabPosts = signal<GovPostRecord[]>([]);
  readonly tabLoading = signal<boolean>(false);
  readonly tabError = signal<string | null>(null);

  readonly govTabs: ReadonlyArray<{ segment: string; postType: GovPostRecord['postType']; label: string }> = [
    { segment: 'jobs', postType: 'JOB', label: 'Latest Jobs' },
    { segment: 'results', postType: 'RESULT', label: 'Results' },
    { segment: 'admit-cards', postType: 'ADMIT_CARD', label: 'Admit Cards' },
    { segment: 'answer-keys', postType: 'ANSWER_KEY', label: 'Answer Keys' },
    { segment: 'admissions', postType: 'ADMISSION', label: 'Admissions' },
    { segment: 'scholarships', postType: 'SCHOLARSHIP', label: 'Scholarships' },
    { segment: 'exam-calendars', postType: 'EXAM_CALENDAR', label: 'Exam Calendar' },
    { segment: 'notifications', postType: 'NOTIFICATION', label: 'Notifications' }
  ];

  readonly activeTab = computed(
    () => this.govTabs.find((t) => t.segment === this.activeTabSegment()) || this.govTabs[0]
  );

  selectTab(segment: string): void {
    this.activeTabSegment.set(segment);
    this.loadTabPosts(segment);
  }

  loadTabPosts(segment = this.activeTabSegment()): void {
    const tab = this.govTabs.find((t) => t.segment === segment) || this.govTabs[0];
    this.tabLoading.set(true);
    this.tabError.set(null);
    this.govService
      .listPublicPosts({
        countryCode: this.siteContext.selectedCountryCode(),
        postType: tab.postType,
        sort: 'latest',
        limit: 15
      })
      .subscribe({
        next: (res) => {
          this.tabPosts.set(res.items);
          this.tabLoading.set(false);
        },
        error: (err) => {
          this.tabError.set(err?.error?.error?.message || `Unable to load ${tab.label}.`);
          this.tabLoading.set(false);
        }
      });
  }

  private updateSeo(): void {
    const country = this.siteContext.selectedCountry();
    this.seoService.updateMeta({
      title: `Government Jobs & Information (${country.name}) — Global Career Platform`,
      description: `Verified government jobs, exam results, admit cards, answer keys, scholarships, and admissions for ${country.name}.`,
      canonicalPath: `/gov/${country.code.toLowerCase()}`
    });
  }

  private toCard(post: GovPostRecord): ListingCardData {
    const section = this.govService.getSectionByPostType(post.postType);
    const locationText = post.isNational
      ? 'National'
      : post.locationIds?.map((l) => l.name).join(', ') || post.countryCode;

    return {
      title: post.title,
      organization: post.departmentName,
      portalLabel: section.label,
      countryCode: post.countryCode,
      locationLabel: locationText,
      dateLabel: post.lastDate ? `Last Date: ${new Date(post.lastDate).toLocaleDateString()}` : undefined,
      verified: Boolean(post.verifiedAt),
      verifiedAt: post.verifiedAt ? new Date(post.verifiedAt).toLocaleDateString() : null,
      tags: post.qualification ? [post.qualification] : [],
      route: `/gov/${post.countryCode.toLowerCase()}/${section.segment}/${post.slug}`,
      actionLabel: 'View official details'
    };
  }
}
