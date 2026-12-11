import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  House,
  ArrowRight,
  LockKeyhole,
  Clock3
} from 'lucide-angular';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  readonly House = House;
  readonly ArrowRight = ArrowRight;
  readonly LockKeyhole = LockKeyhole;
  readonly Clock3 = Clock3;
}