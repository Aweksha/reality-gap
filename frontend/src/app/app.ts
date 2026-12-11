import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navbar } from './shared/components/navbar/navbar';
import { ApiStatus } from './shared/components/api-status/api-status';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, ApiStatus],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
