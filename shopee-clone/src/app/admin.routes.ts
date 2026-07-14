import { Routes } from '@angular/router';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { ManageUsersComponent } from './manage-users.component';
import { ManageProductsAdminComponent } from './manage-products-admin.component';
import { AdminProfileComponent } from './admin-profile.component';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminDashboardComponent,
    children: [
      { path: '', redirectTo: 'users', pathMatch: 'full' },
      { path: 'users', component: ManageUsersComponent },
      { path: 'products', component: ManageProductsAdminComponent },
      { path: 'profile', component: AdminProfileComponent },
    ],
  },
];