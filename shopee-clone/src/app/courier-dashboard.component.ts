import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-courier-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bg-white p-8 rounded-lg shadow-sm">
      <h2 class="text-2xl font-bold mb-6">Courier Dashboard</h2>

      <!-- Available Orders for Pickup -->
      <div class="mb-12">
        <h3 class="text-xl font-semibold mb-4 border-b pb-2">Available for Pickup</h3>
        @if (availableOrders().length > 0) {
          <div class="space-y-4">
            @for (order of availableOrders(); track order._id) {
              <div class="p-4 border rounded-lg flex justify-between items-center bg-gray-50">
                <div>
                  <p class="font-bold">Order #{{ order._id.slice(-6) }}</p>
                  <p class="text-sm text-gray-600">To: {{ order.shippingDetails.name }}</p>
                  <p class="text-sm text-gray-500">{{ order.shippingDetails.address }}</p>
                </div>
                <button (click)="acceptOrder(order._id)" class="px-4 py-2 bg-green-600 text-white font-semibold rounded-md hover:bg-green-700">
                  Accept Delivery
                </button>
              </div>
            }
          </div>
        } @else {
          <p class="text-gray-500">No orders are currently ready for pickup.</p>
        }
      </div>

      <!-- My Deliveries -->
      <div>
        <h3 class="text-xl font-semibold mb-4 border-b pb-2">My Deliveries</h3>
        @if (myDeliveries().length > 0) {
          <div class="space-y-4">
            @for (order of myDeliveries(); track order._id) {
              <div class="p-4 border rounded-lg bg-white shadow-sm">
                <div class="flex justify-between items-start">
                  <div>
                    <p class="font-bold">Order #{{ order._id.slice(-6) }}</p>
                    <p class="text-sm text-gray-600">To: {{ order.shippingDetails.name }}</p>
                    <p class="text-sm text-gray-500">{{ order.shippingDetails.address }}</p>
                  </div>
                  <span class="px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-full" [ngClass]="{
                    'bg-blue-100 text-blue-800': order.status === 'Out for Delivery',
                    'bg-green-100 text-green-800': order.status === 'Delivered'
                  }">{{ order.status }}</span>
                </div>
                @if (order.status === 'Out for Delivery') {
                  <div class="mt-4 text-right">
                    <button (click)="updateOrderStatus(order._id, 'Delivered')" class="px-4 py-2 bg-orange-500 text-white font-semibold rounded-md hover:bg-orange-600">
                      Mark as Delivered
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <p class="text-gray-500">You have no active deliveries.</p>
        }
      </div>
    </div>
  `,
})
export class CourierDashboardComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = inject(API_URL);
  private readonly currentUser = toSignal(this.authService.currentUser$);

  protected readonly availableOrders = signal<any[]>([]);
  protected readonly myDeliveries = signal<any[]>([]);

  ngOnInit(): void {
    this.loadAvailableOrders();
    this.loadMyDeliveries();
  }

  loadAvailableOrders(): void {
    this.http.get<any[]>(`${this.apiUrl}/api/orders/available`).subscribe(data => {
      this.availableOrders.set(data);
    });
  }

  loadMyDeliveries(): void {
    const user = this.currentUser();
    if (!user) return;
    this.http.get<any[]>(`${this.apiUrl}/api/courier/orders?courierId=${user.id}`).subscribe(data => {
      this.myDeliveries.set(data);
    });
  }

  acceptOrder(orderId: string): void {
    const user = this.currentUser();
    if (!user) return;
    this.http.put(`${this.apiUrl}/api/orders/${orderId}/accept`, { courierId: user.id }).subscribe(() => {
      this.loadAvailableOrders();
      this.loadMyDeliveries();
    });
  }

  updateOrderStatus(orderId: string, status: string): void {
    this.http.put(`${this.apiUrl}/api/orders/${orderId}/status`, { status }).subscribe(() => {
      this.loadMyDeliveries();
    });
  }
}