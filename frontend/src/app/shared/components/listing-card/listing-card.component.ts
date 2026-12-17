import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SavedItemsService, SavedItemType } from '../../../core/services/saved-items.service';
import { JobShareMenuComponent } from '../job-share-menu/job-share-menu.component';
import { VerificationBadgeComponent } from '../verification-badge/verification-badge.component';

export interface ListingCardData {
  itemType?: SavedItemType;
  itemId?: string;
  title: string;
  organization: string;
  companyLogoUrl?: string | null;
  portalLabel: string;
  countryCode: string;
  locationLabel: string;
  dateLabel?: string;
  publishedLabel?: string;
  employmentTypeLabel?: string;
  workModeLabel?: string;
  experienceLabel?: string;
  salaryLabel?: string;
  skills?: string[];
  badgeLabel?: string;
  verified?: boolean;
  verifiedAt?: string | null;
  tags?: string[];
  route: string;
  actionLabel?: string;
}

const AVATAR_TONES: ReadonlyArray<string> = [
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  'bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200'
];

@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [CommonModule, RouterLink, JobShareMenuComponent, VerificationBadgeComponent],
  templateUrl: './listing-card.component.html',
  styleUrl: './listing-card.component.css'
})
export class ListingCardComponent implements OnInit {
  private readonly savedItemsService = inject(SavedItemsService);

  @Input({ required: true }) item!: ListingCardData;
  readonly saveBusy = signal(false);
  readonly guestPrompt = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly logoFailed = signal(false);

  ngOnInit(): void {
    if (this.item.itemType && this.item.itemId) {
      this.savedItemsService.ensureLoaded();
    }
  }

  getInitials(name: string): string {
    const words = (name || 'GC').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'GC';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  getAvatarToneClass(name: string): string {
    let hash = 0;
    for (let i = 0; i < (name || '').length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return AVATAR_TONES[hash % AVATAR_TONES.length];
  }

  visibleSkills(): string[] {
    return (this.item.skills || []).slice(0, 4);
  }

  extraSkillsCount(): number {
    const total = this.item.skills?.length || 0;
    return total > 4 ? total - 4 : 0;
  }

  isSaved(): boolean {
    return this.savedItemsService.isSaved(this.item.itemType ?? 'JOB', this.item.itemId);
  }

  onToggleSave(): void {
    if (!this.item.itemType || !this.item.itemId || this.saveBusy()) {
      return;
    }

    this.saveBusy.set(true);
    this.guestPrompt.set(false);
    this.saveError.set(null);

    this.savedItemsService.toggleSave(this.item.itemType, this.item.itemId).subscribe({
      next: (res) => {
        this.saveBusy.set(false);
        if (res.requiresAuth) {
          this.guestPrompt.set(true);
        }
      },
      error: (err) => {
        this.saveBusy.set(false);
        this.saveError.set(err?.error?.error?.message || 'Unable to update saved state.');
      }
    });
  }
}
