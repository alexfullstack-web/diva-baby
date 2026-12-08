import { query } from '../db/client.js';

/** Registra uma operação administrativa importante (quem, o quê, quando, de onde). */
export async function audit(req, action, entity, entityId, details) {
  try {
    await query(
      `INSERT INTO audit_logs (user_id, user_name, action, entity, entity_id, details, ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [req.user?.id ?? null, req.user?.name ?? null, action, entity, entityId == null ? null : String(entityId),
        details ? JSON.stringify(details) : null, req.ip || null]
    );
  } catch (e) {
    console.error('Falha ao gravar auditoria', e.message); // nunca derruba a operação principal
  }
}
