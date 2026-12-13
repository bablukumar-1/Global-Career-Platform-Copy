import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AgeEligibilityCalculatorComponent } from './features/tools/age-eligibility-calculator/age-eligibility-calculator.component';
import { AtsCheckerComponent } from './features/tools/ats-checker/ats-checker.component';
import { SalaryCalculatorComponent } from './features/tools/salary-calculator/salary-calculator.component';
import { ToolsHubComponent } from './features/tools/tools-hub/tools-hub.component';

describe('Phase 5.1 Career Tools Hub & Calculators', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ToolsHubComponent,
        AtsCheckerComponent,
        AgeEligibilityCalculatorComponent,
        SalaryCalculatorComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('ToolsHubComponent renders all 4 Career Tools', () => {
    const fixture = TestBed.createComponent(ToolsHubComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Structured Resume / CV Builder');
    expect(text).toContain('ATS Keyword & Readiness Checker');
    expect(text).toContain('Gov Exam Age & Eligibility Calculator');
    expect(text).toContain('Salary & Freelance Rate Calculator');
  });

  it('AtsCheckerComponent computes deterministic keyword match score', () => {
    const fixture = TestBed.createComponent(AtsCheckerComponent);
    fixture.componentInstance.resumeText.set('Angular TypeScript MongoDB engineer with 5 years experience user@example.com 40% faster');
    fixture.componentInstance.jobDescription.set('Seeking Angular TypeScript Docker Kubernetes engineer');
    fixture.detectChanges();

    const analysis = fixture.componentInstance.analysis();
    expect(analysis).toBeTruthy();
    expect(analysis!.matched).toContain('angular');
    expect(analysis!.missing).toContain('docker');
    expect(analysis!.hasEmail).toBeTrue();
    expect(analysis!.hasMetrics).toBeTrue();
  });

  it('AgeEligibilityCalculatorComponent evaluates cutoff age and relaxation accurately', () => {
    const fixture = TestBed.createComponent(AgeEligibilityCalculatorComponent);
    fixture.componentInstance.dateOfBirth.set('1994-01-01');
    fixture.componentInstance.cutoffDate.set('2026-01-01');
    fixture.componentInstance.minAge.set(18);
    fixture.componentInstance.maxAge.set(30);
    fixture.componentInstance.relaxationYears.set(3);
    fixture.detectChanges();

    const res = fixture.componentInstance.result();
    expect(res && !res.invalid).toBeTrue();
    if (res && !res.invalid) {
      expect(res.years).toBe(32);
      expect(res.eligible).toBeTrue();
    }
  });

  it('SalaryCalculatorComponent computes gross-to-net and freelance annual projections', () => {
    const fixture = TestBed.createComponent(SalaryCalculatorComponent);
    fixture.componentInstance.onCountryChange('AE');
    fixture.componentInstance.annualGross.set(120000);
    fixture.detectChanges();

    expect(fixture.componentInstance.salaryBreakdown().annualNet).toBe(120000);
    expect(fixture.componentInstance.freelanceBreakdown().annualGross).toBe(45 * 35 * 48);
  });
});
