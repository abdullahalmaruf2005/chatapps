/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sparkles, MessageSquare, Plus, Smartphone, HelpCircle, Laptop } from 'lucide-react';
import { motion } from 'motion/react';
import PhoneAuth from './components/PhoneAuth';
import ChatLayout from './components/ChatLayout';
import { UserAccount } from './types';
import { isFirebaseConfigured, auth } from './lib/firebase';
import { mockFirebase } from './lib/mockFirebase';

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    // 1. If Firebase is active, check standard auth state
    if (isFirebaseConfigured && auth) {
      const unsubscribe = auth.onAuthStateChanged(async (fbUser: any) => {
        if (fbUser) {
          // Fetch additional profile elements if they exist
          try {
            const { doc, getDoc } = await import('firebase/firestore');
            const { db } = await import('./lib/firebase');
            
            const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
            const displayName = userSnap.exists() ? userSnap.data().displayName : (fbUser.displayName || `User_${fbUser.uid.substring(0, 4)}`);
            const photoURL = fbUser.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=3B82F6`;

            setCurrentUser({
              uid: fbUser.uid,
              displayName,
              photoURL,
              phoneNumber: fbUser.phoneNumber || '',
            });
          } catch (err) {
            console.error("Firebase fetch profile error:", err);
            // Fallback
            setCurrentUser({
              uid: fbUser.uid,
              displayName: fbUser.displayName || 'Authenticated User',
              photoURL: fbUser.photoURL || 'https://api.dicebear.com/7.x/initials/svg?seed=verified',
              phoneNumber: fbUser.phoneNumber || '',
            });
          }
        } else {
          setCurrentUser(null);
        }
        setCheckingAuth(false);
      });
      return unsubscribe;
    }

    // 2. Else list mock auth session triggers
    const unsubscribeMock = mockFirebase.subscribe('auth', (userAccount: UserAccount | null) => {
      setCurrentUser(userAccount);
      setCheckingAuth(false);
    });

    return unsubscribeMock;
  }, []);

  const handleAuthSuccess = (user: UserAccount) => {
    setCurrentUser(user);
  };

  const handleLogout = async () => {
    if (isFirebaseConfigured && auth) {
      try {
        await auth.signOut();
      } catch (err) {
        console.error("Firebase logout error:", err);
      }
    } else {
      mockFirebase.logout();
    }
    setCurrentUser(null);
  };

  if (checkingAuth) {
    return (
      <div id="app-loading-screen" className="flex items-center justify-center min-h-screen bg-neutral-50/50">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-semibold text-neutral-500 font-sans tracking-wide uppercase">Initializing Chat Room Engine...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50/45 text-neutral-900 flex flex-col font-sans">
      
      {/* Visual Navigation Banner */}
      <header className="sticky top-0 bg-white/70 backdrop-blur-md border-b border-neutral-200/60 h-14 shrink-0 flex items-center px-6 justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-neutral-900 text-white rounded-lg">
            <MessageSquare className="w-4.5 h-4.5 text-emerald-400" />
          </div>
          <span className="text-sm font-bold tracking-tight text-neutral-900">
            Phone Chat
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-3 py-1 rounded-full ${
            isFirebaseConfigured 
              ? 'text-emerald-700 bg-emerald-50 border border-emerald-100/50' 
              : 'text-amber-700 bg-amber-50 border border-amber-100/50'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isFirebaseConfigured ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}></span>
            {isFirebaseConfigured ? 'Firebase Service Active' : 'Sandbox Simulator Active'}
          </span>
        </div>
      </header>

      {/* Primary Workspace Viewport */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-6 flex flex-col gap-6">
        {!currentUser ? (
          <PhoneAuth onAuthSuccess={handleAuthSuccess} />
        ) : (
          <ChatLayout currentUser={currentUser} onLogout={handleLogout} />
        )}

        {/* Informative Guidance Footer */}
        <section className="bg-white border border-neutral-200/70 p-5 rounded-2xl">
          <h4 className="text-xs font-bold text-neutral-800 uppercase tracking-widest flex items-center gap-1.5 mb-3 font-sans">
            <HelpCircle className="w-4 h-4 text-emerald-500" />
            Sign-up and Testing Guidance
          </h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-neutral-600 leading-relaxed font-sans">
            <div className="bg-neutral-50/50 p-3.5 rounded-xl border border-neutral-150 relative">
              <Smartphone className="w-8 h-8 text-neutral-400 absolute right-3 bottom-3 shrink-0" />
              <h5 className="font-semibold text-neutral-800 mb-1 flex items-center gap-1">
                <span>1. Multi-Session Simulator</span>
              </h5>
              <p>
                To test messaging between different accounts, simply open a new **Incognito Browser Window** or a **Separate Web Browser Tab** and register a different phone number (e.g. +8801700000002). They will immediately show up and chat real-time!
              </p>
            </div>

            <div className="bg-neutral-50/50 p-3.5 rounded-xl border border-neutral-150 relative">
              <Laptop className="w-8 h-8 text-neutral-400 absolute right-3 bottom-3 shrink-0" />
              <h5 className="font-semibold text-neutral-800 mb-1">
                2. Live Firebase Deployment Settings
              </h5>
              <p>
                To enable global SMS OTP delivery, visit your **Firebase console / Authentication / Sign-in providers / Phone**, and enable it. You can register test numbers in the console to avoid recaptcha issues in iframes.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
