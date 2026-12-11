import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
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
export class AlertTickerComponent implements OnChanges {
  @Input() alerts: ReadonlyArray<AlertTickerItem> = [];
  @Input() loading = false;
  @Input() error = false;
  readonly isPaused = signal(false);
  readonly loopItems = signal<ReadonlyArray<AlertTickerItem>>([]);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['alerts']) {
      this.loopItems.set(this.buildLoopItems(this.alerts));
    }
  }

  togglePause(): void {
    this.isPaused.update((paused) => !paused);
  }

  private buildLoopItems(items: ReadonlyArray<AlertTickerItem>): ReadonlyArray<AlertTickerItem> {
    if (!items || items.length === 0) {
      return [];
    }
    const result: AlertTickerItem[] = [];
    while (result.length < 6) {
      result.push(...items);
    }
    return result;
  }
}
