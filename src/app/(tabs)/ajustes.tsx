import { useFocusEffect } from 'expo-router';
import { useDb as useSQLiteContext, useDbRevision } from '@/db/provider';
import { useCallback, useState } from 'react';
import { Switch } from 'react-native';

import { Button, Card, CategoryIcon, Field, Row, Screen, T } from '@/components/ui';
import { addCategory, Category, exportCSV, listCategories, updateCategory } from '@/db/queries';
import { notify, promptText } from '@/lib/dialog';
import { shareTextFile } from '@/lib/share-file';
import { useTheme } from '@/hooks/use-theme';
import { toISODate } from '@/lib/format';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const revision = useDbRevision();
  const t = useTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => {
    if (revision < 0) return; // se vuelve a cargar cuando llegan datos de otro navegador
    setCategories(await listCategories(db, true));
  }, [db, revision]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    await addCategory(db, name, 'Otros');
    setNewName('');
    load();
  };

  const toggle = async (c: Category) => {
    await updateCategory(db, c.id, { hidden: c.hidden ? 0 : 1 });
    load();
  };

  const rename = (c: Category) => {
    promptText('Renombrar categoría', c.name, async (v) => {
      if (v.trim()) {
        await updateCategory(db, c.id, { name: v.trim() });
        load();
      }
    });
  };

  const exportData = async () => {
    try {
      const csv = await exportCSV(db);
      await shareTextFile(`gastos-${toISODate(new Date())}.csv`, csv, 'text/csv');
    } catch (e) {
      notify('No se pudo exportar', String(e));
    }
  };

  return (
    <Screen>
      <Card>
        <T variant="subtitle">Exportar</T>
        <T variant="caption">Descarga todos tus gastos en un archivo que abre Excel o Google Sheets.</T>
        <Button title="Exportar a Excel (CSV)" icon="download" kind="secondary" onPress={exportData} />
      </Card>

      <Card>
        <T variant="subtitle">Categorías</T>
        <T variant="caption">Apaga las que no uses para que no aparezcan al registrar un gasto.</T>
        {categories.map((c) => (
          <Row key={c.id} style={{ paddingVertical: 4 }}>
            <CategoryIcon icon={c.icon} color={c.color} size={28} />
            <T style={{ flex: 1, opacity: c.hidden ? 0.5 : 1 }} onPress={() => rename(c)}>
              {c.name}
            </T>
            <Switch
              value={!c.hidden}
              onValueChange={() => toggle(c)}
              trackColor={{ true: t.primary, false: t.border }}
            />
          </Row>
        ))}
        <Field label="Nueva categoría" value={newName} onChangeText={setNewName} placeholder="Ej. Mascotas" onSubmitEditing={add} />
        <Button title="Agregar categoría" icon="add" kind="secondary" onPress={add} />
      </Card>

      <T variant="caption" style={{ textAlign: 'center' }}>
        Tus datos se guardan solo en este teléfono.
      </T>
    </Screen>
  );
}
