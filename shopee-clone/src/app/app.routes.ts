import { Routes } from '@angular/router';
import { HomeComponent } from './home.component';
import { LoginComponent } from './login.component';
import { RegisterComponent } from './register.component';
import { ProfileComponent } from './profile.component';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { StoreComponent } from './store.component';
import { StoreDashboardComponent } from './store-dashboard.component';
import { MyProductsComponent } from './my-products.component';
import { StoreSetupComponent } from './store-setup.component';
import { MyOrdersComponent } from './my-orders.component';
import { StoreProfileComponent } from './store-profile.component';
import { FinanceComponent } from './finance.component';
import { OrderConfirmationComponent } from './order-confirmation.component';
import { PendingApprovalComponent } from './pending-approval.component';
import { MyPurchasesComponent } from './my-purchases.component';
import { CheckoutComponent } from './checkout.component';
import { MessagesComponent } from './messages.component';
import { CartComponent } from './cart.component';
import { ProductDetailComponent } from './product-detail.component';
import { CourierRegisterComponent } from './courier-register.component';
import { CourierDashboardComponent } from './courier-dashboard.component';
import { authGuard } from './auth.guard';
import { adminGuard } from './admin.guard';
import { SearchResultsComponent } from './search-results.component';
import { MyAccountComponent } from './my-account.component';

export const routes: Routes = [
  { path: '', component: HomeComponent }, // Default route
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'account', pathMatch: 'full' },
      { path: 'purchases', component: MyPurchasesComponent },
      { path: 'messages', component: MessagesComponent },
      { path: 'account', component: MyAccountComponent },
    ]
  },
  { path: 'cart', component: CartComponent },
  { path: 'checkout', component: CheckoutComponent, canActivate: [authGuard] },
  { path: 'order-confirmation', component: OrderConfirmationComponent },
  { path: 'store-setup', component: StoreSetupComponent, canActivate: [authGuard] },
  { path: 'pending-approval', component: PendingApprovalComponent },
  {
    path: 'store-dashboard',
    component: StoreDashboardComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'products', pathMatch: 'full' },
      { path: 'products', component: MyProductsComponent },
      { path: 'orders', component: MyOrdersComponent },
      { path: 'profile', component: StoreProfileComponent },
      { path: 'finance', component: FinanceComponent },
    ],
  },
  { path: 'register/courier', component: CourierRegisterComponent },
  { path: 'courier-dashboard', component: CourierDashboardComponent, canActivate: [authGuard] },
  { path: 'search', component: SearchResultsComponent },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: 'product/:id', component: ProductDetailComponent }, // Example: /product/123
  { path: 'store/:id', component: StoreComponent }, // Example: /store/my-cool-shop
  { path: '**', redirectTo: '', pathMatch: 'full' }, // Wildcard route for a 404 page or redirect
];