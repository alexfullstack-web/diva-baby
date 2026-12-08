import { ScrollText } from 'lucide-react';
import { adminApi } from '../../services/api.js';
import { useAdminData, PageHeader } from '../AdminApp.jsx';
import { Skeleton, Alert, EmptyState } from '../../components/ui.jsx';
import { fmtDateTime } from '../../lib/format.js';

const fmtDetails = (d) => (d ? Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' · ') : '');

export default function AuditLog() {
  const { data, error, loading } = useAdminData(() => adminApi.audit(), []);
  return (
    <>
      <PageHeader title="Registro de atividades" subtitle="Operações importantes feitas no painel: quem, o quê e quando" />
      {error && <Alert type="error">{error.message}</Alert>}
      {loading ? <Skeleton className="h-64" /> : !data?.length ? <EmptyState icon={ScrollText} title="Nenhuma atividade ainda" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-petal/60 text-xs uppercase tracking-wide text-muted"><tr>{['Quando', 'Quem', 'Ação', 'Detalhes'].map((h) => <th key={h} className="px-4 py-3 font-extrabold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDateTime(a.created_at)}</td>
                  <td className="px-4 py-2.5">{a.user_name || '—'}</td>
                  <td className="px-4 py-2.5"><b className="capitalize">{a.action}</b> · {a.entity}{a.entity_id ? ` #${a.entity_id}` : ''}</td>
                  <td className="px-4 py-2.5 text-xs text-muted">{fmtDetails(a.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
