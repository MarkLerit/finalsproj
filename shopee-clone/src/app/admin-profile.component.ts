import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from './auth.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-admin-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="bg-white p-8 rounded-lg shadow-sm">
      <div class="flex justify-between items-center mb-6">
        <h2 class="text-2xl font-bold">Admin Profile</h2>
        @if (currentUser()) {
          <button (click)="toggleEditMode()" class="px-4 py-2 text-sm font-medium rounded-md"
                  [ngClass]="isEditMode() ? 'bg-gray-200 hover:bg-gray-300' : 'bg-orange-600 text-white hover:bg-orange-700'">
            {{ isEditMode() ? 'Cancel' : 'Edit Profile' }}
          </button>
        }
      </div>

      @if (currentUser(); as user) {
        @if (isEditMode()) {
          <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" class="space-y-4">
            <div>
              <label for="name" class="font-semibold w-32 inline-block">Name:</label>
              <input id="name" type="text" formControlName="name" class="p-2 border rounded-md w-full mt-1">
            </div>
            <div>
              <label for="email" class="font-semibold w-32 inline-block">Email:</label>
              <input id="email" type="email" formControlName="email" class="p-2 border rounded-md bg-gray-100 w-full mt-1" readonly>
            </div>
            <p><span class="font-semibold w-32 inline-block">Role:</span> <span class="font-bold text-red-600 uppercase">{{ user.role }}</span></p>

            @if (errorMessage()) {
              <div class="p-3 text-sm text-red-700 bg-red-100 rounded-md">
                {{ errorMessage() }}
              </div>
            }

            <div class="flex justify-end gap-4 mt-6">
              <button type="submit" [disabled]="profileForm.invalid || isSubmitting()"
                      class="px-4 py-2 font-medium text-white bg-green-600 rounded-md hover:bg-green-700 disabled:bg-gray-400">
                @if (isSubmitting()) {
                  <span>Saving...</span>
                } @else {
                  <span>Save Changes</span>
                }
              </button>
            </div>
          </form>
        } @else {
          <div class="space-y-4">
            <p><span class="font-semibold w-32 inline-block">Name:</span> {{ user.name }}</p>
            <p><span class="font-semibold w-32 inline-block">Email:</span> {{ user.email }}</p>
            <p><span class="font-semibold w-32 inline-block">Role:</span> <span class="font-bold text-red-600 uppercase">{{ user.role }}</span></p>
          </div>
        }
      }
    </div>
  `,
})
export class AdminProfileComponent {
  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly currentUser = toSignal(this.authService.currentUser$);
  protected readonly isEditMode = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  profileForm = this.fb.group({
    name: ['', Validators.required],
    email: [{ value: '', disabled: true }],
  });

  toggleEditMode(): void {
    this.isEditMode.update(editing => !editing);
    if (this.isEditMode()) {
      const user = this.currentUser();
      if (user) {
        this.profileForm.patchValue({
          name: user.name,
          email: user.email,
        });
      }
    }
  }

  saveProfile(): void {
    if (this.profileForm.invalid || !this.currentUser()) {
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const updatedData = {
      ...this.currentUser(),
      name: this.profileForm.value.name,
    };

    this.authService.updateUser(updatedData)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          alert('Profile updated successfully!');
          this.isEditMode.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'Profile update failed. Please try again.');
        }
      });
  }
}