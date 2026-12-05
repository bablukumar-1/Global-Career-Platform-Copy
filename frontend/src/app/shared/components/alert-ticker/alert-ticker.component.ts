import { CommonModule } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface AlertTickerItem {
  id: string;
  title: string;
  route: string;
  portal?: string;
  portalLabel?: string;
  portalRoute?: string;
  priority?: 'URGENT' | 'HIGH' | 'NORMAL';
  categoryLabel?: string;
  countryCode?: string;
  isPinned?: boolean;
}

@Component({
  selector: 'app-alert-ticker',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './alert-ticker.component.html',
  styleUrl: './alert-ticker.component.css'
})
export class AlertTickerComponent {
  @Input() alerts: ReadonlyArray<AlertTickerItem> = [];
  @Input() loading = false;
  @Input() error = false;
  readonly isPaused = signal(false);

  togglePause(): void {
    this.isPaused.update((paused) => !paused);
  }
}
