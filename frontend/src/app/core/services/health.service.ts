import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface HealthResponse {
  success: boolean;
  data: {
    service: string;
    status: 'ok' | 'degraded';
    environment: string;
    uptimeSeconds: number;
    timestamp: string;
    database: {
      status: string;
      connected: boolean;
    };
  };
}

@Injectable({
  providedIn: 'root'
})
export class HealthService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  /**
   * Queries the backend /api/v1/health endpoint to verify API and MongoDB connectivity.
   */
  getHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.apiBaseUrl}/health`);
  }

  /**
   * Queries the Owner-only /api/v1/owner/system-status endpoint for live API and database telemetry.
   */
  getOwnerSystemStatus(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.apiBaseUrl}/owner/system-status`);
  }
}
