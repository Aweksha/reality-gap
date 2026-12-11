import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight, Calculator, Clock3, Landmark, LockKeyhole, PiggyBank, TrendingUp, LucideAngularModule } from 'lucide-angular';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  readonly ArrowRight = ArrowRight;
  readonly LockKeyhole = LockKeyhole;
  readonly Clock3 = Clock3;

  readonly results = [
    { icon: PiggyBank, title: 'What you can really save', text: 'Take-home pay after taxes, essentials and debt.' },
    { icon: TrendingUp, title: 'Years to a down payment', text: 'Counted month by month while home prices keep rising.' },
    { icon: Landmark, title: 'A separate mortgage check', text: 'Whether the monthly payment fits a lender’s debt-to-income limit.' },
  ];

  readonly steps = [
    { title: 'Answer six short steps', text: 'Your city, pay, essential costs, debt, savings and home target.' },
    { title: 'We model the whole path', text: 'Taxes, an emergency fund first, then savings against a rising price.' },
    { title: 'See where it breaks', text: 'Both gates, the gap type, and how every number was calculated.' },
  ];

  readonly Calculator = Calculator;
}
