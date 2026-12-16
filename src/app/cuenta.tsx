import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useDb as useSQLiteContext } from '@/db/provider';
import { goBack } from '@/lib/nav';
import { confirmAction, notify } from '@/lib/dialog';
import { useEffect, useState } from 'react';
import {} from 'react-native';

import { CategoryPicker } from '@/components/category-picker';
import { Button, Field, Screen, T } from '@/components/ui';
import { archiveBill, Category, getBill, listCategories, saveBill } from '@/db/queries';
import { parseCLP } from '@/lib/format';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { cancelDueReminder, scheduleDueReminder } from '@/lib/reminders';

const BILL_GROUP = 'Cuentas del hogar';

export default function BillScreen() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = id ? Number(id) : undefined;

  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>();
  const [dueDay, setDueDay] = useState('');
  const [estimate, setEstimate] = useState('');

  useEffect(() => {
    (async () => {
      // Solo categorías con vencimiento (no combustible, súper, café, etc.).
      const cats = (await listCategories(db)).filter((c) => c.has_due);
      // Las categorías de cuentas del hogar van primero.
      setCategories([...cats.filter((c) => c.grp === BILL_GROUP), ...cats.filter((c) => c.grp !== BILL_GROUP)]);
      if (editingId) {
        const b = await getBill(db, editingId);
        if (b) {
          setName(b.name);
          setCategoryId(b.category_id);
          setDueDay(String(b.due_day));
          setEstimate(b.amount_estimate ? String(b.amount_estimate) : '');
        }
      }
    })();
  }, [db, editingId]);

  const pickCategory = (cid: number) => {
    setCategoryId(cid);
    const c = categories.find((x) => x.id === cid);
    if (c && !name.trim()) setName(c.name);
  };

  const save = async () => {
    const day = parseInt(dueDay, 10);
    if (!name.trim() || !categoryId) {
      notify('Faltan datos', 'Escribe un nombre y elige la categoría.');
      return;
    }
    if (!(day >= 1 && day <= 31)) {
      notify('Día de vencimiento', 'Ingresa un día entre 1 y 31.');
      return;
    }
    const est = parseCLP(estimate);
    const savedId = await saveBill(
      db,
      { name: name.trim(), category_id: categoryId, due_day: day, amount_estimate: est > 0 ? est : null },
      editingId,
    );
    await scheduleDueReminder('bill', savedId, name.trim(), day);
    goBack();
  };

  const reminder = () => {
    const day = parseInt(dueDay, 10);
    if (!name.trim() || !(day >= 1 && day <= 31)) {
      notify('Faltan datos', 'Escribe el nombre y el día de vencimiento para crear el recordatorio.');
      return;
    }
    const est = parseCLP(estimate);
    openCalendarReminder({ name: name.trim(), dueDay: day, amount: est > 0 ? est : null });
  };

  const remove = () => {
    if (!editingId) return;
    confirmAction('Quitar cuenta', 'Los pagos ya registrados se mantienen.', 'Quitar', async () => {
          await archiveBill(db, editingId);
          await cancelDueReminder('bill', editingId);
          goBack();
        });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editingId ? 'Editar cuenta fija' : 'Nueva cuenta fija' }} />
      <CategoryPicker categories={categories} value={categoryId} onChange={pickCategory} />
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej. Luz (Enel)" />
      <Field label="Día de vencimiento" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="Ej. 15" />
      <Field label="Monto aproximado ($)" value={estimate} onChangeText={setEstimate} keyboardType="number-pad" placeholder="Opcional" />
      <T variant="caption">Te avisaremos el día anterior al vencimiento.</T>
      <Button title="Guardar" icon="checkmark" onPress={save} />
      <Button title="Recordatorio por correo" kind="secondary" icon="mail-outline" onPress={reminder} />
      <T variant="caption">
        Abre Google Calendar con un aviso mensual listo. Para recibirlo por correo, elige la notificación "Correo, 1 día antes".
      </T>
      {editingId ? <Button title="Quitar cuenta" kind="danger" icon="trash" onPress={remove} /> : null}
    </Screen>
  );
}
