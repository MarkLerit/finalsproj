import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-store-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <div class="bg-white p-8 rounded-lg shadow-sm">
      <h2 class="text-2xl font-bold mb-6">Store Profile Delete</h2>
      <p class="mb-8">This page will allow the owner to edit their store's profile.</p>

      <div class="mt-12 p-6 bg-red-50 border-l-4 border-red-400 rounded-r-lg">
        <h3 class="font-bold text-lg text-red-800">Danger Zone</h3>
        <p class="text-red-700 mt-1 mb-4">Deleting your store is a permanent action. All of your products will be removed, and your account will be reverted to a customer account.</p>
        <button (click)="openDeleteModal()" class="inline-block px-6 py-2 bg-red-600 text-white font-semibold rounded-md hover:bg-red-700 shadow-sm">
          Delete My Store
        </button>
      </div>
    </div>

    @if (isDeleteModalOpen()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4">
        <div (click)="$event.stopPropagation()" class="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden relative flex flex-col">
          <div class="p-6 border-b">
            <h3 class="text-lg font-bold text-red-800">Confirm Store Deletion</h3>
          </div>
          <div class="p-6 space-y-4">
            <p class="text-sm text-gray-600">To confirm, please enter your password. This action cannot be undone.</p>
            <form [formGroup]="deleteForm" (ngSubmit)="confirmDeleteStore()">
              <div>
                <label for="password" class="block text-sm font-medium text-gray-700">Password</label>
                <input id="password" type="password" formControlName="password" required class="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:ring-red-500 focus:border-red-500">
              </div>
              @if (errorMessage()) {
                <p class="text-sm text-red-600">{{ errorMessage() }}</p>
              }
              <div class="flex justify-end gap-4 pt-4">
                <button type="button" (click)="closeDeleteModal()" class="px-6 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">
                  Cancel
                </button>
                <button type="submit" [disabled]="deleteForm.invalid || isSubmitting()" class="px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:bg-gray-400">
                  @if (isSubmitting()) {
                    <span>Deleting...</span>
                  } @else {
                    <span>I understand, delete my store</span>
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    }
  `,
})
export class StoreProfileComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  private readonly currentUser = toSignal(this.authService.currentUser$);
  
  protected readonly isDeleteModalOpen = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  deleteForm = this.fb.group({
    password: ['', Validators.required],
  });

  openDeleteModal(): void {
    this.errorMessage.set(null);
    this.deleteForm.reset();
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
  }

  confirmDeleteStore(): void {
    if (this.deleteForm.invalid) return;

    const user = this.currentUser();
    if (!user) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const { password } = this.deleteForm.value;

    this.authService.deleteStore(user.id, password!)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          alert(response.message);
          this.closeDeleteModal();
          this.router.navigate(['/profile']);
        },
        error: (err) => {
          this.errorMessage.set(err.error?.message || 'An unknown error occurred.');
        }
      });
  }
}