import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { DateField } from '@/components/date-field';
import { Button, Card, Chip, Field, Row, Screen, T } from '@/components/ui';
import {
  Category,
  deleteExpense,
  ExpenseItem,
  getBill,
  getExpense,
  getExpenseItems,
  getInstallment,
  listCategories,
  PAYMENT_METHODS,
  saveExpense,
} from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, parseCLP, toISODate } from '@/lib/format';

type Params = { id?: string; billId?: string; installmentId?: string };

export default function ExpenseScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const { id, billId, installmentId } = useLocalSearchParams<Params>();
  const editingId = id ? Number(id) : undefined;

  const [categories, setCategories] = useState<Category[]>([]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [categoryId, setCategoryId] = useState<number>();
  const [merchant, setMerchant] = useState('');
  const [payment, setPayment] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<ExpenseItem[]>([]);
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [linkBill, setLinkBill] = useState<number | null>(billId ? Number(billId) : null);
  const [linkInstallment, setLinkInstallment] = useState<number | null>(
    installmentId ? Number(installmentId) : null,
  );

  useEffect(() => {
    (async () => {
      setCategories(await listCategories(db, true));
      if (editingId) {
        const e = await getExpense(db, editingId);
        if (!e) return;
        setAmount(String(e.amount));
        setDate(e.date);
        setCategoryId(e.category_id);
        setMerchant(e.merchant ?? '');
        setPayment(e.payment_method);
        setNote(e.note ?? '');
        setReceiptUri(e.receipt_uri);
        setLinkBill(e.bill_id);
        setLinkInstallment(e.installment_id);
        setItems(await getExpenseItems(db, editingId));
      } else if (billId) {
        const b = await getBill(db, Number(billId));
        if (b) {
          setCategoryId(b.category_id);
          setMerchant(b.name);
          if (b.amount_estimate) setAmount(String(b.amount_estimate));
        }
      } else if (installmentId) {
        const i = await getInstallment(db, Number(installmentId));
        if (i) {
          const paid = await db.getFirstAsync<{ n: number }>(
            'SELECT COUNT(*) AS n FROM expenses WHERE installment_id = ?',
            i.id,
          );
          setCategoryId(i.category_id);
          setMerchant(i.merchant || i.name);
          setAmount(String(i.amount));
          setPayment('Crédito');
          setNote(`${i.name}: cuota ${(paid?.n ?? 0) + 1} de ${i.total_count}`);
        }
      }
    })();
  }, [db, editingId, billId, installmentId]);

  const visibleCategories = categories.filter((c) => !c.hidden || c.id === categoryId);
  const itemsTotal = items.reduce((s, i) => s + (i.total || 0), 0);

  const save = async () => {
    const value = parseCLP(amount);
    if (!value || value <= 0) {
      Alert.alert('Falta el monto', 'Ingresa cuánto pagaste.');
      return;
    }
    if (!categoryId) {
      Alert.alert('Falta la categoría', 'Elige en qué categoría va este gasto.');
      return;
    }
    await saveExpense(
      db,
      {
        amount: value,
        date,
        category_id: categoryId,
        merchant: merchant.trim() || null,
        payment_method: payment,
        note: note.trim() || null,
        receipt_uri: receiptUri,
        bill_id: linkBill,
        installment_id: linkInstallment,
        items: items.filter((i) => i.description.trim()),
      },
      editingId,
    );
    router.back();
  };

  const remove = () => {
    if (!editingId) return;
    Alert.alert('Eliminar gasto', '¿Seguro? Esta acción no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await deleteExpense(db, editingId);
          router.back();
        },
      },
    ]);
  };

  const updateItem = (index: number, patch: Partial<ExpenseItem>) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  return (
    <Screen>
      <Stack.Screen options={{ title: editingId ? 'Editar gasto' : 'Nuevo gasto' }} />

      <Field
        label="Monto ($)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="number-pad"
        placeholder="0"
        autoFocus={!editingId && !billId && !installmentId}
        style={{ fontSize: 28, fontWeight: '700', borderWidth: 1, borderColor: t.border, borderRadius: 10, padding: 12, color: t.text, backgroundColor: t.card }}
      />
      {amount !== '' && !isNaN(parseCLP(amount)) && <T variant="caption">{formatCLP(parseCLP(amount))}</T>}

      <CategoryPicker categories={visibleCategories} value={categoryId} onChange={setCategoryId} />

      <DateField label="Fecha" value={date} onChange={setDate} />

      <Field label="Comercio" value={merchant} onChangeText={setMerchant} placeholder="Ej. Líder, Copec, Enel" />

      <View style={{ gap: 4 }}>
        <T variant="caption">Medio de pago</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {PAYMENT_METHODS.map((p) => (
            <Chip key={p} label={p} selected={payment === p} onPress={() => setPayment(payment === p ? null : p)} />
          ))}
        </Row>
      </View>

      <Field label="Nota" value={note} onChangeText={setNote} placeholder="Opcional" multiline />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="subtitle">Detalle de la compra</T>
          {items.length > 0 && <T variant="caption">Suma {formatCLP(itemsTotal)}</T>}
        </Row>
        <T variant="caption">Opcional. Sirve para buscar después qué compraste.</T>
        {items.map((it, i) => (
          <Row key={i}>
            <TextInput
              value={it.description}
              onChangeText={(v) => updateItem(i, { description: v })}
              placeholder="Producto"
              placeholderTextColor={t.textSecondary}
              style={{ flex: 1, color: t.text, borderBottomWidth: 1, borderColor: t.border, paddingVertical: 6 }}
            />
            <TextInput
              value={it.total ? String(it.total) : ''}
              onChangeText={(v) => updateItem(i, { total: parseCLP(v) || 0 })}
              placeholder="$"
              keyboardType="number-pad"
              placeholderTextColor={t.textSecondary}
              style={{ width: 90, color: t.text, borderBottomWidth: 1, borderColor: t.border, paddingVertical: 6, textAlign: 'right' }}
            />
            <Pressable onPress={() => setItems((p) => p.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Quitar producto">
              <Ionicons name="close-circle" size={22} color={t.textSecondary} />
            </Pressable>
          </Row>
        ))}
        <Pressable onPress={() => setItems((p) => [...p, { description: '', quantity: 1, total: 0 }])}>
          <Row>
            <Ionicons name="add-circle-outline" size={20} color={t.primary} />
            <T style={{ color: t.primary }}>Agregar producto</T>
          </Row>
        </Pressable>
      </Card>

      <Button title="Guardar" icon="checkmark" onPress={save} />
      {editingId ? <Button title="Eliminar" kind="danger" icon="trash" onPress={remove} /> : null}
    </Screen>
  );
}
