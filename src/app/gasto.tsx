import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useDb as useSQLiteContext } from '@/db/provider';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { DateField } from '@/components/date-field';
import { Button, Card, Chip, Field, Row, Screen, T } from '@/components/ui';
import {
  Category,
  deleteExpense,
  ExpenseItem,
  findDuplicateReceipt,
  getMerchant,
  lastCategoryForMerchant,
  lastExpenseFor,
  getBillNotice,
  getBill,
  getExpense,
  getExpenseItems,
  getInstallment,
  listCategories,
  PAYMENT_METHODS,
  saveExpense,
} from '@/db/queries';
import { goBack } from '@/lib/nav';
import { confirmAction, notify } from '@/lib/dialog';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, formatDate, parseCLP, toISODate } from '@/lib/format';
import { categoryNameFromKeywords, docTypeName, formatRut } from '@/lib/receipt';
import { deleteReceiptImage, isPdf, openReceipt, storeReceiptImage } from '@/lib/receipt-storage';
import { takeScanResult } from '@/lib/scan-store';

type Params = { id?: string; billId?: string; installmentId?: string; categoryId?: string };

export default function ExpenseScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const { id, billId, installmentId, categoryId: presetCategory } = useLocalSearchParams<Params>();
  const editingId = id ? Number(id) : undefined;

  const [categories, setCategories] = useState<Category[]>([]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [categoryId, setCategoryId] = useState<number | undefined>(presetCategory ? Number(presetCategory) : undefined);
  const [merchant, setMerchant] = useState('');
  const [payment, setPayment] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<ExpenseItem[]>([]);
  const [prefill, setPrefill] = useState<string | null>(null);
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [rut, setRut] = useState<string | null>(null);
  const [folio, setFolio] = useState<string | null>(null);
  const [docType, setDocType] = useState<string | null>(null);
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
        setRut(e.merchant_rut);
        setFolio(e.doc_folio);
        setLinkBill(e.bill_id);
        setLinkInstallment(e.installment_id);
        setItems(await getExpenseItems(db, editingId));
      } else if (billId) {
        const b = await getBill(db, Number(billId));
        if (b) {
          // Se completa con lo que se sabe: el aviso que llegó por correo, el último pago o el monto aproximado.
          const last = await lastExpenseFor(db, { billId: b.id, categoryId: b.category_id });
          const notice = await getBillNotice(db, b.id);
          setCategoryId(b.category_id);
          setMerchant(last?.merchant || b.name);
          if (last?.payment_method) setPayment(last.payment_method);
          const value = notice?.amount ?? last?.amount ?? b.amount_estimate;
          if (value) setAmount(String(value));
          setPrefill(
            notice
              ? `Monto de la cuenta que llegó por correo${notice.due_date ? `, vence el ${formatDate(notice.due_date)}` : ''}.`
              : last
                ? `Datos de tu último pago (${formatDate(last.date)}). Cambia lo que sea distinto.`
                : b.amount_estimate
                  ? 'Monto aproximado de la cuenta. Cámbialo por el de la boleta.'
                  : null,
          );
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
      } else if (presetCategory) {
        const last = await lastExpenseFor(db, { categoryId: Number(presetCategory) });
        if (last) {
          setAmount(String(last.amount));
          setMerchant(last.merchant ?? '');
          if (last.payment_method) setPayment(last.payment_method);
          setPrefill(`Datos de tu último gasto en esta categoría (${formatDate(last.date)}). Cambia lo que sea distinto.`);
        }
      }
    })();
  }, [db, editingId, billId, installmentId, presetCategory]);

  /** Sugiere categoría: primero por RUT, luego por gastos anteriores, luego por palabras clave. */
  const suggestCategory = useCallback(
    async (name: string, rutValue: string | null) => {
      if (rutValue) {
        const m = await getMerchant(db, rutValue);
        if (m?.category_id) return m.category_id;
      }
      if (name.trim()) {
        const last = await lastCategoryForMerchant(db, name);
        if (last) return last;
        const kw = categoryNameFromKeywords(name);
        if (kw) return categories.find((c) => c.name === kw)?.id ?? null;
      }
      return null;
    },
    [db, categories],
  );

  // Al volver del escáner, completar el formulario con lo leído.
  useFocusEffect(
    useCallback(() => {
      const r = takeScanResult();
      if (!r) return;
      if (r.imageUri) setReceiptUri(r.imageUri);
      const tb = r.timbre;
      if (!tb) return;
      setAmount(String(tb.amount));
      setDate(tb.date);
      setRut(tb.rut);
      setFolio(tb.folio);
      setDocType(tb.docType);
      if (tb.firstItem) {
        setItems((prev) => (prev.length ? prev : [{ description: tb.firstItem ?? '', quantity: 1, total: 0 }]));
      }
      (async () => {
        const m = await getMerchant(db, tb.rut);
        const name = m?.name ?? '';
        if (name) setMerchant((cur) => cur || name);
        const cat = await suggestCategory(name, tb.rut);
        if (cat) setCategoryId((cur) => cur ?? cat);
        const dup = await findDuplicateReceipt(db, tb.rut, tb.folio, editingId);
        if (dup) {
          notify(
            'Boleta ya registrada',
            `Esta boleta (folio ${tb.folio}) ya está guardada el ${formatDate(dup.date)} por ${formatCLP(dup.amount)}.`,
          );
        }
      })();
    }, [db, editingId, suggestCategory]),
  );

  const onMerchantDone = async () => {
    if (categoryId || !merchant.trim()) return;
    const cat = await suggestCategory(merchant, rut);
    if (cat) setCategoryId(cat);
  };

  const removeReceipt = () => {
    setReceiptUri(null);
    setRut(null);
    setFolio(null);
    setDocType(null);
  };

  const visibleCategories = categories.filter((c) => !c.hidden || c.id === categoryId);
  const itemsTotal = items.reduce((s, i) => s + (i.total || 0), 0);

  const save = async () => {
    // Si no escribió el monto pero sí los precios de los productos, usar la suma.
    const value = amount.trim() === '' && itemsTotal > 0 ? itemsTotal : parseCLP(amount);
    if (!value || value <= 0) {
      notify('Falta el monto', 'Ingresa cuánto pagaste.');
      return;
    }
    if (!categoryId) {
      notify('Falta la categoría', 'Elige en qué categoría va este gasto.');
      return;
    }
    let storedUri = receiptUri;
    if (receiptUri && !receiptUri.includes('/boletas/') && !receiptUri.startsWith('data:image/jpeg')) {
      try {
        storedUri = await storeReceiptImage(receiptUri);
      } catch (e) {
        notify('No se pudo guardar el comprobante', `${e instanceof Error ? e.message : e} Quítalo o prueba con otra foto.`);
        return;
      }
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
        receipt_uri: storedUri,
        merchant_rut: rut,
        doc_folio: folio,
        bill_id: linkBill,
        installment_id: linkInstallment,
        items: items.filter((i) => i.description.trim()),
      },
      editingId,
    );
    goBack();
  };

  const remove = () => {
    if (!editingId) return;
    confirmAction('Eliminar gasto', '¿Seguro? Esta acción no se puede deshacer.', 'Eliminar', async () => {
          await deleteExpense(db, editingId);
          deleteReceiptImage(receiptUri);
          goBack();
        });
  };

  const updateItem = (index: number, patch: Partial<ExpenseItem>) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  return (
    <Screen>
      <Stack.Screen options={{ title: editingId ? 'Editar gasto' : 'Nuevo gasto' }} />

      {receiptUri ? (
        <Card>
          <Row style={{ alignItems: 'flex-start' }}>
            <Pressable onPress={() => openReceipt(receiptUri)} accessibilityLabel="Ver comprobante">
              {isPdf(receiptUri) ? (
                <View style={{ width: 72, height: 96, borderRadius: 8, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="document-text" size={32} color={t.danger} />
                  <T variant="caption">PDF</T>
                </View>
              ) : (
                <Image source={{ uri: receiptUri }} style={{ width: 72, height: 96, borderRadius: 8 }} contentFit="cover" />
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontWeight: '600' }}>{docType ? docTypeName(docType) : isPdf(receiptUri) ? 'Comprobante PDF' : 'Foto del comprobante'}</T>
              {rut ? <T variant="caption">RUT {formatRut(rut)}</T> : null}
              {folio ? <T variant="caption">Folio {folio}</T> : null}
              {!rut ? <T variant="caption">Completa los datos a mano.</T> : null}
            </View>
            <Pressable onPress={removeReceipt} hitSlop={8} accessibilityLabel="Quitar comprobante">
              <Ionicons name="close-circle" size={22} color={t.textSecondary} />
            </Pressable>
          </Row>
        </Card>
      ) : (
        <Button title="Escanear boleta" icon="scan" kind="secondary" onPress={() => router.push('/escanear')} />
      )}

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
      {prefill && (
        <Row style={{ backgroundColor: t.primary + '14', borderRadius: 10, padding: 10 }}>
          <Ionicons name="sparkles-outline" size={18} color={t.primary} />
          <T variant="caption" style={{ flex: 1, color: t.text }}>{prefill}</T>
        </Row>
      )}

      <CategoryPicker categories={visibleCategories} value={categoryId} onChange={setCategoryId} />

      <DateField label="Fecha" value={date} onChange={setDate} />

      <Field
        label="Comercio"
        value={merchant}
        onChangeText={setMerchant}
        onEndEditing={onMerchantDone}
        placeholder="Ej. Líder, Copec, Enel"
      />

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
        {itemsTotal > 0 && parseCLP(amount) !== itemsTotal && (
          <Pressable onPress={() => setAmount(String(itemsTotal))}>
            <T style={{ color: t.primary }}>Usar la suma como monto ({formatCLP(itemsTotal)})</T>
          </Pressable>
        )}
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
