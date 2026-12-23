import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../../auth/auth.service';
import { moroccanDigits, spacedPhone } from '../../auth/phone';
import { Header } from '../../base/header';
import { Avatar } from '../../base/icons';
import { language, LANGUAGE_NAMES, texts } from '../../texts/texts';

@Component({
  selector: 'app-account',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar, Header],
  styleUrl: './account.css',
  templateUrl: './account.html',
})
export class Account {
  protected readonly t = texts;
  protected readonly language = language;
  protected readonly names = LANGUAGE_NAMES;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.auth.currentUser;
  readonly logoutFailed = this.auth.logoutFailed;
  readonly phone = computed(() => {
    const digits = moroccanDigits(this.user()?.phone ?? '');
    return digits ? `+212 ${spacedPhone(digits)}` : '';
  });

  logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => undefined, // logoutFailed shows it
    });
  }
}
