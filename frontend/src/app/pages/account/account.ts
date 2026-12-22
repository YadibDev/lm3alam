import { Component, inject } from '@angular/core';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-account',
  templateUrl: './account.html',
})
export class Account {
  private readonly auth = inject(AuthService);

  readonly user = this.auth.currentUser;
  readonly logoutError = this.auth.logoutError;

  logout(): void {
    this.auth.logout().subscribe({ error: () => undefined });
  }
}
