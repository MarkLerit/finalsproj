import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  protected readonly apiUrl = inject(API_URL);
  private readonly authService = inject(AuthService);
  
  // CRITICAL FIX: Add the synchronous initial value here too to prevent race-condition loops
  protected readonly currentUser = toSignal(this.authService.currentUser$, {
    initialValue: this.authService.currentUserValue
  });
}