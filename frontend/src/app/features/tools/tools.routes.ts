import { Routes } from '@angular/router';

export const TOOLS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./tools-hub/tools-hub.component').then((m) => m.ToolsHubComponent),
    title: 'Career Tools — Global Career Platform'
  },
  {
    path: 'resume-builder',
    loadComponent: () =>
      import('./resume-builder/resume-builder.component').then((m) => m.ResumeBuilderComponent),
    title: 'Resume Builder — Career Tools'
  },
  {
    path: 'ats-checker',
    loadComponent: () =>
      import('./ats-checker/ats-checker.component').then((m) => m.AtsCheckerComponent),
    title: 'ATS Keyword Checker — Career Tools'
  },
  {
    path: 'age-eligibility-calculator',
    loadComponent: () =>
      import('./age-eligibility-calculator/age-eligibility-calculator.component').then(
        (m) => m.AgeEligibilityCalculatorComponent
      ),
    title: 'Exam Age & Eligibility Calculator — Career Tools'
  },
  {
    path: 'salary-calculator',
    loadComponent: () =>
      import('./salary-calculator/salary-calculator.component').then(
        (m) => m.SalaryCalculatorComponent
      ),
    title: 'Salary & Freelance Rate Calculator — Career Tools'
  }
];
