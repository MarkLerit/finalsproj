import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { isPlatformBrowser } from '@angular/common';

export interface CartItem {
  product: any;
  quantity: number;
  selected: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private itemsSubject = new BehaviorSubject<CartItem[]>([]);
  items$ = this.itemsSubject.asObservable();
  private isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) private platformId: object) {
    this.isBrowser = isPlatformBrowser(this.platformId);
    
    const storedCart = this.isBrowser ? localStorage.getItem('cart') : null;
    if (storedCart) {
      this.itemsSubject.next(JSON.parse(storedCart));
    }
  }

  addToCart(product: any, quantity = 1) {
    const currentItems = [...this.itemsSubject.getValue()];
    const existingItem = currentItems.find((item) => item.product._id === product._id);

    if (existingItem) {
      const index = currentItems.indexOf(existingItem);
      currentItems[index] = {
        ...existingItem,
        quantity: Math.min(existingItem.quantity + quantity, product.stock)
      }; // Note: selection state is preserved if item exists
    } else {
      currentItems.push({ product, quantity, selected: true }); // New items are selected by default
    }

    this.itemsSubject.next(currentItems);
    this.updateLocalStorage();
  }

  removeFromCart(productId: string) {
    const currentItems = this.itemsSubject.getValue().filter((item) => item.product._id !== productId);
    this.itemsSubject.next(currentItems);
    this.updateLocalStorage();
  }

  updateItemQuantity(productId: string, quantity: number) {
    const currentItems = this.itemsSubject.getValue().map(item => {
      if (item.product._id === productId) {
        const newQuantity = Math.max(1, Math.min(quantity, item.product.stock));
        return { ...item, quantity: newQuantity };
      }
      return item;
    });
    this.itemsSubject.next(currentItems);
    this.updateLocalStorage();
  }

  toggleItemSelection(productId: string, selected: boolean) {
    const currentItems = this.itemsSubject.getValue().map(item =>
      item.product._id === productId ? { ...item, selected } : item
    );
    this.itemsSubject.next(currentItems);
    this.updateLocalStorage();
  }

  toggleSelectAll(selected: boolean) {
    const currentItems = this.itemsSubject.getValue().map(item => ({ ...item, selected }));
    this.itemsSubject.next(currentItems);
    this.updateLocalStorage();
  }

  clearCart() {
    this.itemsSubject.next([]);
    this.updateLocalStorage();
  }

  private updateLocalStorage() {
    if (this.isBrowser) {
      localStorage.setItem('cart', JSON.stringify(this.itemsSubject.getValue()));
    }
  }
}