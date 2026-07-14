import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CartItem } from './cart.service';

@Injectable({
  providedIn: 'root'
})
export class CheckoutService {
  private itemsToCheckoutSubject = new BehaviorSubject<CartItem[]>([]);
  itemsToCheckout$ = this.itemsToCheckoutSubject.asObservable();

  setItems(items: CartItem[]) {
    this.itemsToCheckoutSubject.next(items);
  }

  getItems(): CartItem[] {
    return this.itemsToCheckoutSubject.getValue();
  }

  clearItems() {
    this.itemsToCheckoutSubject.next([]);
  }
}