import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthFrame } from '../../auth-frame/auth-frame';
import { AuthService } from '../../auth/auth.service';
import { safeNext } from '../../auth/next';
import { Avatar } from '../../base/icons';
import { texts } from '../../texts/texts';
import { ProfileForm } from '../profile-form/profile-form';

/** Shown once, after the first sign-in. */
@Component({
  selector: 'app-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthFrame, Avatar, ProfileForm],
  styleUrl: './welcome.css',
  templateUrl: './welcome.html',
})
export class Welcome {
  protected readonly t = texts;
  private readonly router = inject(Router);
  private readonly next = safeNext(inject(ActivatedRoute).snapshot.queryParamMap.get('next'));

  readonly user = inject(AuthService).currentUser;

  protected leave(): void {
    void this.router.navigateByUrl(this.next, { replaceUrl: true });
  }
}
