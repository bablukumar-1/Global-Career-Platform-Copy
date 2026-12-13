import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../core/services/seo.service';

@Component({
  selector: 'app-age-eligibility-calculator',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './age-eligibility-calculator.component.html',
  styleUrl: './age-eligibility-calculator.component.css'
})
export class AgeEligibilityCalculatorComponent implements OnInit {
  private readonly seoService = inject(SeoService);

  readonly dateOfBirth = signal('1998-05-15');
  readonly cutoffDate = signal(new Date().toISOString().slice(0, 10));
  readonly minAge = signal(18);
  readonly maxAge = signal(30);
  readonly relaxationYears = signal(0);

  readonly result = computed(() => {
    const dobStr = this.dateOfBirth();
    const cutStr = this.cutoffDate();
    if (!dobStr || !cutStr) return null;

    const dob = new Date(`${dobStr}T00:00:00Z`);
    const cutoff = new Date(`${cutStr}T00:00:00Z`);
    if (Number.isNaN(dob.getTime()) || Number.isNaN(cutoff.getTime()) || dob > cutoff) {
      return { invalid: true as const };
    }

    let years = cutoff.getUTCFullYear() - dob.getUTCFullYear();
    let months = cutoff.getUTCMonth() - dob.getUTCMonth();
    let days = cutoff.getUTCDate() - dob.getUTCDate();

    if (days < 0) {
      const prevMonthDays = new Date(
        Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth(), 0)
      ).getUTCDate();
      days += prevMonthDays;
      months -= 1;
    }
    if (months < 0) {
      months += 12;
      years -= 1;
    }

    const effectiveMaxAge = Number(this.maxAge()) + Math.max(0, Number(this.relaxationYears()) || 0);
    const exactYears = years + months / 12 + days / 365.25;
    const eligible = exactYears >= Number(this.minAge()) && exactYears <= effectiveMaxAge;

    return {
      invalid: false as const,
      years,
      months,
      days,
      effectiveMaxAge,
      eligible
    };
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Exam Age & Eligibility Calculator — Career Tools',
      description: 'Calculate exact age at official exam cutoff dates with category age relaxation.',
      canonicalPath: '/tools/age-eligibility-calculator'
    });
  }
}
