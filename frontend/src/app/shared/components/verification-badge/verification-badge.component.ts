import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-verification-badge',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './verification-badge.component.html',
  styleUrl: './verification-badge.component.css'
})
export class VerificationBadgeComponent {
  @Input() label = 'Verified Official Source';
  @Input() verifiedAt: string | null = null;
}
