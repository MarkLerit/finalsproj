import { Injectable, OnDestroy, PLATFORM_ID, NgZone, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { HttpClient } from '@angular/common/http';
import type { Socket } from 'socket.io-client';
import { API_URL } from './api-url.token';

interface ChatMessage {
  _id: string;
  conversationId: string;
  sender: any; // Can be string ID or an object depending on populate rules
  receiver: string;
  text: string;
  type: 'text' | 'image';
  imageUrl?: string;
  isEdited?: boolean;
  isPinned?: boolean;
  isRead?: boolean;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatService implements OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);
  private readonly apiUrl = inject(API_URL);

  private socket: Socket | undefined;
  private isBrowser: boolean; 

  private messagesSubject = new BehaviorSubject<any[]>([]);
  public messages$ = this.messagesSubject.asObservable();

  private conversationsSubject = new BehaviorSubject<any[]>([]);
  public conversations$ = this.conversationsSubject.asObservable();

  private activeConversationSubject = new BehaviorSubject<any>(null);
  public activeConversation$ = this.activeConversationSubject.asObservable();

  private isWidgetOpen = new BehaviorSubject<boolean>(false);
  public isWidgetOpen$ = this.isWidgetOpen.asObservable();

  constructor() {
    this.isBrowser = isPlatformBrowser(this.platformId);

    if (this.isBrowser) {
      this.authService.currentUser$.subscribe((user: any) => {
        this.zone.run(() => {
          if (user) {
            this.connect(user.id);
          } else {
            this.disconnect();
          }
        });
      });
    }
  }

  async connect(userId: string): Promise<void> {
    if (!this.isBrowser) return; 

    if (this.socket) this.socket.disconnect();
    
    try {
      const socketIoModule = await import('socket.io-client');
      const io = (socketIoModule as any).default || socketIoModule.io || socketIoModule;

      this.socket = io(this.apiUrl, { query: { userId } });

      if (this.socket) {
        this.socket.on('connect_error', (err) => {
          console.error('Chat connection error:', err.message);
        });
  
        this.socket.on('receiveMessage', (message: ChatMessage) => {
          this.zone.run(() => {
            const activeConv = this.activeConversationSubject.getValue();
            if (activeConv && activeConv._id === message.conversationId) {
              const currentMessages = this.messagesSubject.getValue();
              
              // LIVE FIX: Check if this incoming message matches a temporary client-side message we sent
              const tempIndex = currentMessages.findIndex(m => 
                m.conversationId === message.conversationId && 
                (m.text === message.text || m.imageUrl === message.imageUrl) && 
                (m._id.startsWith('temp_') || !m._id.match(/^[0-9a-fA-F]{24}$/)) // checks if temporary ID format
              );

              if (tempIndex > -1) {
                // Replace temporary object with the authentic DB document payload
                currentMessages[tempIndex] = message;
                this.messagesSubject.next([...currentMessages]);
              } else {
                // It's a genuine incoming message from the partner
                this.messagesSubject.next([...currentMessages, message]);
              }

              // Trigger auto-read socket event back to partner since window is active
              this.markAsRead(activeConv._id);
            }
            this.fetchConversations();
          });
        });

        this.socket.on('messageEdited', (updatedMessage: ChatMessage) => {
          this.zone.run(() => {
            const currentMessages = this.messagesSubject.getValue();
            const messageIndex = currentMessages.findIndex(m => m._id === updatedMessage._id);
            if (messageIndex > -1) {
              currentMessages[messageIndex] = updatedMessage;
              this.messagesSubject.next([...currentMessages]);
            }
          });
        });

        this.socket.on('messageDeleted', ({ messageId }: { messageId: string }) => {
          this.zone.run(() => {
            const updatedMessages = this.messagesSubject.getValue().filter(m => m._id !== messageId);
            this.messagesSubject.next(updatedMessages);
          });
        });

        this.socket.on('messagesDeleted', ({ messageIds }: { messageIds: string[] }) => {
          this.zone.run(() => {
            const currentMessages = this.messagesSubject.getValue();
            const updatedMessages = currentMessages.filter(m => !messageIds.includes(m._id));
            this.messagesSubject.next(updatedMessages);
          });
        });

        this.socket.on('messagePinned', ({ messageId, isPinned }: { messageId: string, isPinned: boolean }) => {
          this.zone.run(() => {
            const currentMessages = this.messagesSubject.getValue();
            const targetMsg = currentMessages.find(m => m._id === messageId);
            if (targetMsg) {
              targetMsg.isPinned = isPinned;
              this.messagesSubject.next([...currentMessages]);
            }
          });
        });

        this.socket.on('conversationPinned', ({ conversationId, isPinned }: { conversationId: string, isPinned: boolean }) => {
          this.zone.run(() => {
            const currentConvos = this.conversationsSubject.getValue();
            const targetConvo = currentConvos.find(c => c._id === conversationId);
            if (targetConvo) {
              targetConvo.isPinnedByCurrentUser = isPinned;
              this.conversationsSubject.next([...currentConvos]);
            }
          });
        });

        this.socket.on('messagesRead', ({ conversationId }: { conversationId: string }) => {
          this.zone.run(() => {
            const activeConv = this.activeConversationSubject.getValue();
            if (activeConv && activeConv._id === conversationId) {
              const updatedMessages = this.messagesSubject.getValue().map(m => ({ ...m, isRead: true }));
              this.messagesSubject.next(updatedMessages);
            }
            const currentConvos = this.conversationsSubject.getValue();
            const targetConvo = currentConvos.find(c => c._id === conversationId);
            if (targetConvo) {
              targetConvo.unreadCount = 0;
              this.conversationsSubject.next([...currentConvos]);
            }
          });
        });
      }
    } catch (error) {
      console.error('Failed to load or connect socket.io-client:', error);
    }
  }

  disconnect(): void {
    if (this.isBrowser) {
      this.socket?.disconnect();
      this.socket = undefined;
    }
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  openWidget() {
    this.isWidgetOpen.next(true);
    this.fetchConversations();
  }

  closeWidget() {
    this.isWidgetOpen.next(false);
  }

  async startOrGetConversation(receiverId: string) {
    const currentUser = this.authService.currentUserValue;
    if (!currentUser) return;

    try {
      const conversation = await firstValueFrom(this.http.post<any>(`${this.apiUrl}/api/conversations`, {
        senderId: currentUser.id,
        receiverId: receiverId
      }));
      this.setActiveConversation(conversation);
      this.openWidget();
    } catch (error) {
      console.error('Failed to start or get conversation', error);
      alert('Could not open chat. Please try again later.');
    }
  }

  fetchConversations() {
    const currentUser = this.authService.currentUserValue;
    if (!currentUser || !this.isBrowser) return; 
    
    this.http.get<any[]>(`${this.apiUrl}/api/conversations/${currentUser.id}`)
      .subscribe(conversations => this.zone.run(() => this.conversationsSubject.next(conversations)));
  }

  setActiveConversation(conversation: any) {
    this.activeConversationSubject.next(conversation);
    this.http.get<any[]>(`${this.apiUrl}/api/messages/${conversation._id}`)
      .subscribe(messages => this.zone.run(() => this.messagesSubject.next(messages)));
  }

  clearActiveConversation() {
    this.activeConversationSubject.next(null);
    this.messagesSubject.next([]);
  }

  sendMessage(payload: string | { type: 'text'; text: string } | { type: 'image'; imageUrl: string }) {
    const activeConv = this.activeConversationSubject.getValue();
    const currentUser = this.authService.currentUserValue;
    
    if (!this.socket || !activeConv || !currentUser || !this.isBrowser) return;

    const normalizedPayload = typeof payload === 'string' 
      ? { type: 'text' as const, text: payload } 
      : payload;

    const receiver = activeConv.participants.find((p: any) => p._id !== currentUser.id);

    // ALIGNMENT BUG SOLUTION: 
    // We pass BOTH variations of structural identities (`sender` as object and string field)
    // so no matter how your HTML template evaluates ownership, it finds a match instantly.
    const commonData = {
      _id: 'temp_' + Date.now().toString(),
      conversationId: activeConv._id,
      sender: { _id: currentUser.id, name: currentUser.name || 'Me', profileImageUrl: currentUser.profileImageUrl },
      senderId: currentUser.id, // Fallback identity metric
      receiver: receiver._id,
      createdAt: new Date().toISOString(),
      isEdited: false,
      isPinned: false,
      isRead: false
    };

    let tempMessage: any;
    let socketPayload: any;

    if (normalizedPayload.type === 'text' && normalizedPayload.text.trim()) {
      tempMessage = { ...commonData, type: 'text', text: normalizedPayload.text.trim() };
      socketPayload = { conversationId: activeConv._id, senderId: currentUser.id, receiverId: receiver._id, text: normalizedPayload.text.trim(), type: 'text' };
    } else if (normalizedPayload.type === 'image' && normalizedPayload.imageUrl) {
      tempMessage = { ...commonData, type: 'image', imageUrl: normalizedPayload.imageUrl, text: null };
      socketPayload = { conversationId: activeConv._id, senderId: currentUser.id, receiverId: receiver._id, imageUrl: normalizedPayload.imageUrl, type: 'image' };
    } else {
      return;
    }
    
    this.zone.run(() => {
      this.messagesSubject.next([...this.messagesSubject.getValue(), tempMessage]);
    });
    this.socket.emit('sendMessage', socketPayload);
  }

  editMessage(messageId: string, newText: string) {
    if (!this.socket || !newText.trim()) return;
    this.socket.emit('editMessage', { messageId, newText });
  }

  deleteMessage(messageId: string) {
    if (!this.socket || !this.authService.currentUserValue) return;
    this.socket.emit('deleteMessage', { messageId, userId: this.authService.currentUserValue.id });
  }

  bulkDeleteMessages(messageIds: string[]) {
    if (!this.socket || !this.authService.currentUserValue || messageIds.length === 0) return;
    this.socket.emit('bulkDeleteMessages', { messageIds, userId: this.authService.currentUserValue.id });
  }

  markAsRead(conversationId: string): void {
    if (!this.socket || !this.authService.currentUserValue) return;
    this.socket.emit('markAsRead', { conversationId, userId: this.authService.currentUserValue.id });
  }

  togglePinConversation(conversationId: string, isPinned: boolean): void {
    if (!this.socket || !this.authService.currentUserValue) return;
    this.socket.emit('togglePinConversation', { conversationId, userId: this.authService.currentUserValue.id, isPinned });
  }

  togglePinMessage(messageId: string, isPinned: boolean): void {
    if (!this.socket) return;
    this.socket.emit('togglePinMessage', { messageId, isPinned });
  }
}