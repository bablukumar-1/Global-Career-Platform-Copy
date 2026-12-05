import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { FilterCriteria, FilterPanelComponent } from '../../shared/components/filter-panel/filter-panel.component';

@Component({
  selector: 'app-portal-foundation',
  standalone: true,
  imports: [CommonModule, FilterPanelComponent, EmptyStateComponent],
  templateUrl: './portal-foundation.component.html',
  styleUrl: './portal-foundation.component.css'
})
export class PortalFoundationComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly siteContext = inject(SiteContextService);

  readonly heading = signal('Portal');
  readonly subtitle = signal('');
  readonly showFilters = signal(true);
  readonly activeFilter = signal<FilterCriteria | null>(null);

  ngOnInit(): void {
    this.route.data.subscribe((data) => {
      this.heading.set(data['heading'] || 'Global Career Platform');
      this.subtitle.set(data['subtitle'] || 'Module foundation ready for upcoming milestones.');
      this.showFilters.set(data['showFilters'] !== false);
    });

    this.route.paramMap.subscribe((params) => {
      const country = params.get('country');
      if (country) {
        this.siteContext.setCountry(country);
      }
    });
  }

  onFiltersChange(criteria: FilterCriteria): void {
    this.activeFilter.set(criteria);
    this.siteContext.setCountry(criteria.countryCode);
  }
}
