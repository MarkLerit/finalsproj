import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { io } from 'socket.io-client';

@Component({
  selector: 'app-my-purchases',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './my-purchases.component.html',
})
export class MyPurchasesComponent {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  protected readonly apiUrl = inject(API_URL);

  private readonly fb = inject(FormBuilder);

  protected readonly orders = signal<any[]>([]);
  protected readonly isLoading = signal(true);
  private readonly currentUser = toSignal(this.authService.currentUser$);

  protected readonly isReviewModalOpen = signal(false);
  protected readonly productToReview = signal<any | null>(null);
  protected readonly orderToReview = signal<any | null>(null);
  protected readonly reviewSubmitting = signal(false);
  protected readonly reviewError = signal<string | null>(null);

  reviewForm = this.fb.group({
    rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    comment: ['', [Validators.required, Validators.minLength(10)]]
  });

  private socket: any;

  constructor() {
    effect(() => {
      const user = this.currentUser();
      if (user) {
        this.loadOrders(user.id || user._id);
      } else {
        this.orders.set([]);
        this.isLoading.set(false);
        this.socket?.disconnect();
      }
    });
  }

  private setupSocket(userId: string): void {
    if (this.socket) return;

    this.socket = io(this.apiUrl, { query: { userId } });

    this.socket.on('orderStatusUpdate', (updatedOrder: any) => {
      this.orders.update(currentOrders => {
        const index = currentOrders.findIndex(o => o._id === updatedOrder._id);
        if (index !== -1) {
          const newOrders = [...currentOrders];
          newOrders[index] = updatedOrder;
          return newOrders;
        }
        return currentOrders;
      })
    });
  }

  private loadOrders(userId: string): void {
    this.isLoading.set(true);
    this.http.get<any[]>(`${this.apiUrl}/api/orders?userId=${userId}`).subscribe({
      next: (data) => {
        this.orders.set(data || []);
        this.isLoading.set(false);
        this.setupSocket(userId); // Setup socket after initial load
      },
      error: (err) => {
        console.error('Failed to fetch orders', err);
        this.isLoading.set(false);
      },
    });
  }

  openReviewModal(product: any, order: any): void {
    this.productToReview.set(product);
    this.orderToReview.set(order);
    this.reviewForm.reset({ rating: 5, comment: '' });
    this.reviewError.set(null);
    this.isReviewModalOpen.set(true);
  }

  closeReviewModal(): void {
    this.isReviewModalOpen.set(false);
    this.productToReview.set(null);
    this.orderToReview.set(null);
  }

  submitReview(): void {
    if (this.reviewForm.invalid) return;

    const product = this.productToReview();
    const order = this.orderToReview();
    const user = this.currentUser();

    if (!product || !order || !user) return;

    this.reviewSubmitting.set(true);
    this.reviewError.set(null);

    const payload = {
      userId: user.id,
      name: user.name,
      rating: this.reviewForm.value.rating,
      comment: this.reviewForm.value.comment,
      orderId: order._id
    };

    this.http.post(`${this.apiUrl}/api/products/${product._id}/reviews`, payload)
      .pipe(finalize(() => this.reviewSubmitting.set(false)))
      .subscribe({
        next: () => {
          alert('Thank you for your review!');
          this.closeReviewModal();
          this.loadOrders(user.id);
        },
        error: (err) => {
          this.reviewError.set(err.error?.message || 'Failed to submit review.');
        }
      });
  }

  confirmDelivery(orderId: string): void {
    if (!confirm('Are you sure you have received all items in this order?')) return;

    this.http.put(`${this.apiUrl}/api/orders/${orderId}/confirm-delivery`, {}).subscribe({
      next: () => this.loadOrders(this.currentUser()!.id),
      error: (err) => alert(err.error?.message || 'Failed to confirm delivery.')
    });
  }
}