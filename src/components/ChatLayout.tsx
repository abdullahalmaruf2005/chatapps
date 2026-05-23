/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Users,
  Send,
  Plus,
  LogOut,
  User,
  Phone,
  Search,
  Hash,
  Sparkles,
  UserPlus,
  CircleDot
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserAccount, ChatRoom, ChatMessage, UserProfile } from '../types';
import { isFirebaseConfigured, auth, db, OperationType, handleFirestoreError } from '../lib/firebase';
import { mockFirebase } from '../lib/mockFirebase';

interface ChatLayoutProps {
  currentUser: UserAccount;
  onLogout: () => void;
}

export default function ChatLayout({ currentUser, onLogout }: ChatLayoutProps) {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>('room-global');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);

  // Modal controls
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [isGroupRoom, setIsGroupRoom] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [friendPhone, setFriendPhone] = useState('');
  const [friendName, setFriendName] = useState('');

  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Derive primitive keys for useEffect triggers
  const userId = currentUser.uid;
  const activeRoomIdString = activeRoomId;

  // --- Real-time Subscription to Rooms ---
  useEffect(() => {
    if (!isFirebaseConfigured) {
      // Mock mode rooms subscription
      const unsubscribe = mockFirebase.subscribe('rooms', (data: ChatRoom[]) => {
        setRooms(data);
        setAllProfiles(mockFirebase.getProfiles());
      });
      return unsubscribe;
    }

    // Live Firebase Rooms
    let unsubscribe = () => {};
    async function bindLiveRooms() {
      try {
        const { collection, query, where, onSnapshot } = await import('firebase/firestore');
        const q = query(
          collection(db, 'rooms'),
          where('members', 'array-contains', userId)
        );

        unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            const fetchedRooms: ChatRoom[] = [];
            snapshot.forEach((doc) => {
              const d = doc.data();
              fetchedRooms.push({
                id: doc.id,
                name: d.name,
                isGroup: d.isGroup,
                members: d.members,
                lastMessageText: d.lastMessageText,
                lastMessageSenderId: d.lastMessageSenderId,
                lastMessageSenderName: d.lastMessageSenderName,
                lastMessageSentAt: d.lastMessageSentAt,
                createdAt: d.createdAt?.toMillis ? d.createdAt.toMillis() : d.createdAt,
                createdBy: d.createdBy,
              });
            });
            // Sort by latest message
            fetchedRooms.sort((a, b) => (b.lastMessageSentAt || b.createdAt) - (a.lastMessageSentAt || a.createdAt));
            setRooms(fetchedRooms);
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'rooms');
          }
        );
      } catch (err) {
        console.error("Failed to fetch rooms:", err);
      }
    }

    bindLiveRooms();
    return () => unsubscribe();
  }, [userId]);

  // --- Real-time Subscription to Messages ---
  useEffect(() => {
    if (!activeRoomIdString) return;

    if (!isFirebaseConfigured) {
      // Mock Mode Messages subscribe
      const unsubscribe = mockFirebase.subscribe(`messages:${activeRoomIdString}`, (data: ChatMessage[]) => {
        setMessages(data);
      });
      return unsubscribe;
    }

    // Live Firebase Messages (subcollection of rooms)
    let unsubscribe = () => {};
    async function bindLiveMessages() {
      try {
        const { collection, query, orderBy, limit, onSnapshot } = await import('firebase/firestore');
        const q = query(
          collection(db, 'rooms', activeRoomIdString, 'messages'),
          orderBy('sentAt', 'asc'),
          limit(100)
        );

        unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            const fetchedMsgs: ChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              const d = docSnap.data();
              fetchedMsgs.push({
                id: docSnap.id,
                text: d.text,
                senderId: d.senderId,
                senderName: d.senderName,
                senderPhoto: d.senderPhoto,
                sentAt: d.sentAt?.toMillis ? d.sentAt.toMillis() : d.sentAt,
              });
            });
            setMessages(fetchedMsgs);
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, `rooms/${activeRoomIdString}/messages`);
          }
        );
      } catch (err) {
        console.error("Failed to fetch messages live:", err);
      }
    }

    bindLiveMessages();
    return () => unsubscribe();
  }, [activeRoomIdString]);

  // --- Autoscroll scroll-to-bottom ---
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- Message Posting ---
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText;
    setInputText('');

    if (!isFirebaseConfigured) {
      // Mock Mode send message
      mockFirebase.sendMessage(activeRoomId, textToSend);
      return;
    }

    // Live Mode send message
    try {
      const { collection, addDoc, doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      
      const payload = {
        text: textToSend,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderPhoto: currentUser.photoURL,
        sentAt: serverTimestamp(),
      };

      // Write subcollection message
      const messagesColRef = collection(db, 'rooms', activeRoomId, 'messages');
      await addDoc(messagesColRef, payload);

      // Update room last-message
      const roomRef = doc(db, 'rooms', activeRoomId);
      await updateDoc(roomRef, {
        lastMessageText: textToSend,
        lastMessageSenderId: currentUser.uid,
        lastMessageSenderName: currentUser.displayName,
        lastMessageSentAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${activeRoomId}/messages`);
    }
  };

  // --- Create Chat Channel / Add Contact --
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    let membersToInclude = [...selectedMembers];

    // If making direct chat by phone number, check if the contact exists, else create it!
    if (!isGroupRoom) {
      if (!friendPhone) {
        setLoading(false);
        return;
      }
      const formattedPhone = friendPhone.startsWith('+') ? friendPhone : `+880${friendPhone.replace(/^0+/, '')}`;
      const contactName = friendName.trim() || `Friend_${formattedPhone.substring(formattedPhone.length - 4)}`;

      if (!isFirebaseConfigured) {
        // Mock add profile
        const activeProfiles = mockFirebase.getProfiles();
        let contactUser: any = activeProfiles.find(p => p.displayName === contactName);
        if (!contactUser) {
          // Register contact
          contactUser = mockFirebase.registerOrSignInPhone(formattedPhone, contactName);
          // Auto log out simulator session and log back in owner so it preserves context
          localStorage.setItem('phonechat_user', JSON.stringify(currentUser));
        }
        membersToInclude.push(contactUser.uid);
      } else {
        // For Live Mode, set up a generic UID for this user contact placeholder since Auth numbers must invite
        const contactId = 'contact_' + Math.random().toString(36).substring(3, 11);
        membersToInclude.push(contactId);
      }
    }

    if (!isFirebaseConfigured) {
      try {
        const titleName = isGroupRoom ? newRoomName : friendName || friendPhone;
        const roomCreated = mockFirebase.createRoom(titleName, membersToInclude, isGroupRoom);
        setActiveRoomId(roomCreated.id);
        setShowCreateModal(false);
        setNewRoomName('');
        setSelectedMembers([]);
        setFriendPhone('');
        setFriendName('');
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Live Firebase creation
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      
      const titleName = isGroupRoom ? newRoomName : friendName || friendPhone;
      const roomPayload = {
        name: isGroupRoom ? titleName : null,
        isGroup: isGroupRoom,
        members: Array.from(new Set([currentUser.uid, ...membersToInclude])),
        createdAt: serverTimestamp(),
        createdBy: currentUser.uid,
        lastMessageText: "Room created",
        lastMessageSenderName: "System",
        lastMessageSentAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'rooms'), roomPayload);
      setActiveRoomId(docRef.id);
      setShowCreateModal(false);
      setNewRoomName('');
      setSelectedMembers([]);
      setFriendPhone('');
      setFriendName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'rooms');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectMember = (uid: string) => {
    setSelectedMembers(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  // State for search filter
  const [searchTerm, setSearchTerm] = useState('');

  // Filter rooms based on searchable term
  const filteredRooms = rooms.filter(room => {
    const title = room.isGroup
      ? room.name
      : allProfiles.find(p => room.members.includes(p.uid) && p.uid !== currentUser.uid)?.displayName || room.name;
    return title?.toLowerCase().includes(searchTerm.toLowerCase());
  });

  return (
    <div id="chat-dashboard" className="flex h-[88vh] bg-slate-50 font-sans text-slate-900 border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
      {/* Sidebar: Channel Lists */}
      <aside className="w-80 border-r border-slate-200 bg-white flex flex-col shrink-0 shadow-sm">
        
        {/* User Account Bar */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3 max-w-[200px]">
            <img
              src={currentUser.photoURL}
              alt={currentUser.displayName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full border border-slate-200 shrink-0 bg-slate-100 object-cover shadow-sm"
            />
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-800 truncate leading-tight">
                {currentUser.displayName}
              </h3>
              <p className="text-[10px] text-slate-400 font-mono flex items-center gap-0.5 mt-0.5 truncate">
                <Phone className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                {currentUser.phoneNumber}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-600 block leading-relaxed">
              Online
            </span>
            <button
              onClick={onLogout}
              title="Log Out Profile"
              className="p-1 px-2.5 hover:bg-slate-100 hover:text-red-600 rounded-lg text-slate-500 transition-all text-[10px] flex items-center gap-1 font-sans border border-slate-200 cursor-pointer"
            >
              <LogOut className="w-3 h-3 shrink-0" />
              Exit
            </button>
          </div>
        </div>

        {/* Create Room Button Anchor */}
        <div className="p-4">
          <button
            onClick={() => setShowCreateModal(true)}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-100 pointer-events-auto cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add Chat or Group
          </button>
        </div>

        {/* Search messages/rooms input */}
        <div className="px-4 pb-3">
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
              <Search className="w-3.5 h-3.5 text-slate-400" />
            </span>
            <input
              type="text"
              placeholder="Search chats..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-full bg-slate-100 px-4 py-2 pl-9 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-200 leading-none transition-all"
            />
          </div>
        </div>

        {/* Segmented lists */}
        <div className="flex-1 overflow-y-auto px-2 space-y-1 pb-4">
          <div className="px-3 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Active Chat Rooms ({filteredRooms.length})
          </div>

          {filteredRooms.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 font-sans leading-relaxed">
              {searchTerm ? "No matching chats found." : "No chats yet. Add someone!"}
            </div>
          ) : (
            filteredRooms.map((room) => {
              const isActive = room.id === activeRoomId;
              const title = room.isGroup
                ? room.name
                : allProfiles.find(p => room.members.includes(p.uid) && p.uid !== currentUser.uid)?.displayName || 
                  room.name || 
                  `Chat with ${room.members.find(id => id !== currentUser.uid)?.substring(0, 8) || 'User'}`;

              return (
                <button
                  key={room.id}
                  onClick={() => setActiveRoomId(room.id)}
                  className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${
                    isActive
                      ? 'bg-blue-50 border border-blue-100/30 text-blue-900 shadow-sm shadow-blue-50/50'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className={`p-2.5 rounded-xl shrink-0 ${isActive ? 'bg-blue-600 text-white shadow-sm shadow-blue-200' : 'bg-slate-100 text-slate-500'}`}>
                    {room.isGroup ? <Users className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold truncate text-slate-800">
                        {title}
                      </span>
                      {room.lastMessageSentAt && (
                        <span className={`text-[9px] font-mono shrink-0 ml-1 ${isActive ? 'text-blue-500 font-bold' : 'text-slate-400'}`}>
                          {new Date(room.lastMessageSentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    {room.lastMessageText && (
                      <p className={`text-[11px] truncate leading-tight mt-1 ${isActive ? 'text-blue-800 font-medium' : 'text-slate-500'}`}>
                        {room.lastMessageSenderId === currentUser.uid ? 'You: ' : `${room.lastMessageSenderName || 'Other'}: `}
                        {room.lastMessageText}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Connection Mode Footer */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50 flex items-center gap-2.5 shadow-inner">
          <CircleDot className={`w-3.5 h-3.5 shrink-0 ${isFirebaseConfigured ? 'text-emerald-500' : 'text-amber-500 animate-pulse'}`} />
          <div className="min-w-0">
            <span className="text-[9px] font-bold block uppercase tracking-wider leading-none font-sans text-slate-600">
              {isFirebaseConfigured ? 'Firebase Production' : 'Local Sandbox'}
            </span>
            <span className="text-[9px] text-slate-400 block truncate leading-normal">
              {isFirebaseConfigured ? 'Listening database triggers' : 'Simulating in-memory socket'}
            </span>
          </div>
        </div>
      </aside>

      {/* Primary Message Area */}
      <div className="flex-1 flex flex-col bg-slate-50/30">
        {activeRoomId ? (
          <>
            {/* Room Header - Sleek Style */}
            {(() => {
              const currentRoom = rooms.find(r => r.id === activeRoomId);
              const titleName = currentRoom?.isGroup
                ? currentRoom.name
                : allProfiles.find(p => currentRoom?.members.includes(p.uid) && p.uid !== currentUser.uid)?.displayName || 
                  currentRoom?.name || 
                  "Dialogue Lounge";

              return (
                <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-8 shrink-0">
                  <div className="flex items-center space-x-4">
                    <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold font-sans uppercase">
                      {titleName.substring(0, 2)}
                    </div>
                    <div>
                      <h1 className="text-sm font-bold text-slate-950">{titleName}</h1>
                      <p className="text-[10px] font-semibold text-green-500 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                        Active Now
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {activeRoomId === 'room-global' && (
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-100 rounded-full px-3 py-1 animate-pulse shrink-0">
                        <Sparkles className="w-3 h-3 text-blue-600" />
                        Gemini Assistance Live
                      </div>
                    )}
                  </div>
                </header>
              );
            })()}

            {/* Message Stack container */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/60">
              <div className="flex justify-center">
                <span className="rounded-full bg-slate-200 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Today</span>
              </div>

              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400 font-sans space-y-2">
                  <MessageSquare className="w-8 h-8 text-slate-300" />
                  <p>Send a message below to start chatting!</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isOwn = msg.senderId === currentUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end space-x-3 max-w-[85%] ${
                        isOwn ? 'ml-auto flex-row-reverse space-x-reverse' : 'mr-auto'
                      }`}
                    >
                      <img
                        src={msg.senderPhoto}
                        alt={msg.senderName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full border border-slate-200 shrink-0 object-cover bg-slate-100 shadow-xs"
                      />

                      <div className="min-w-0">
                        <div className={`flex items-center gap-1.5 mb-1.5 ${isOwn ? 'justify-end' : ''}`}>
                          <span className="text-[10px] font-bold text-slate-600 font-sans">
                            {msg.senderName}
                          </span>
                          <span className="text-[8px] font-mono text-slate-400">
                            {new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <div
                          className={`p-4 rounded-2xl text-sm leading-relaxed ${
                            isOwn
                              ? 'rounded-br-none bg-blue-600 shadow-lg shadow-blue-100 text-white select-text'
                              : msg.senderId === 'system-agent'
                              ? 'rounded-bl-none bg-gradient-to-br from-indigo-50 to-blue-50 text-slate-800 border border-blue-100/50 shadow-sm shadow-slate-100 select-text font-medium'
                              : 'rounded-bl-none bg-white text-slate-700 border border-slate-100 shadow-sm shadow-slate-200/60 select-text'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Footer - Styled precisely as Sleek Interface */}
            <footer className="h-24 bg-white p-6 border-t border-slate-100 shrink-0">
              <form onSubmit={handleSendMessage} className="flex items-center space-x-4 rounded-2xl border border-slate-200 bg-slate-50 p-2 shadow-inner">
                <input
                  type="text"
                  placeholder={activeRoomId === 'room-global' ? "Type message (Mention 'gemini' for AI response)..." : "Type your message here..."}
                  required
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  className="flex-1 bg-transparent px-3 text-sm text-slate-800 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-6 py-2 text-sm font-bold text-white shadow-md shadow-blue-200 hover:bg-blue-700 cursor-pointer transition-colors"
                >
                  Send
                </button>
              </form>
            </footer>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400 font-sans leading-relaxed">
            Please choose or create a room on the left side to get started.
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-blue-600 to-blue-750 text-white p-5">
              <h3 className="text-sm font-bold flex items-center gap-1.5 font-sans uppercase tracking-wider">
                <UserPlus className="w-4 h-4 text-blue-100 shrink-0 animate-pulse" />
                Start Chat / Channel
              </h3>
            </div>

            <form onSubmit={handleCreateRoom} className="p-5 space-y-4">
              
              {/* Toggle Room Type */}
              <div className="flex bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsGroupRoom(false)}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${!isGroupRoom ? 'bg-white text-blue-600 shadow-sm border border-slate-100/30' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Direct (Phone)
                </button>
                <button
                  type="button"
                  onClick={() => setIsGroupRoom(true)}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${isGroupRoom ? 'bg-white text-blue-600 shadow-sm border border-slate-100/30' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Group Room
                </button>
              </div>

              {isGroupRoom ? (
                <>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Group Room Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bangladesh Techies"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-xs text-slate-900 font-sans"
                    />
                  </div>

                  {/* Member selection */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Add Members
                    </label>
                    <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1.5 bg-slate-50/50">
                      {allProfiles.filter(p => p.uid !== currentUser.uid).map(profile => {
                        const selected = selectedMembers.includes(profile.uid);
                        return (
                          <button
                            key={profile.uid}
                            type="button"
                            onClick={() => toggleSelectMember(profile.uid)}
                            className={`w-full flex items-center justify-between p-1.5 rounded-lg text-left transition-all text-xs border ${selected ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-100 hover:bg-slate-50'}`}
                          >
                            <span className="font-semibold">{profile.displayName}</span>
                            {selected && <span className="text-[10px] bg-blue-500 text-white px-1.5 py-0.5 rounded-md font-bold uppercase leading-none">Selected</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Contact's Phone Number
                    </label>
                    <div className="flex gap-2">
                      <span className="px-3.5 py-2 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold text-slate-500 shrink-0 self-center">
                        +880
                      </span>
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 1700000000"
                        value={friendPhone}
                        onChange={(e) => setFriendPhone(e.target.value.replace(/[^0-9]/g, ''))}
                        className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-xs text-slate-900 font-sans"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Contact's Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Abdullah Maruf"
                      value={friendName}
                      onChange={(e) => setFriendName(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-xs text-slate-900 font-sans"
                    />
                  </div>
                </>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 border border-slate-250 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 text-xs text-center transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 text-xs text-center transition-all cursor-pointer disabled:opacity-50 shadow-md shadow-blue-105"
                >
                  {loading ? 'Creating...' : 'Open Chat'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
