import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useDb as useSQLiteContext } from '@/db/provider';
import { goBack } from '@/lib/nav';
import { confirmAction, notify } from '@/lib/dialog';
import { useEffect, useState } from 'react';
import {} from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { DateField } from '@/components/date-field';
import { Button, Field, Screen, T } from '@/components/ui';
import { archiveInstallment, Category, getInstallment, listCategories, saveInstallment } from '@/db/queries';
import { formatCLP, parseCLP, toISODate } from '@/lib/format';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { cancelDueReminder, scheduleDueReminder } from '@/lib/reminders';

export default function InstallmentScreen() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = id ? Number(id) : undefined;

  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState<number>();
  const [count, setCount] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [firstDate, setFirstDate] = useState(toISODate(new Date()));

  useEffect(() => {
    (async () => {
      // Solo categorías con vencimiento (no combustible, súper, café, etc.).
      const cats = (await listCategories(db)).filter((c) => c.has_due);
      const first = ['Cuotas en tiendas', 'Cuota vehículo'];
      setCategories([...cats.filter((c) => first.includes(c.name)), ...cats.filter((c) => !first.includes(c.name))]);
      if (editingId) {
        const i = await getInstallment(db, editingId);
        if (i) {
          setName(i.name);
          setMerchant(i.merchant ?? '');
          setCategoryId(i.category_id);
          setCount(String(i.total_count));
          setAmount(String(i.amount));
          setDueDay(String(i.due_day));
          setFirstDate(i.first_date);
        }
      } else {
        const def = cats.find((c) => c.name === 'Cuotas en tiendas');
        if (def) setCategoryId(def.id);
      }
    })();
  }, [db, editingId]);

  const n = parseInt(count, 10);
  const value = parseCLP(amount);

  const save = async () => {
    const day = parseInt(dueDay, 10);
    if (!name.trim() || !categoryId) {
      notify('Faltan datos', 'Escribe qué compraste y elige la categoría.');
      return;
    }
    if (!(n > 0) || !(value > 0)) {
      notify('Faltan datos', 'Ingresa el número de cuotas y el valor de cada cuota.');
      return;
    }
    if (!(day >= 1 && day <= 31)) {
      notify('Día de pago', 'Ingresa un día entre 1 y 31.');
      return;
    }
    const savedId = await saveInstallment(
      db,
      {
        name: name.trim(),
        merchant: merchant.trim() || null,
        category_id: categoryId,
        total_count: n,
        amount: value,
        due_day: day,
        first_date: firstDate,
      },
      editingId,
    );
    await scheduleDueReminder('installment', savedId, name.trim(), day);
    goBack();
  };

  const reminder = async () => {
    const day = parseInt(dueDay, 10);
    if (!name.trim() || !(day >= 1 && day <= 31) || !(n > 0)) {
      notify('Faltan datos', 'Escribe qué compraste, el número de cuotas y el día de pago para crear el recordatorio.');
      return;
    }
    const paid = editingId
      ? ((await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM expenses WHERE installment_id = ?', editingId))?.c ?? 0)
      : 0;
    const remaining = Math.max(n - paid, 1);
    openCalendarReminder({ name: name.trim(), dueDay: day, amount: value > 0 ? value : null, remaining });
  };

  const remove = () => {
    if (!editingId) return;
    confirmAction('Quitar compra en cuotas', 'Los pagos ya registrados se mantienen.', 'Quitar', async () => {
          await archiveInstallment(db, editingId);
          await cancelDueReminder('installment', editingId);
          goBack();
        });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editingId ? 'Editar cuotas' : 'Nueva compra en cuotas' }} />
      <Field label="¿Qué compraste?" value={name} onChangeText={setName} placeholder="Ej. Refrigerador, Auto" />
      <Field label="Tienda o financiera" value={merchant} onChangeText={setMerchant} placeholder="Ej. Falabella, Banco" />
      <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />
      <Field label="Número de cuotas" value={count} onChangeText={setCount} keyboardType="number-pad" placeholder="Ej. 12" />
      <Field label="Valor de cada cuota ($)" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="Ej. 45990" />
      {n > 0 && value > 0 && <T variant="caption">Total: {formatCLP(n * value)}</T>}
      <Field label="Día de pago cada mes" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej. 5" />
      <DateField label="Fecha de la primera cuota" value={firstDate} onChange={setFirstDate} />
      <Button title="Guardar" icon="checkmark" onPress={save} />
      <Button title="Recordatorio por correo" kind="secondary" icon="mail-outline" onPress={reminder} />
      <T variant="caption">
        Abre Google Calendar con un aviso mensual por las cuotas que faltan. Para recibirlo por correo, elige la notificación "Correo, 1 día antes".
      </T>
      {editingId ? <Button title="Quitar" kind="danger" icon="trash" onPress={remove} /> : null}
    </Screen>
  );
}
