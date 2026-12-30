import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  deleteField,
  increment,
  arrayUnion,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';

function MessageTicks({ status = 'sent', seenBy = [], memberIds = [], myUid }) {
  const otherMembers = (memberIds || []).filter((id) => id && id !== myUid);

  const allSeen =
    otherMembers.length > 0
      ? otherMembers.every((id) => seenBy.includes(id))
      : status === 'seen' || seenBy.length > 0;

  const isDelivered = allSeen || status === 'delivered';

  // 2 Dark Black Ticks: seen by recipient(s)
  if (allSeen) {
    return (
      <Text style={[styles.tickText, styles.tickSeen]} accessibilityLabel="Seen">
        ✓✓
      </Text>
    );
  }

  // 2 Grey Ticks: delivered
  if (isDelivered) {
    return (
      <Text
        style={[styles.tickText, styles.tickDelivered]}
        accessibilityLabel="Delivered"
      >
        ✓✓
      </Text>
    );
  }

  // 1 Grey Tick: sent
  return (
    <Text style={[styles.tickText, styles.tickSent]} accessibilityLabel="Sent">
      ✓
    </Text>
  );
}

export default function ChatScreen({
  conversation,
  currentUser,
  onBack
}) {
  const activeUser = currentUser || auth.currentUser;
  const myUid = activeUser?.uid;
  const conversationId = conversation?.id;
  const isGroup = conversation?.type === 'group';
  const memberIds = conversation?.memberIds || [];

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const scrollRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  const myDisplayName =
    conversation?.memberNames?.[myUid] ||
    activeUser?.displayName ||
    'User';

  const setTypingState = async (active) => {
    if (!conversationId || !myUid) return;
    if (isTypingRef.current === active) return;
    isTypingRef.current = active;

    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        [`typingUsers.${myUid}`]: active
          ? {
              name: myDisplayName,
              updatedAt: Date.now()
            }
          : deleteField()
      });
    } catch (_) {}
  };

  useEffect(() => {
    if (!conversationId || !myUid) return;

    // Reset unread badge count for current user when chat is opened
    updateDoc(doc(db, 'conversations', conversationId), {
      [`unreadCounts.${myUid}`]: 0
    }).catch(() => {});

    const msgRef = collection(db, 'conversations', conversationId, 'messages');
    const q = query(msgRef, orderBy('createdAt', 'asc'));

    const unsubMessages = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setMessages(list);

      // Mark messages from other users as 'seen' in real time
      list.forEach((m) => {
        if (m.senderId && m.senderId !== myUid) {
          const alreadySeen =
            Array.isArray(m.seenBy) && m.seenBy.includes(myUid);
          if (!alreadySeen || m.status !== 'seen') {
            updateDoc(
              doc(db, 'conversations', conversationId, 'messages', m.id),
              {
                seenBy: arrayUnion(myUid),
                status: 'seen'
              }
            ).catch(() => {});
          }
        }
      });

      // Keep unread count zero while viewing chat
      updateDoc(doc(db, 'conversations', conversationId), {
        [`unreadCounts.${myUid}`]: 0
      }).catch(() => {});
    });

    const convRef = doc(db, 'conversations', conversationId);
    const unsubTyping = onSnapshot(convRef, (snap) => {
      const data = snap.data();
      setTypingUsers(data?.typingUsers || {});
    });

    return () => {
      unsubMessages();
      unsubTyping();
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      setTypingState(false);
    };
  }, [conversationId, myUid]);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length]);

  const handleChangeText = (value) => {
    setText(value);

    if (!conversationId || !myUid) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (value.trim().length > 0) {
      setTypingState(true);
      typingTimeoutRef.current = setTimeout(() => {
        setTypingState(false);
      }, 1800);
    } else {
      setTypingState(false);
    }
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || !myUid || !conversationId) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    setTypingState(false);
    setText('');

    await addDoc(
      collection(db, 'conversations', conversationId, 'messages'),
      {
        text: trimmed,
        senderId: myUid,
        senderName: myDisplayName,
        status: 'sent',
        seenBy: [myUid],
        createdAt: serverTimestamp()
      }
    );

    const convUpdate = {
      lastMessage: isGroup ? `${myDisplayName}: ${trimmed}` : trimmed,
      lastMessageSenderId: myUid,
      lastMessageStatus: 'sent',
      updatedAt: serverTimestamp()
    };

    // Increment unread count for all other members so badge appears on their HomeScreen
    memberIds.forEach((uid) => {
      if (uid && uid !== myUid) {
        convUpdate[`unreadCounts.${uid}`] = increment(1);
      }
    });

    await updateDoc(doc(db, 'conversations', conversationId), convUpdate);
  };

  const handleBackPress = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    setTypingState(false);
    if (typeof onBack === 'function') {
      onBack();
    }
  };

  const activeTypers = Object.entries(typingUsers || {})
    .filter(([uid, info]) => {
      if (!uid || uid === myUid || !info) return false;
      const age = Date.now() - Number(info.updatedAt || 0);
      return age < 5000;
    })
    .map(
      ([uid, info]) => info.name || conversation?.memberNames?.[uid] || 'User'
    );

  let typingLabel = '';
  if (activeTypers.length > 0) {
    if (isGroup) {
      typingLabel =
        activeTypers.length === 1
          ? `${activeTypers[0]} typing...`
          : `${activeTypers.join(', ')} typing...`;
    } else {
      typingLabel = 'typing...';
    }
  }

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
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBackPress}
          style={styles.backBtn}
          activeOpacity={0.75}
        >
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.title} numberOfLines={1}>
            {conversation?.title || 'Chat'}
          </Text>
          {typingLabel ? (
            <Text style={styles.typingHeaderText} numberOfLines={1}>
              {typingLabel}
            </Text>
          ) : null}
        </View>

        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((msg) => {
          const mine = msg.senderId === myUid;
          return (
            <View
              key={msg.id}
              style={[
                styles.bubbleWrap,
                mine ? styles.myBubbleWrap : styles.otherBubbleWrap
              ]}
            >
              {!mine && isGroup && msg.senderName && (
                <Text style={styles.senderLabel}>{msg.senderName}</Text>
              )}

              <View
                style={[
                  styles.bubble,
                  mine ? styles.myBubble : styles.otherBubble
                ]}
              >
                <View style={styles.bubbleRow}>
                  <Text
                    style={[styles.msgText, mine && styles.myMsgText]}
                  >
                    {msg.text}
                  </Text>
                  {mine ? (
                    <MessageTicks
                      status={msg.status}
                      seenBy={msg.seenBy || []}
                      memberIds={memberIds}
                      myUid={myUid}
                    />
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}

        {typingLabel ? (
          <View style={styles.typingBubbleWrap}>
            <View style={styles.typingBubble}>
              <Text style={styles.typingBubbleText}>{typingLabel}</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.inputBar}>
        <TextInput
          value={text}
          onChangeText={handleChangeText}
          placeholder="Message..."
          placeholderTextColor="#71717A"
          style={styles.input}
          onSubmitEditing={handleSend}
          returnKeyType="send"
        />
        <TouchableOpacity
          style={styles.sendBtn}
          onPress={handleSend}
          activeOpacity={0.85}
        >
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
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
    fontWeight: '700',
    color: '#111111'
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111111'
  },
  typingHeaderText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#52525B',
    marginTop: 1
  },
  messagesList: {
    flex: 1,
    width: '100%'
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    flexGrow: 1
  },
  bubbleWrap: {
    maxWidth: '80%'
  },
  myBubbleWrap: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end'
  },
  otherBubbleWrap: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start'
  },
  senderLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#52525B',
    marginBottom: 3,
    marginLeft: 4
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14
  },
  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6
  },
  myBubble: {
    backgroundColor: '#111111'
  },
  otherBubble: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB'
  },
  msgText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#111111',
    flexShrink: 1
  },
  myMsgText: {
    color: '#FFFFFF'
  },
  tickText: {
    fontSize: 11,
    letterSpacing: -1,
    lineHeight: 14,
    flexShrink: 0
  },
  tickSent: {
    color: '#9CA3AF',
    fontWeight: '600'
  },
  tickDelivered: {
    color: '#A1A1AA',
    fontWeight: '700'
  },
  tickSeen: {
    color: '#FFFFFF',
    fontWeight: '900'
  },
  typingBubbleWrap: {
    alignSelf: 'flex-start',
    marginTop: 2
  },
  typingBubble: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E5E7EB'
  },
  typingBubbleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#52525B'
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    gap: 10,
    flexShrink: 0
  },
  input: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111111',
    backgroundColor: '#FAFAFA'
  },
  sendBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center'
  },
  sendText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700'
  }
});
