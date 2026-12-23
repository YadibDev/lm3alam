import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { moroccanDigits, spacedPhone } from '../../auth/phone';

@Component({
  imports: [RouterLink],
  selector: 'app-account',
  styleUrl: './account.css',
  templateUrl: './account.html',
})
export class Account {
  private readonly auth = inject(AuthService);

  readonly user = this.auth.currentUser;
  readonly logoutError = this.auth.logoutError;
  readonly phone = computed(() => {
    const digits = moroccanDigits(this.user()?.phone ?? '');
    return digits ? `+212 ${spacedPhone(digits)}` : '';
  });

  logout(): void {
    this.auth.logout().subscribe({ error: () => undefined });
  }
}
