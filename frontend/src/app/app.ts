import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TagModule } from 'primeng/tag';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, TagModule],
  templateUrl: './app.html',
})
export class App {}
