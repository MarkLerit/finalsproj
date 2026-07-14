import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CartService, CartItem } from './cart.service';
import { Observable, firstValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { HttpClient } from '@angular/common/http';
import { CheckoutService } from './checkout.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './cart.component.html',
})
export class CartComponent {
  cartItems$: Observable<CartItem[]>;
  totalPrice$: Observable<number>;
  selectedItemsCount$: Observable<number>;
  isAllSelected$: Observable<boolean>;

  constructor(
    public cartService: CartService,
    private authService: AuthService,
    private http: HttpClient,
    private router: Router,
    private checkoutService: CheckoutService
  ) {
    this.cartItems$ = this.cartService.items$;
    this.totalPrice$ = this.cartItems$.pipe(
      map(items =>
        items
          .filter(item => item.selected)
          .reduce((acc, item) => acc + item.product.price * item.quantity, 0)
      )
    );
    this.selectedItemsCount$ = this.cartItems$.pipe(
      map(items => items.filter(item => item.selected).length)
    );
    this.isAllSelected$ = this.cartItems$.pipe(
      map(items => items.length > 0 && items.every(item => item.selected))
    );
  }

  removeItem(productId: string): void {
    this.cartService.removeFromCart(productId);
  }

  onItemSelect(productId: string, event: Event): void {
    const isSelected = (event.target as HTMLInputElement).checked;
    this.cartService.toggleItemSelection(productId, isSelected);
  }

  onSelectAll(event: Event): void {
    const isSelected = (event.target as HTMLInputElement).checked;
    this.cartService.toggleSelectAll(isSelected);
  }

  changeQuantity(item: CartItem, amount: number): void {
    const newQuantity = item.quantity + amount;
    if (newQuantity >= 1) {
      this.cartService.updateItemQuantity(item.product._id, newQuantity);
    }
  }

  checkout(): void {
    const currentUser = this.authService.currentUserValue;
    if (!currentUser) {
      alert('You must be logged in to checkout.');
      this.router.navigate(['/login']);
      return;
    }
    
    firstValueFrom(this.cartItems$).then(allItems => {
      const selectedItems = allItems.filter(item => item.selected);
      if (selectedItems.length === 0) {
        alert('Please select items to checkout.');
        return;
      }
      this.checkoutService.setItems(selectedItems);
      this.router.navigate(['/checkout']);
    });
  }
}