import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../../core/services/seo.service';

interface CountryPreset {
  code: 'IN' | 'US' | 'GB' | 'AE' | 'RU';
  label: string;
  currency: string;
  defaultTaxRate: number;
}

const COUNTRY_PRESETS: CountryPreset[] = [
  { code: 'IN', label: 'India (INR)', currency: 'INR', defaultTaxRate: 15 },
  { code: 'US', label: 'United States (USD)', currency: 'USD', defaultTaxRate: 22 },
  { code: 'GB', label: 'United Kingdom (GBP)', currency: 'GBP', defaultTaxRate: 24 },
  { code: 'AE', label: 'UAE (AED)', currency: 'AED', defaultTaxRate: 0 },
  { code: 'RU', label: 'Russia (RUB)', currency: 'RUB', defaultTaxRate: 13 }
];

@Component({
  selector: 'app-salary-calculator',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './salary-calculator.component.html',
  styleUrl: './salary-calculator.component.css'
})
export class SalaryCalculatorComponent implements OnInit {
  private readonly seoService = inject(SeoService);

  readonly presets = COUNTRY_PRESETS;
  readonly selectedCountry = signal<'IN' | 'US' | 'GB' | 'AE' | 'RU'>('US');
  readonly annualGross = signal(80000);
  readonly deductionPct = signal(22);
  readonly hourlyRate = signal(45);
  readonly billableHoursPerWeek = signal(35);
  readonly billableWeeksPerYear = signal(48);

  readonly currentPreset = computed(
    () => COUNTRY_PRESETS.find((p) => p.code === this.selectedCountry()) ?? COUNTRY_PRESETS[1]
  );

  readonly salaryBreakdown = computed(() => {
    const gross = Math.max(0, Number(this.annualGross()) || 0);
    const pct = Math.min(80, Math.max(0, Number(this.deductionPct()) || 0));
    const annualDeduction = Math.round(gross * (pct / 100));
    const annualNet = gross - annualDeduction;
    const monthlyNet = Math.round(annualNet / 12);
    return { gross, annualDeduction, annualNet, monthlyNet };
  });

  readonly freelanceBreakdown = computed(() => {
    const rate = Math.max(0, Number(this.hourlyRate()) || 0);
    const hrs = Math.min(80, Math.max(1, Number(this.billableHoursPerWeek()) || 35));
    const wks = Math.min(52, Math.max(1, Number(this.billableWeeksPerYear()) || 48));
    const weekly = rate * hrs;
    const annualGross = weekly * wks;
    const monthlyGross = Math.round(annualGross / 12);
    return { weekly, monthlyGross, annualGross };
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Salary & Freelance Rate Calculator — Career Tools',
      description: 'Estimate gross-to-net take-home salary and freelance hourly/annual rates.',
      canonicalPath: '/tools/salary-calculator'
    });
  }

  onCountryChange(code: 'IN' | 'US' | 'GB' | 'AE' | 'RU'): void {
    this.selectedCountry.set(code);
    const preset = COUNTRY_PRESETS.find((p) => p.code === code);
    if (preset) {
      this.deductionPct.set(preset.defaultTaxRate);
    }
  }
}
