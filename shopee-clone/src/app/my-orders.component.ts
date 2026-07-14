import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';
import { io } from 'socket.io-client';

@Component({
  selector: 'app-my-orders',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  templateUrl: './my-orders.component.html',
})
export class MyOrdersComponent {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  protected readonly apiUrl = inject(API_URL);

  protected readonly orders = signal<any[]>([]);
  protected readonly isLoading = signal(true);
  private readonly currentUser = toSignal(this.authService.currentUser$);

  private socket: any;

  constructor() {
    effect(() => {
      const user = this.currentUser();
      if (user) {
        this.loadOrders(user.id);
      } else {
        this.isLoading.set(false);
        this.orders.set([]);
        this.socket?.disconnect();
      }
    });
  }

  private setupSocket(userId: string): void {
    if (this.socket) return;

    this.socket = io(this.apiUrl, { query: { userId } });

    this.socket.on('orderStatusUpdate', (updatedOrder: any) => {
      // Check if the updated order belongs to or contains items from this vendor
      const isRelevant = updatedOrder.items.some((item: any) => {
        const owner = item.product?.owner;
        const ownerId = owner?._id ? String(owner._id) : String(owner);
        return ownerId === userId;
      });

      if (isRelevant) {
        // Perform a background refresh without triggering the loading UI template flashing
        this.loadOrders(userId, true);
      }
    });
  }

  loadOrders(vendorId: string, silentRefresh = false): void {
    if (!silentRefresh) {
      this.isLoading.set(true);
    }

    this.http.get<any[]>(`${this.apiUrl}/api/orders/vendor/${vendorId}`).subscribe({
      next: (data) => {
        const vendorOrders = data
          .map((order) => ({
            ...order,
            vendorItems: order.items.filter((item: any) => {
              const owner = item.product?.owner;
              const ownerId = owner?._id ? String(owner._id) : String(owner);
              return ownerId === vendorId;
            }),
          }))
          .filter((order) => order.vendorItems.length > 0);

        this.orders.set(vendorOrders);
        this.isLoading.set(false);
        this.setupSocket(vendorId);
      },
      error: (err) => {
        console.error('Failed to fetch vendor orders', err);
        this.isLoading.set(false);
      },
    });
  }

  updateOrderStatus(orderId: string, newStatus: string): void {
    if (!confirm(`Are you sure you want to mark this order as ${newStatus}?`)) return;

    // Optimistically update status locally first for instantaneous UX feedback
    this.orders.update((prevOrders) =>
      prevOrders.map((o) => (o._id === orderId ? { ...o, status: newStatus } : o))
    );

    this.http.put(`${this.apiUrl}/api/orders/${orderId}/status`, { status: newStatus }).subscribe({
      next: () => {
        console.log(`Order successfully updated to: ${newStatus}`);
        const user = this.currentUser();
        if (user) {
          this.loadOrders(user.id, true); // Silent background synchronization
        }
      },
      error: (err) => {
        console.error('Failed to update order status', err);
        alert('Failed to update order status.');
        // Revert to server value if it fails
        const user = this.currentUser();
        if (user) this.loadOrders(user.id, true);
      }
    });
  }
}