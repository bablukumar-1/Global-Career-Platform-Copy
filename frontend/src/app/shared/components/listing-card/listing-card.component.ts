import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VerificationBadgeComponent } from '../verification-badge/verification-badge.component';

export interface ListingCardData {
  title: string;
  organization: string;
  portalLabel: string;
  countryCode: string;
  locationLabel: string;
  dateLabel?: string;
  verified?: boolean;
  verifiedAt?: string | null;
  tags?: string[];
  route: string;
  actionLabel?: string;
}

@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [CommonModule, RouterLink, VerificationBadgeComponent],
  templateUrl: './listing-card.component.html',
  styleUrl: './listing-card.component.css'
})
export class ListingCardComponent {
  @Input({ required: true }) item!: ListingCardData;
}
