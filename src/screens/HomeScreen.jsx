import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  Platform,
  ActivityIndicator
} from 'react-native';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import VerifiedTick from '../components/VerifiedTick';

import { signOut } from 'firebase/auth';
import { auth, db } from '../config/firebase';

function LogoutIcon({ size = 20, color = '#111111' }) {
  if (Platform.OS === 'web') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
    );
  }
  return <Text style={{ color, fontSize: size, fontWeight: '700' }}>⎋</Text>;
}

function getInitials(label = '') {
  const parts = label.trim().split(/\s+/);
  if (!parts[0]) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function formatTime(ts) {
  if (!ts) return '';
  const date = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function HomeScreen({
  currentUser,
  onOpenChat,
  onLoggedOut
}) {
  const activeUser = currentUser || auth.currentUser;
  const myUid = activeUser?.uid;

  const [threads, setThreads] = useState([]);
  const [users, setUsers] = useState([]);
  const [loadingThreads, setLoadingThreads] = useState(true);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [groupName, setGroupName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, []);

  useEffect(() => {
    const usersRef = collection(db, 'users');
    const unsub = onSnapshot(usersRef, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => u.id !== myUid);
      setUsers(list);
    });
    return () => unsub();
  }, [myUid]);

  useEffect(() => {
    if (!myUid) {
      setThreads([]);
      setLoadingThreads(false);
      return;
    }

    setLoadingThreads(true);
    const convRef = collection(db, 'conversations');
    const q = query(convRef, where('memberIds', 'array-contains', myUid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        // Mark incoming undelivered messages as 'delivered' when user is on Home
        items.forEach((thread) => {
          if (
            thread.lastMessageSenderId &&
            thread.lastMessageSenderId !== myUid &&
            thread.lastMessageStatus === 'sent'
          ) {
            updateDoc(doc(db, 'conversations', thread.id), {
              lastMessageStatus: 'delivered'
            }).catch(() => {});
          }
        });

        // Sort latest incoming or outgoing activity to top
        items.sort((a, b) => {
          const ta = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
          const tb = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
          return tb - ta;
        });

        setThreads(items);
        setLoadingThreads(false);
      },
      () => setLoadingThreads(false)
    );

    return () => unsub();
  }, [myUid]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return users;
    return users.filter((u) => {
      const usernameMatch = (u.username || '').toLowerCase().includes(q);
      const nameMatch = (u.name || '').toLowerCase().includes(q);
      return usernameMatch || nameMatch;
    });
  }, [users, searchQuery]);

  const getOtherUserForThread = (thread) => {
    if (thread.type === 'group') return null;
    const otherId = (thread.memberIds || []).find((id) => id !== myUid);
    return users.find((u) => u.id === otherId) || null;
  };

  const getThreadDisplayTitle = (thread) => {
    if (thread.type === 'group') {
      return thread.title || 'Group';
    }
    const otherId = (thread.memberIds || []).find((id) => id !== myUid);
    const otherUser = users.find((u) => u.id === otherId);
    return (
      otherUser?.name ||
      otherUser?.username ||
      thread.memberNames?.[otherId] ||
      'Chat'
    );
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      if (typeof onLoggedOut === 'function') {
        onLoggedOut();
      }
    } catch (_) {}
  };

  const openChatThread = async (threadPayload) => {
    if (myUid && threadPayload?.id) {
      await updateDoc(doc(db, 'conversations', threadPayload.id), {
        [`unreadCounts.${myUid}`]: 0
      }).catch(() => {});
    }
    if (typeof onOpenChat === 'function') {
      onOpenChat(threadPayload);
    }
  };

  const openNewChatWindow = () => {
    setSearchQuery('');
    setNewChatOpen(true);
  };

  const closeNewChatWindow = () => {
    setNewChatOpen(false);
    setSearchQuery('');
  };

  const handleSelectUser = async (targetUser) => {
    if (!myUid || !targetUser?.id) return;
    closeNewChatWindow();

    const sortedPair = [myUid, targetUser.id].sort();
    const directId = `direct_${sortedPair[0]}_${sortedPair[1]}`;
    const existing = threads.find((t) => t.id === directId);

    const myDisplay = activeUser?.displayName || 'User';
    const targetDisplay = targetUser.name || targetUser.username || 'User';

    const chatDoc = existing || {
      id: directId,
      type: 'direct',
      memberIds: sortedPair,
      memberNames: {
        [myUid]: myDisplay,
        [targetUser.id]: targetDisplay
      },
      unreadCounts: {
        [myUid]: 0,
        [targetUser.id]: 0
      },
      lastMessage: '',
      updatedAt: serverTimestamp()
    };

    if (!existing) {
      await setDoc(
        doc(db, 'conversations', directId),
        {
          type: 'direct',
          memberIds: sortedPair,
          memberNames: chatDoc.memberNames,
          unreadCounts: chatDoc.unreadCounts,
          lastMessage: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    }

    await openChatThread({
      ...chatDoc,
      title: targetDisplay,
      user: targetUser
    });
  };

  const openCreateGroupWindow = () => {
    setGroupName('');
    setSelectedMemberIds([]);
    setNewChatOpen(false);
    setGroupModalOpen(true);
  };

  const toggleMember = (id) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirmCreateGroup = async () => {
    const trimmed = groupName.trim();
    if (!myUid || !trimmed || selectedMemberIds.length === 0 || creatingGroup) {
      return;
    }

    try {
      setCreatingGroup(true);
      const allMemberIds = Array.from(new Set([myUid, ...selectedMemberIds]));
      const memberNames = {
        [myUid]: activeUser?.displayName || 'User'
      };
      const unreadCounts = { [myUid]: 0 };

      selectedMemberIds.forEach((uid) => {
        const found = users.find((u) => u.id === uid);
        if (found) {
          memberNames[uid] = found.name || found.username || 'User';
        }
        unreadCounts[uid] = 0;
      });

      const docRef = await addDoc(collection(db, 'conversations'), {
        type: 'group',
        title: trimmed,
        createdBy: myUid,
        memberIds: allMemberIds,
        memberNames,
        unreadCounts,
        lastMessage: `${allMemberIds.length} members`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      const created = {
        id: docRef.id,
        type: 'group',
        title: trimmed,
        memberIds: allMemberIds,
        memberNames
      };

      setGroupModalOpen(false);
      setGroupName('');
      setSelectedMemberIds([]);

      await openChatThread(created);
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        Platform.OS === 'web' && {
          height: '100dvh',
          maxHeight: '100dvh',
          minHeight: '100dvh',
          overflow: 'hidden'
        }
      ]}
    >
      {/* Top Bar: Only "Chat" next to Logout Icon */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={handleLogout}
            style={styles.logoutIconBtn}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Logout"
          >
            <LogoutIcon size={20} color="#111111" />
          </TouchableOpacity>
          <Text style={styles.headerLabel}>Chat</Text>
        </View>
      </View>

      {/* Conversations List */}
      <ScrollView
        style={styles.chatList}
        contentContainerStyle={styles.chatListContent}
        showsVerticalScrollIndicator={false}
      >
        {loadingThreads ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="small" color="#111111" />
          </View>
        ) : threads.length === 0 ? (
          <View style={styles.centerState}>
            <Text style={styles.emptyTitle}>No conversations yet</Text>
            <Text style={styles.emptySub}>
              Tap the bottom button to message someone or create a group.
            </Text>
          </View>
        ) : (
          threads.map((item) => {
            const title = getThreadDisplayTitle(item);
            const isGroup = item.type === 'group';
            const otherUser = getOtherUserForThread(item);
            const unreadCount = Number(item.unreadCounts?.[myUid] || 0);
            const hasUnread = unreadCount > 0;

            return (
              <TouchableOpacity
                key={item.id}
                style={styles.chatRow}
                onPress={() => openChatThread({ ...item, title, user: otherUser })}
                activeOpacity={0.7}
              >
                <View style={[styles.avatar, isGroup && styles.groupAvatar]}>
                  <Text
                    style={[
                      styles.avatarText,
                      isGroup && styles.groupAvatarText
                    ]}
                  >
                    {getInitials(title)}
                  </Text>
                </View>

                <View style={styles.chatMeta}>
                  <View style={styles.chatTopLine}>
                    <View style={styles.chatNameRow}>
                      <Text
                        style={[
                          styles.chatName,
                          hasUnread && styles.chatNameUnread
                        ]}
                        numberOfLines={1}
                      >
                        {title}
                      </Text>
                      {!isGroup && (
                        <VerifiedTick verified={Boolean(otherUser?.tick)} size={15} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.chatTime,
                        hasUnread && styles.chatTimeUnread
                      ]}
                    >
                      {formatTime(item.updatedAt)}
                    </Text>
                  </View>

                  <View style={styles.chatBottomLine}>
                    <Text
                      style={[
                        styles.chatPreview,
                        hasUnread && styles.chatPreviewUnread
                      ]}
                      numberOfLines={1}
                    >
                      {item.lastMessage || 'Tap to start messaging'}
                    </Text>

                    {hasUnread ? (
                      <View style={styles.unreadBubble}>
                        <Text style={styles.unreadCountText}>
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Side Floating Button for New Chat */}
      <TouchableOpacity
        style={styles.fabBtn}
        onPress={openNewChatWindow}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>

      {/* New Chat Window */}
      <Modal
        visible={newChatOpen}
        animationType="slide"
        transparent={false}
        onRequestClose={closeNewChatWindow}
      >
        <View
          style={[
            styles.modalContainer,
            Platform.OS === 'web' && {
              height: '100dvh',
              maxHeight: '100dvh',
              overflow: 'hidden'
            }
          ]}
        >
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={closeNewChatWindow}
              style={styles.backBtn}
              activeOpacity={0.75}
            >
              <Text style={styles.backArrow}>←</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>New Chat</Text>
            <View style={{ width: 34 }} />
          </View>

          <View style={styles.searchBoxWrap}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by username or full name..."
              placeholderTextColor="#71717A"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
            />
          </View>

          <TouchableOpacity
            style={styles.createGroupRow}
            onPress={openCreateGroupWindow}
            activeOpacity={0.75}
          >
            <View style={styles.groupActionIcon}>
              <Text style={styles.groupActionPlus}>+</Text>
            </View>
            <View style={styles.createGroupTextWrap}>
              <Text style={styles.createGroupTitle}>Create Group</Text>
              <Text style={styles.createGroupSub}>
                Start a group with selected members
              </Text>
            </View>
            <Text style={styles.rowChevron}>›</Text>
          </TouchableOpacity>

          <Text style={styles.sectionLabel}>Users</Text>

          <ScrollView
            style={styles.usersScroll}
            contentContainerStyle={styles.usersScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {filteredUsers.length === 0 ? (
              <View style={styles.centerState}>
                <Text style={styles.emptySub}>
                  No user found matching that username or name.
                </Text>
              </View>
            ) : (
              filteredUsers.map((user) => (
                <TouchableOpacity
                  key={user.id}
                  style={styles.userRow}
                  onPress={() => handleSelectUser(user)}
                  activeOpacity={0.7}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {getInitials(user.name || user.username)}
                    </Text>
                  </View>
                  <View style={styles.userInfo}>
                    <View style={styles.usernameRow}>
                      <Text style={styles.userUsername} numberOfLines={1}>
                        @{user.username || 'user'}
                      </Text>
                      <VerifiedTick verified={Boolean(user.tick)} size={15} />
                    </View>
                    <Text style={styles.userFullName} numberOfLines={1}>
                      {user.name || ''}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Create Group Window */}
      <Modal
        visible={groupModalOpen}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setGroupModalOpen(false)}
      >
        <View
          style={[
            styles.modalContainer,
            Platform.OS === 'web' && {
              height: '100dvh',
              maxHeight: '100dvh',
              overflow: 'hidden'
            }
          ]}
        >
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => {
                setGroupModalOpen(false);
                setNewChatOpen(true);
              }}
              style={styles.backBtn}
              activeOpacity={0.75}
            >
              <Text style={styles.backArrow}>←</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Create Group</Text>
            <View style={{ width: 34 }} />
          </View>

          <View style={styles.groupFormBox}>
            <Text style={styles.fieldLabel}>Group Name</Text>
            <TextInput
              value={groupName}
              onChangeText={setGroupName}
              placeholder="Enter group name"
              placeholderTextColor="#71717A"
              style={styles.searchInput}
            />
          </View>

          <Text style={styles.sectionLabel}>
            Select Members ({selectedMemberIds.length})
          </Text>

          <ScrollView
            style={styles.usersScroll}
            contentContainerStyle={styles.usersScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {users.map((user) => {
              const checked = selectedMemberIds.includes(user.id);
              return (
                <TouchableOpacity
                  key={user.id}
                  style={styles.userRow}
                  onPress={() => toggleMember(user.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {getInitials(user.name || user.username)}
                    </Text>
                  </View>
                  <View style={styles.userInfo}>
                    <View style={styles.usernameRow}>
                      <Text style={styles.userUsername} numberOfLines={1}>
                        @{user.username || 'user'}
                      </Text>
                      <VerifiedTick verified={Boolean(user.tick)} size={15} />
                    </View>
                    <Text style={styles.userFullName} numberOfLines={1}>
                      {user.name || ''}
                    </Text>
                  </View>
                  <View
                    style={[styles.checkbox, checked && styles.checkboxChecked]}
                  >
                    {checked && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={[
                styles.confirmGroupBtn,
                (!groupName.trim() ||
                  selectedMemberIds.length === 0 ||
                  creatingGroup) &&
                  styles.confirmGroupBtnDisabled
              ]}
              onPress={handleConfirmCreateGroup}
              disabled={
                !groupName.trim() ||
                selectedMemberIds.length === 0 ||
                creatingGroup
              }
              activeOpacity={0.85}
            >
              {creatingGroup ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.confirmGroupText}>Create Group</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden'
  },
  header: {
    height: 58,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    flexShrink: 0
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  logoutIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F4F5',
    cursor: 'pointer'
  },
  headerLabel: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111111',
    letterSpacing: -0.2
  },
  chatList: {
    flex: 1,
    width: '100%'
  },
  chatListContent: {
    paddingBottom: 96,
    flexGrow: 1
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 48
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111111',
    marginBottom: 4
  },
  emptySub: {
    fontSize: 13,
    color: '#71717A',
    textAlign: 'center'
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF'
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    flexShrink: 0
  },
  groupAvatar: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#111111'
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700'
  },
  groupAvatarText: {
    color: '#111111'
  },
  chatMeta: {
    flex: 1,
    minWidth: 0
  },
  chatTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4
  },
  chatNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    minWidth: 0
  },
  chatName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111111',
    flexShrink: 1
  },
  chatNameUnread: {
    fontWeight: '800',
    color: '#000000'
  },
  chatTime: {
    fontSize: 12,
    color: '#71717A'
  },
  chatTimeUnread: {
    color: '#111111',
    fontWeight: '700'
  },
  chatBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  chatPreview: {
    fontSize: 13,
    color: '#52525B',
    flex: 1
  },
  chatPreviewUnread: {
    color: '#111111',
    fontWeight: '700'
  },
  unreadBubble: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  unreadCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800'
  },
  fabBtn: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  fabIcon: {
    color: '#FFFFFF',
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '500'
  },
  modalContainer: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden'
  },
  modalHeader: {
    height: 56,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F4F5'
  },
  backArrow: {
    fontSize: 18,
    color: '#111111',
    fontWeight: '700'
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111111'
  },
  searchBoxWrap: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    flexShrink: 0
  },
  searchInput: {
    height: 46,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111111',
    backgroundColor: '#FAFAFA'
  },
  createGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FAFAFA',
    flexShrink: 0
  },
  groupActionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },
  groupActionPlus: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '600'
  },
  createGroupTextWrap: {
    flex: 1
  },
  createGroupTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111111',
    marginBottom: 2
  },
  createGroupSub: {
    fontSize: 12,
    color: '#52525B'
  },
  rowChevron: {
    fontSize: 22,
    color: '#111111',
    fontWeight: '600',
    marginLeft: 8
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#52525B',
    letterSpacing: 0.5,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
    flexShrink: 0
  },
  usersScroll: {
    flex: 1,
    width: '100%'
  },
  usersScrollContent: {
    paddingBottom: 24
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6'
  },
  userInfo: {
    flex: 1,
    minWidth: 0
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2
  },
  userUsername: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111111',
    flexShrink: 1
  },
  userFullName: {
    fontSize: 13,
    color: '#52525B'
  },
  groupFormBox: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 6,
    flexShrink: 0
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111111'
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF'
  },
  checkboxChecked: {
    backgroundColor: '#111111'
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800'
  },
  modalFooter: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    flexShrink: 0
  },
  confirmGroupBtn: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center'
  },
  confirmGroupBtnDisabled: {
    opacity: 0.4
  },
  confirmGroupText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700'
  }
});
