import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const STORAGE_KEY = 'cd_borrowing_app_data_v1';
const PENALTY_PER_DAY = 2;
const BORROW_DAYS = 7;

const INITIAL_INVENTORY = [
  { id: '1', title: 'Thriller', artist: 'Michael Jackson', availableCopies: 3 },
  { id: '2', title: 'Back in Black', artist: 'AC/DC', availableCopies: 2 },
  { id: '3', title: '21', artist: 'Adele', availableCopies: 4 },
  { id: '4', title: 'Hybrid Theory', artist: 'Linkin Park', availableCopies: 2 },
  { id: '5', title: '1989', artist: 'Taylor Swift', availableCopies: 3 },
];

const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString();
};

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getPenalty = (dueDateString, returnDate = new Date()) => {
  const dueDate = startOfDay(new Date(dueDateString));
  const currentDate = startOfDay(returnDate);

  if (currentDate <= dueDate) return 0;

  const diffMs = currentDate.getTime() - dueDate.getTime();
  const overdueDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return overdueDays * PENALTY_PER_DAY;
};

export default function App() {
  const [inventory, setInventory] = useState([]);
  const [borrowed, setBorrowed] = useState([]);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalBorrowedAllTime, setTotalBorrowedAllTime] = useState(0);
  const [loading, setLoading] = useState(true);

  const [borrowModalVisible, setBorrowModalVisible] = useState(false);
  const [selectedCd, setSelectedCd] = useState(null);
  const [borrowerName, setBorrowerName] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!loading) {
      saveData();
    }
  }, [inventory, borrowed, totalIncome, totalBorrowedAllTime, loading]);

  const loadData = async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setInventory(parsed.inventory || INITIAL_INVENTORY);
        setBorrowed(parsed.borrowed || []);
        setTotalIncome(parsed.totalIncome || 0);
        setTotalBorrowedAllTime(parsed.totalBorrowedAllTime || 0);
      } else {
        setInventory(INITIAL_INVENTORY);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to load saved data.');
      setInventory(INITIAL_INVENTORY);
    } finally {
      setLoading(false);
    }
  };

  const saveData = async () => {
    try {
      const data = {
        inventory,
        borrowed,
        totalIncome,
        totalBorrowedAllTime,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      Alert.alert('Error', 'Failed to save data.');
    }
  };

  const openBorrowModal = (cd) => {
    if (cd.availableCopies <= 0) {
      Alert.alert('CD not available', 'CD not available.');
      return;
    }
    setSelectedCd(cd);
    setBorrowerName('');
    setBorrowModalVisible(true);
  };

  const borrowCd = () => {
    if (!selectedCd) return;

    if (!borrowerName.trim()) {
      Alert.alert('Missing name', 'Please enter the borrower name.');
      return;
    }

    const targetCd = inventory.find((item) => item.id === selectedCd.id);
    if (!targetCd || targetCd.availableCopies <= 0) {
      Alert.alert('CD not available', 'CD not available.');
      setBorrowModalVisible(false);
      return;
    }

    const borrowDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(borrowDate.getDate() + BORROW_DAYS);

    const newBorrowRecord = {
      recordId: Date.now().toString(),
      cdId: selectedCd.id,
      title: selectedCd.title,
      artist: selectedCd.artist,
      borrowerName: borrowerName.trim(),
      borrowDate: borrowDate.toISOString(),
      dueDate: dueDate.toISOString(),
    };

    setInventory((prev) =>
      prev.map((item) =>
        item.id === selectedCd.id
          ? { ...item, availableCopies: item.availableCopies - 1 }
          : item
      )
    );

    setBorrowed((prev) => [...prev, newBorrowRecord]);
    setTotalBorrowedAllTime((prev) => prev + 1);

    setBorrowModalVisible(false);
    setSelectedCd(null);
    setBorrowerName('');
  };

  const returnCd = (record) => {
    const penalty = getPenalty(record.dueDate);

    setInventory((prev) =>
      prev.map((item) =>
        item.id === record.cdId
          ? { ...item, availableCopies: item.availableCopies + 1 }
          : item
      )
    );

    setBorrowed((prev) => prev.filter((item) => item.recordId !== record.recordId));
    setTotalIncome((prev) => prev + penalty);

    Alert.alert(
      'CD Returned',
      penalty > 0
        ? `Returned successfully. Penalty: PHP ${penalty}`
        : 'Returned successfully. No penalty.'
    );
  };

  const borrowedWithPenalty = useMemo(() => {
    return borrowed.map((item) => ({
      ...item,
      currentPenalty: getPenalty(item.dueDate),
    }));
  }, [borrowed]);

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.loadingText}>Loading records...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.header}>CD Borrowing and Return Manager</Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Total Income</Text>
            <Text style={styles.summaryValue}>PHP {totalIncome}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Total Borrowed</Text>
            <Text style={styles.summaryValue}>{totalBorrowedAllTime}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Available CDs</Text>
        {inventory.map((cd) => (
          <View key={cd.id} style={styles.cardAvailable}>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle}>{cd.title}</Text>
              <Text style={styles.cardSubtitle}>Artist: {cd.artist}</Text>
              <Text style={styles.cardCopies}>Available Copies: {cd.availableCopies}</Text>
            </View>
            <Pressable style={styles.borrowButton} onPress={() => openBorrowModal(cd)}>
              <Text style={styles.buttonText}>Borrow</Text>
            </Pressable>
          </View>
        ))}

        <Text style={styles.sectionTitle}>Borrowed CDs</Text>
        {borrowedWithPenalty.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No borrowed CDs.</Text>
          </View>
        ) : (
          borrowedWithPenalty.map((item) => (
            <View key={item.recordId} style={styles.cardBorrowed}>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSubtitle}>Borrower: {item.borrowerName}</Text>
                <Text style={styles.cardSubtitle}>Borrow Date: {formatDate(item.borrowDate)}</Text>
                <Text style={styles.cardSubtitle}>Due Date: {formatDate(item.dueDate)}</Text>
                <Text style={styles.penaltyText}>Current Penalty: PHP {item.currentPenalty}</Text>
              </View>
              <Pressable style={styles.returnButton} onPress={() => returnCd(item)}>
                <Text style={styles.buttonText}>Return</Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={borrowModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Borrow CD</Text>
            <Text style={styles.modalText}>
              {selectedCd ? `${selectedCd.title} - ${selectedCd.artist}` : ''}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Enter borrower name"
              value={borrowerName}
              onChangeText={setBorrowerName}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelButton} onPress={() => setBorrowModalVisible(false)}>
                <Text style={styles.buttonText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.confirmButton} onPress={borrowCd}>
                <Text style={styles.buttonText}>Confirm</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#eef3f8',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#eef3f8',
  },
  loadingText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1e293b',
  },
  header: {
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 18,
    textAlign: 'center',
    color: '#ffffff',
    backgroundColor: '#1e3a5f',
    paddingVertical: 16,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 22,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#dbe4ee',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  summaryLabel: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0f172a',
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 12,
    marginTop: 8,
    color: '#0f172a',
  },
  cardAvailable: {
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  cardBorrowed: {
    backgroundColor: '#fff7ed',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fed7aa',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  cardInfo: {
    flex: 1,
    paddingRight: 12,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  cardSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 3,
  },
  cardCopies: {
    fontSize: 14,
    fontWeight: '700',
    color: '#15803d',
    marginTop: 6,
  },
  penaltyText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#c2410c',
    marginTop: 6,
  },
  borrowButton: {
    backgroundColor: '#16a34a',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 12,
    minWidth: 90,
    alignItems: 'center',
  },
  returnButton: {
    backgroundColor: '#ea580c',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 12,
    minWidth: 90,
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dbe4ee',
  },
  emptyText: {
    fontSize: 15,
    color: '#64748b',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#dbe4ee',
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 8,
    color: '#0f172a',
  },
  modalText: {
    fontSize: 15,
    color: '#475569',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 14,
    backgroundColor: '#f8fafc',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelButton: {
    backgroundColor: '#64748b',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  confirmButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
});