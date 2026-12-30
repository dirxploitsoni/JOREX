import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator
} from 'react-native';
import { collection, getDocs, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase.js';

export default function NewChatScreen({ navigation }) {
  const currentUser = auth.currentUser;
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((u) => u.uid !== currentUser?.uid);
        setUsers(list);
      } catch (err) {
        setErrorMsg('Users load nahi ho paaye: ' + err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [currentUser]);

  const startDirectChat = async (targetUser) => {
    if (!currentUser?.uid || !targetUser?.uid) return;
    setCreatingId(targetUser.uid);
    setErrorMsg('');

    try {
      const sortedIds = [currentUser.uid, targetUser.uid].sort();
      const roomId = `${sortedIds[0]}_${sortedIds[1]}`;
      const roomRef = doc(db, 'chatRooms', roomId);
      const roomSnap = await getDoc(roomRef);

      const myName = currentUser.displayName || currentUser.email?.split('@')[0] || 'User';
      const targetName = targetUser.name || targetUser.email?.split('@')[0] || 'User';

      if (!roomSnap.exists()) {
        await setDoc(roomRef, {
          roomId,
          isGroup: false,
          groupName: null,
          adminIds: [],
          members: [currentUser.uid, targetUser.uid],
          memberNames: {
            [currentUser.uid]: myName,
            [targetUser.uid]: targetName
          },
          lastMessage: '',
          lastMessageTime: serverTimestamp(),
          createdAt: serverTimestamp()
        });
      }

      navigation.replace('Chat', {
        roomId,
        title: targetName,
        isGroup: false
      });
    } catch (err) {
      setErrorMsg('Chat start nahi ho saki: ' + err.message);
      setCreatingId(null);
    }
  };

  const renderUser = ({ item }) => {
    const displayName = item.name || item.email || 'User';
    const isBusy = creatingId === item.uid;

    return (
      <TouchableOpacity
        style={styles.userCard}
        onPress={() => startDirectChat(item)}
        disabled={isBusy}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{displayName}</Text>
          <Text style={styles.userEmail}>{item.email || ''}</Text>
        </View>
        {isBusy && <ActivityIndicator size="small" color="#60a5fa" />}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.uid || item.id}
          renderItem={renderUser}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Koi aur user nahi mila. Dusre account se sign up karke test karein.
            </Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  errorText: { color: '#f87171', padding: 12, fontSize: 13 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b'
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  avatarText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  userInfo: { flex: 1 },
  userName: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  userEmail: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  emptyText: { color: '#94a3b8', textAlign: 'center', marginTop: 60, paddingHorizontal: 24 }
});
