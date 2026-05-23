/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserAccount, ChatRoom, ChatMessage, UserProfile } from '../types';

// Prepopulate comfortable dummy users that can be chatted with
const INITIAL_PROFILES: UserProfile[] = [
  {
    uid: 'system-agent',
    displayName: 'Gemini AI Assistant',
    photoURL: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
    createdAt: Date.now() - 1000000,
  },
  {
    uid: 'user-maruf',
    displayName: 'Maruf Al Maruf',
    photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
    createdAt: Date.now() - 900000,
  },
  {
    uid: 'user-sarah',
    displayName: 'Sarah Jenkins',
    photoURL: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    createdAt: Date.now() - 800000,
  },
];

const INITIAL_ROOMS: ChatRoom[] = [
  {
    id: 'room-global',
    name: 'General Chat Group',
    isGroup: true,
    members: ['dummy-placeholder', 'system-agent', 'user-maruf', 'user-sarah'],
    lastMessageText: 'Welcome to the secure Phone Chat community!',
    lastMessageSenderId: 'system-agent',
    lastMessageSenderName: 'Gemini AI Assistant',
    lastMessageSentAt: Date.now() - 70000,
    createdAt: Date.now() - 100000,
    createdBy: 'system-agent',
  },
  {
    id: 'room-ai-direct',
    isGroup: false,
    members: ['dummy-placeholder', 'system-agent'],
    lastMessageText: 'Write any text and I will help solve it!',
    lastMessageSenderId: 'system-agent',
    lastMessageSenderName: 'Gemini AI Assistant',
    lastMessageSentAt: Date.now() - 50000,
    createdAt: Date.now() - 80000,
    createdBy: 'system-agent',
  }
];

const INITIAL_MESSAGES: Record<string, ChatMessage[]> = {
  'room-global': [
    {
      id: 'msg-g1',
      text: 'Hello everyone! I created this secure room for us.',
      senderId: 'user-maruf',
      senderName: 'Maruf Al Maruf',
      senderPhoto: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      sentAt: Date.now() - 95000,
    },
    {
      id: 'msg-g2',
      text: 'Nice to meet you! Excited to try this phone authenticated chat application.',
      senderId: 'user-sarah',
      senderName: 'Sarah Jenkins',
      senderPhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
      sentAt: Date.now() - 85000,
    },
    {
      id: 'msg-g3',
      text: 'Welcome to the secure Phone Chat community! Ask me anything or create custom rooms to chat.',
      senderId: 'system-agent',
      senderName: 'Gemini AI Assistant',
      senderPhoto: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
      sentAt: Date.now() - 70000,
    }
  ],
  'room-ai-direct': [
    {
      id: 'msg-ai-1',
      text: 'Hi, I am your dedicated AI Assistant inside this app. Feel free to talk to me about accounts, phone authorization, or build tasks!',
      senderId: 'system-agent',
      senderName: 'Gemini AI Assistant',
      senderPhoto: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
      sentAt: Date.now() - 50000,
    }
  ]
};

export class MockFirebaseService {
  private listeners: Record<string, Array<(data: any) => void>> = {};

  constructor() {
    this.initStorage();
  }

  private initStorage() {
    if (!localStorage.getItem('phonechat_profiles')) {
      localStorage.setItem('phonechat_profiles', JSON.stringify(INITIAL_PROFILES));
    }
    if (!localStorage.getItem('phonechat_rooms')) {
      localStorage.setItem('phonechat_rooms', JSON.stringify(INITIAL_ROOMS));
    }
    if (!localStorage.getItem('phonechat_messages')) {
      localStorage.setItem('phonechat_messages', JSON.stringify(INITIAL_MESSAGES));
    }
  }

  // --- Auth Simulation ---
  public getCurrentUser(): UserAccount | null {
    const userStr = localStorage.getItem('phonechat_user');
    return userStr ? JSON.parse(userStr) : null;
  }

  public registerOrSignInPhone(phoneNumber: string, displayName: string): UserAccount {
    const uid = 'usr_' + Math.random().toString(36).substring(2, 10);
    // Standard avatar style using clean colors
    const colors = ['EF4444', '3B82F6', '10B981', 'F59E0B', '8B5CF6'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    const avatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=${randomColor}`;

    const newUser: UserAccount = {
      uid,
      displayName: displayName || `User_${phoneNumber.substring(phoneNumber.length - 4)}`,
      photoURL: avatar,
      phoneNumber,
      isDemo: true
    };

    localStorage.setItem('phonechat_user', JSON.stringify(newUser));

    // Also insert into global system profiles list so others can discover this profile
    const profiles = this.getProfiles();
    if (!profiles.some(p => p.uid === uid)) {
      profiles.push({
        uid,
        displayName: newUser.displayName,
        photoURL: newUser.photoURL,
        createdAt: Date.now()
      });
      localStorage.setItem('phonechat_profiles', JSON.stringify(profiles));
    }

    // Rewrite dummy rooms to replace "dummy-placeholder" with absolute member ID
    const rooms = this.getRooms();
    rooms.forEach(room => {
      const idx = room.members.indexOf('dummy-placeholder');
      if (idx !== -1) {
        room.members[idx] = uid;
      } else if (!room.members.includes(uid)) {
        room.members.push(uid);
      }
    });
    localStorage.setItem('phonechat_rooms', JSON.stringify(rooms));

    this.triggerListeners('auth', newUser);
    this.triggerListeners('rooms', rooms);
    return newUser;
  }

  public logout() {
    localStorage.removeItem('phonechat_user');
    this.triggerListeners('auth', null);
  }

  // --- Profile Helpers ---
  public getProfiles(): UserProfile[] {
    return JSON.parse(localStorage.getItem('phonechat_profiles') || '[]');
  }

  // --- Rooms Simulation ---
  public getRooms(): ChatRoom[] {
    const currentUser = this.getCurrentUser();
    const rooms: ChatRoom[] = JSON.parse(localStorage.getItem('phonechat_rooms') || '[]');
    if (!currentUser) return [];

    // Filter rooms where current user is a member
    return rooms.filter(room => room.members.includes(currentUser.uid));
  }

  public createRoom(name: string, members: string[], isGroup: boolean): ChatRoom {
    const currentUser = this.getCurrentUser();
    if (!currentUser) throw new Error("Unauthorized to create rooms");

    const roomId = 'room_' + Math.random().toString(36).substring(2, 10);
    const newRoom: ChatRoom = {
      id: roomId,
      name: isGroup ? name : undefined,
      isGroup,
      members: Array.from(new Set([currentUser.uid, ...members])),
      createdAt: Date.now(),
      createdBy: currentUser.uid,
    };

    const rooms = JSON.parse(localStorage.getItem('phonechat_rooms') || '[]');
    rooms.push(newRoom);
    localStorage.setItem('phonechat_rooms', JSON.stringify(rooms));

    // Initialize messages list
    const allMessages = JSON.parse(localStorage.getItem('phonechat_messages') || '{}');
    allMessages[roomId] = [];
    localStorage.setItem('phonechat_messages', JSON.stringify(allMessages));

    this.triggerListeners('rooms', this.getRooms());
    return newRoom;
  }

  // --- Messages Simulation ---
  public getMessages(roomId: string): ChatMessage[] {
    const allMessages = JSON.parse(localStorage.getItem('phonechat_messages') || '{}');
    return allMessages[roomId] || [];
  }

  public sendMessage(roomId: string, text: string): ChatMessage {
    const currentUser = this.getCurrentUser();
    if (!currentUser) throw new Error("Unauthorized");

    const messageId = 'msg_' + Math.random().toString(36).substring(2, 12);
    const newMessage: ChatMessage = {
      id: messageId,
      text,
      senderId: currentUser.uid,
      senderName: currentUser.displayName,
      senderPhoto: currentUser.photoURL,
      sentAt: Date.now(),
    };

    // Store message
    const allMessages = JSON.parse(localStorage.getItem('phonechat_messages') || '{}');
    if (!allMessages[roomId]) allMessages[roomId] = [];
    allMessages[roomId].push(newMessage);
    localStorage.setItem('phonechat_messages', JSON.stringify(allMessages));

    // Update Room's last message info
    const rooms: ChatRoom[] = JSON.parse(localStorage.getItem('phonechat_rooms') || '[]');
    const roomIndex = rooms.findIndex(r => r.id === roomId);
    if (roomIndex !== -1) {
      rooms[roomIndex].lastMessageText = text;
      rooms[roomIndex].lastMessageSenderId = currentUser.uid;
      rooms[roomIndex].lastMessageSenderName = currentUser.displayName;
      rooms[roomIndex].lastMessageSentAt = newMessage.sentAt;
      localStorage.setItem('phonechat_rooms', JSON.stringify(rooms));
    }

    this.triggerListeners(`messages:${roomId}`, allMessages[roomId]);
    this.triggerListeners('rooms', this.getRooms());

    // Trigger AI Agent response of Gemini if chatting with the Gemini assistant or mentioning it
    if (roomId === 'room-ai-direct' || (rooms[roomIndex]?.isGroup && text.toLowerCase().includes('gemini'))) {
      this.triggerAIResponse(roomId, text);
    }

    return newMessage;
  }

  // AI Response triggers a server route call using the Gemini API
  private async triggerAIResponse(roomId: string, userMessage: string) {
    // Set a small typing simulation delay
    setTimeout(async () => {
      try {
        // We will query our server endpoint that accesses the secure Gemini SDK server-side
        const response = await fetch('/api/gemini-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: userMessage }),
        });
        
        const data = await response.json();
        const aiReply = data.reply || "I am connected, but currently building on a fresh local instance. How can I help you today?";

        const messageId = 'msg_ai_' + Math.random().toString(36).substring(2, 12);
        const aiMessage: ChatMessage = {
          id: messageId,
          text: aiReply,
          senderId: 'system-agent',
          senderName: 'Gemini AI Assistant',
          senderPhoto: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
          sentAt: Date.now(),
        };

        const allMessages = JSON.parse(localStorage.getItem('phonechat_messages') || '{}');
        if (!allMessages[roomId]) allMessages[roomId] = [];
        allMessages[roomId].push(aiMessage);
        localStorage.setItem('phonechat_messages', JSON.stringify(allMessages));

        // Update Room last message
        const rooms: ChatRoom[] = JSON.parse(localStorage.getItem('phonechat_rooms') || '[]');
        const roomIndex = rooms.findIndex(r => r.id === roomId);
        if (roomIndex !== -1) {
          rooms[roomIndex].lastMessageText = aiReply;
          rooms[roomIndex].lastMessageSenderId = 'system-agent';
          rooms[roomIndex].lastMessageSenderName = 'Gemini AI Assistant';
          rooms[roomIndex].lastMessageSentAt = aiMessage.sentAt;
          localStorage.setItem('phonechat_rooms', JSON.stringify(rooms));
        }

        this.triggerListeners(`messages:${roomId}`, allMessages[roomId]);
        this.triggerListeners('rooms', this.getRooms());
      } catch (err) {
        console.error("Gemini AI API trigger error:", err);
      }
    }, 1500);
  }

  // --- Subscription Events ---
  public subscribe(event: string, callback: (data: any) => void): () => void {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);

    // Initial Trigger for standard stores
    if (event === 'auth') {
      callback(this.getCurrentUser());
    } else if (event === 'rooms') {
      callback(this.getRooms());
    } else if (event.startsWith('messages:')) {
      const roomId = event.split(':')[1];
      callback(this.getMessages(roomId));
    }

    return () => {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    };
  }

  private triggerListeners(event: string, data: any) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => cb(data));
    }
  }
}

export const mockFirebase = new MockFirebaseService();
