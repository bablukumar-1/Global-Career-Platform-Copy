import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { I18nService } from '../../../core/services/i18n.service';

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pagination.component.html',
  styleUrl: './pagination.component.css'
})
export class PaginationComponent {
  readonly i18n = inject(I18nService);
  @Input() currentPage = 1;
  @Input() totalPages = 1;
  @Input() totalItems?: number;
  @Input() pageSize = 10;
  @Output() pageChange = new EventEmitter<number>();

  get shouldRender(): boolean {
    if (this.totalItems !== undefined) {
      return this.totalItems > 0;
    }
    return this.totalPages > 1;
  }

  get rangeStart(): number {
    if (!this.totalItems || this.totalItems <= 0) return 0;
    return (Math.max(1, this.currentPage) - 1) * Math.max(1, this.pageSize) + 1;
  }

  get rangeEnd(): number {
    if (!this.totalItems || this.totalItems <= 0) return 0;
    return Math.min(Math.max(1, this.currentPage) * Math.max(1, this.pageSize), this.totalItems);
  }

  get rangeSummary(): string {
    if (this.totalItems === undefined || this.totalItems <= 0) return '';
    const start = this.rangeStart;
    const end = this.rangeEnd;
    const total = this.totalItems;
    if (this.i18n.isHindi()) {
      const unit = total === 1 ? this.i18n.t('common.jobWord') : this.i18n.t('common.jobsWord');
      return `${total} में से ${start}–${end} ${unit} दिखाई जा रही हैं`;
    }
    const unit = total === 1 ? this.i18n.t('common.jobWord') : this.i18n.t('common.jobsWord');
    return `${this.i18n.t('common.showing')} ${start}–${end} ${this.i18n.t('common.of')} ${total} ${unit}`;
  }

  get pageItems(): Array<number | 'ellipsis'> {
    const total = Math.max(1, this.totalPages);
    const current = Math.min(total, Math.max(1, this.currentPage));
    if (total <= 5) {
      return Array.from({ length: total }, (_, idx) => idx + 1);
    }

    const pages = new Set<number>([1, total, current]);
    if (current <= 2) pages.add(2);
    if (current >= total - 1) pages.add(total - 1);
    const sorted = Array.from(pages)
      .filter((p) => p >= 1 && p <= total)
      .sort((a, b) => a - b);

    const result: Array<number | 'ellipsis'> = [];
    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i];
      if (i > 0 && p - sorted[i - 1] > 1) {
        result.push('ellipsis');
      }
      result.push(p);
    }
    return result;
  }

  goTo(page: number): void {
    if (page >= 1 && page <= this.totalPages && page !== this.currentPage) {
      this.pageChange.emit(page);
    }
  }
}
