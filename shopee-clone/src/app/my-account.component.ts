import { Component, NgZone, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, finalize } from 'rxjs';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-my-account',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './my-account.component.html',
})
export class MyAccountComponent {
  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);
  protected readonly apiUrl = inject(API_URL);

  // Added initialValue layout fallback to prevent downstream rendering errors before emissions occur
  protected readonly currentUser = toSignal(this.authService.currentUser$, { initialValue: this.authService.currentUserValue });
  protected readonly isEditMode = signal(false);
  protected readonly isSubmitting = signal(false);

  profileForm: FormGroup;
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly profileImagePreview = signal<string | ArrayBuffer | null>(null);

  constructor() {
    this.profileForm = this.fb.group({
      name: ['', Validators.required],
      email: [{ value: '', disabled: true }],
    });

    effect(() => {
      const user = this.currentUser();
      if (user) {
        this.profileForm.patchValue({
          name: user.name || '',
          email: user.email || '',
        });
      }
    });
  }

  toggleEditMode(): void {
    this.isEditMode.update(v => !v);
    if (this.isEditMode()) {
      this.profileImagePreview.set(null);
      this.selectedFile.set(null);
      const user = this.currentUser();
      if (user) {
        this.profileForm.patchValue({ name: user.name || '' });
      }
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.selectedFile.set(input.files[0]);
      const reader = new FileReader();
      reader.onload = () => this.zone.run(() => this.profileImagePreview.set(reader.result));
      reader.readAsDataURL(this.selectedFile()!);
    }
  }

  async saveProfile(): Promise<void> {
    const user = this.currentUser();
    if (this.profileForm.invalid || !user) {
      return;
    }

    this.isSubmitting.set(true);

    // Support both user.id and user._id identifier types cleanly
    const userId = user.id || user._id;
    const updatedData: { id: string; name: string; profileImageUrl?: string } = {
      id: userId,
      name: this.profileForm.value.name,
    };

    const file = this.selectedFile();
    if (file) {
      const formData = new FormData();
      formData.append('image', file);
      try {
        const uploadRes: any = await firstValueFrom(this.http.post(`${this.apiUrl}/api/upload`, formData));
        updatedData.profileImageUrl = uploadRes.filePath;
      } catch (err) {
        console.error('Image upload failed', err);
        alert('Failed to upload image. Profile not updated.');
        this.isSubmitting.set(false);
        return;
      }
    }

    this.authService.updateUser(updatedData)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          alert('Profile updated successfully!');
          this.isEditMode.set(false);
          this.selectedFile.set(null);
          this.profileImagePreview.set(null);
        },
        error: (err) => {
          console.error('Profile update failed', err);
          alert('Failed to update profile. Please try again.');
        }
      });
  }
}