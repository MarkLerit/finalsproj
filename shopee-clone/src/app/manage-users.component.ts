import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-manage-users',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './manage-users.component.html',
})
export class ManageUsersComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${inject(API_URL)}/api/admin/users`;

  // Main state signals
  protected readonly users = signal<any[]>([]);
  protected readonly activeTab = signal<'all' | 'pending'>('all');
  
  // Debug/UI feedback signals
  protected readonly loading = signal<boolean>(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly filteredUsers = computed(() => {
    const users = this.users();
    const tab = this.activeTab();
    
    console.log(`[Signal Compute] Current total users in state:`, users);
    
    if (tab === 'pending') {
      return users.filter((user) => {
        // FIX: Project specs use 'seller'. Checking both 'seller' and 'store-owner' to prevent empty lists
        const hasPendingRole = user.role === 'seller' || user.role === 'store-owner';
        return hasPendingRole && user.status === 'pending';
      });
    }
    return users;
  });

  // Best Practice: Use ngOnInit instead of constructor for HTTP initialization
  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    
    console.log('%c[HTTP Get] Requesting users from URL:', 'color: #007acc;', this.apiUrl);

    this.http.get<any[]>(this.apiUrl).subscribe({
      next: (data) => {
        console.log('%c[HTTP Success] Received raw payload from Mockoon:', 'color: #4abc50;', data);
        
        if (!Array.isArray(data)) {
          console.error('CRITICAL: Mockoon did not return an array! Check your endpoint configurations.');
        }
        
        this.users.set(data || []);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('%c[HTTP Error] Request failed completely:', 'color: #ff3333;', err);
        this.errorMessage.set(err.message || 'Failed to fetch users from server.');
        this.loading.set(false);
      },
    });
  }

  setTab(tab: 'all' | 'pending'): void {
    this.activeTab.set(tab);
  }

  updateUserStatus(userId: string, status: string): void {
    this.http.put(`${this.apiUrl}/${userId}/status`, { status }).subscribe({
      next: () => {
        console.log(`User ${userId} status successfully changed to ${status}`);
        this.loadUsers(); // Trigger reactive re-fetch
      },
      error: (err) => console.error('Failed to update user status', err),
    });
  }
}