import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Bouch3ayb } from './bouch3ayb/bouch3ayb';

@Component({
  imports: [RouterOutlet, Bouch3ayb],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');
}
