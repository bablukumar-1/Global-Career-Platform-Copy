import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { SiteContextService } from '../../../core/services/site-context.service';

export interface FilterCriteria {
  query: string;
  countryCode: string;
  portal: string;
}

@Component({
  selector: 'app-filter-panel',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './filter-panel.component.html',
  styleUrl: './filter-panel.component.css'
})
export class FilterPanelComponent {
  private readonly fb = inject(FormBuilder);
  readonly siteContext = inject(SiteContextService);

  @Output() filtersChange = new EventEmitter<FilterCriteria>();

  readonly form = this.fb.nonNullable.group({
    query: [''],
    countryCode: [this.siteContext.selectedCountryCode()],
    portal: ['ALL']
  });

  applyFilters(): void {
    this.filtersChange.emit(this.form.getRawValue());
  }

  resetFilters(): void {
    this.form.reset({
      query: '',
      countryCode: this.siteContext.selectedCountryCode(),
      portal: 'ALL'
    });
    this.filtersChange.emit(this.form.getRawValue());
  }
}
