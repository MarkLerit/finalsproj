import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-manage-orders-admin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './manage-orders-admin.component.html',
})
export class ManageOrdersAdminComponent implements OnInit {
  orders: any[] = [];
  private readonly apiUrl = `${inject(API_URL)}/api/admin/orders`;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.http.get<any[]>(this.apiUrl).subscribe({
      next: (data) => {
        this.orders = data;
      },
      error: (err) => console.error('Failed to load orders', err),
    });
  }

  updateOrderStatus(orderId: string, event: Event): void {
    const status = (event.target as HTMLSelectElement).value;
    this.http.put(`${this.apiUrl}/${orderId}/status`, { status }).subscribe({
      next: () => {
        console.log(`Order ${orderId} status updated to ${status}`);
        this.loadOrders(); // Refresh the list
      },
      error: (err) => console.error('Failed to update order status', err),
    });
  }
}