import { useFocusEffect } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Switch } from 'react-native';

import { Button, Card, CategoryIcon, Field, Row, Screen, T } from '@/components/ui';
import { addCategory, Category, exportCSV, listCategories, updateCategory } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { toISODate } from '@/lib/format';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => setCategories(await listCategories(db, true)), [db]);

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
    Alert.prompt?.('Renombrar categoría', undefined, async (v) => {
      if (v?.trim()) {
        await updateCategory(db, c.id, { name: v.trim() });
        load();
      }
    }, 'plain-text', c.name);
  };

  const exportData = async () => {
    try {
      const csv = await exportCSV(db);
      const file = new File(Paths.cache, `gastos-${toISODate(new Date())}.csv`);
      file.create({ overwrite: true });
      await file.write(csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Exportar gastos' });
      } else {
        Alert.alert('Exportación lista', file.uri);
      }
    } catch (e) {
      Alert.alert('No se pudo exportar', String(e));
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
