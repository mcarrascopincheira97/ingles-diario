// Selector para restaurar un respaldo. Lo usan Ajustes y la bienvenida.
import { h, formatDate } from './dom.js';
import { parseBackup } from '../core/backup.js';

export function restorePicker(ctx, onError) {
  const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  picker.addEventListener('change', async () => {
    const [file] = picker.files;
    if (!file) return;
    try {
      const { stores, summary } = parseBackup(await file.text());
      const detail = [
        Number.isFinite(summary.createdAt) ? `Respaldo del ${formatDate(summary.createdAt)}` : 'Respaldo sin fecha',
        summary.level ? `nivel ${summary.level}` : 'sin test de nivel',
        `${summary.sessions} ${summary.sessions === 1 ? 'sesión' : 'sesiones'}`,
      ].join(', ');
      if (!confirm(`${detail}.\n\nReemplazará todo tu progreso actual. ¿Restaurarlo?`)) return;
      await ctx.db.restoreAll(stores);
      location.reload();
    } catch (e) {
      onError(e.message || 'No se pudo leer el archivo.', false);
    } finally {
      picker.value = '';
    }
  });
  return picker;
}
