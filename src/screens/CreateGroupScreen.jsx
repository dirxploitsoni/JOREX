import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator
} from 'react-native';
import { collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase.js';

export default function CreateGroupScreen({ navigation }) {
  const currentUser = auth.currentUser;
  const [groupName, setGroupName] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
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

  const toggleSelect = (uid) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateGroup = async () => {
    setErrorMsg('');
    const cleanName = groupName.trim();
    if (!cleanName) {
      setErrorMsg('Kripya group ka naam daalein.');
      return;
    }
    if (selectedIds.length < 1) {
      setErrorMsg('Group banane ke liye kam se kam 1 member select karein.');
      return;
    }
    if (!currentUser?.uid) return;

    setCreating(true);
    try {
      const myName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Admin';
      const memberNames = { [currentUser.uid]: myName };

      users.forEach((u) => {
        if (selectedIds.includes(u.uid)) {
          memberNames[u.uid] = u.name || u.email?.split('@')[0] || 'Member';
        }
      });

      const members = [currentUser.uid, ...selectedIds];

      const docRef = await addDoc(collection(db, 'chatRooms'), {
        isGroup: true,
        groupName: cleanName,
        adminIds: [currentUser.uid],
        members,
        memberNames,
        lastMessage: `${myName} created group "${cleanName}"`,
        lastMessageTime: serverTimestamp(),
        createdAt: serverTimestamp()
      });

      navigation.replace('Chat', {
        roomId: docRef.id,
        title: cleanName,
        isGroup: true
      });
    } catch (err) {
      setErrorMsg('Group nahi ban paya: ' + err.message);
      setCreating(false);
    }
  };

  const renderItem = ({ item }) => {
    const isSelected = selectedIds.includes(item.uid);
    const displayName = item.name || item.email || 'User';

    return (
      <TouchableOpacity
        style={[styles.userRow, isSelected && styles.selectedRow]}
        onPress={() => toggleSelect(item.uid)}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.userName}>{displayName}</Text>
        <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
          {isSelected && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

      <TextInput
        style={styles.input}
        placeholder="Enter group name..."
        placeholderTextColor="#888"
        value={groupName}
        onChangeText={setGroupName}
      />

      <Text style={styles.sectionTitle}>
        Select Members ({selectedIds.length} selected)
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color="#059669" style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.uid || item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 80 }}
        />
      )}

      <TouchableOpacity
        style={styles.createBtn}
        onPress={handleCreateGroup}
        disabled={creating}
      >
        {creating ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.createBtnText}>Create Group</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 16, position: 'relative' },
  errorText: { color: '#f87171', fontSize: 13, marginBottom: 10 },
  input: {
    backgroundColor: '#1e293b',
    color: '#fff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 16
  },
  sectionTitle: { color: '#94a3b8', fontSize: 13, fontWeight: 'bold', marginBottom: 10 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 8,
    backgroundColor: '#1e293b'
  },
  selectedRow: { borderWidth: 1, borderColor: '#10b981' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10
  },
  avatarText: { color: '#fff', fontWeight: 'bold' },
  userName: { color: '#fff', fontSize: 15, flex: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#64748b',
    justifyContent: 'center',
    alignItems: 'center'
  },
  checkboxActive: { backgroundColor: '#059669', borderColor: '#059669' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
  createBtn: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center'
  },
  createBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 }
});
