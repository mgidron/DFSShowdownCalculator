import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { MatchupNav } from './showdown/matchup-nav';

@Component({
  selector: 'app-root',
  imports: [MatchupNav, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
