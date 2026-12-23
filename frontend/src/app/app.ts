import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: '<router-outlet />',
})
export class App {
  constructor() {
    // Each page shows its own error; a failed first load must not be unhandled.
    inject(AuthService)
      .loadSession()
      .subscribe({ error: () => undefined });
  }
}
