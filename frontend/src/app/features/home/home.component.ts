import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { HealthResponse, HealthService } from '../../core/services/health.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  private readonly healthService = inject(HealthService);

  readonly apiBaseUrl = environment.apiBaseUrl;
  readonly loading = signal<boolean>(true);
  readonly healthData = signal<HealthResponse['data'] | null>(null);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.checkBackendConnectivity();
  }

  checkBackendConnectivity(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.healthService.getHealth().subscribe({
      next: (res) => {
        this.healthData.set(res.data);
        this.loading.set(false);
      },
      error: (err) => {
        this.healthData.set(null);
        this.errorMessage.set(
          err?.error?.error?.message ||
            'Unable to reach the backend API. Ensure the Express server is running.'
        );
        this.loading.set(false);
      }
    });
  }
}
