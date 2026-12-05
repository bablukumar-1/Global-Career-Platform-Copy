import { CommonModule } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface AlertTickerItem {
  id: string;
  title: string;
  route: string;
  priority: 'URGENT' | 'HIGH' | 'NORMAL';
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
  readonly isPaused = signal(false);

  togglePause(): void {
    this.isPaused.update((paused) => !paused);
  }
}
