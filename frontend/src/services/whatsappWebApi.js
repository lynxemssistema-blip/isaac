import { authFetch, BACKEND_URL } from './authFetch';

export async function fetchWhatsWebBootstrapApi() {
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/whatsapp/bootstrap`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao carregar conversas e contatos do WhatsWeb.');
  }
  return data;
}

export async function fetchWhatsWebMessagesApi(jid, limit = 80) {
  const res = await authFetch(
    `${BACKEND_URL}/api/superadmin/whatsapp/chats/${encodeURIComponent(jid)}/messages?limit=${limit}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao carregar histórico de mensagens.');
  }
  return data.messages || [];
}

export async function fetchWhatsWebMediaApi(key) {
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/whatsapp/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao baixar mídia do WhatsApp.');
  }
  return data;
}

export async function updateWhatsWebContactAttendanceApi(jid, payload) {
  const res = await authFetch(
    `${BACKEND_URL}/api/superadmin/whatsapp/contacts/${encodeURIComponent(jid)}/attendance`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao atualizar controle de atendimento.');
  }
  return data;
}

export async function updateWhatsWebContactGroupsApi(jid, groupIds) {
  const res = await authFetch(
    `${BACKEND_URL}/api/superadmin/whatsapp/contacts/${encodeURIComponent(jid)}/groups`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupIds }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao atualizar grupos do contato.');
  }
  return data;
}

export async function sendWhatsWebMessageApi(payload) {
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/whatsapp/messages/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao enviar mensagem pelo WhatsWeb.');
  }
  return data;
}

export async function downloadWhatsWebContactsVcfApi({ onlyLegacy = true } = {}) {
  const qs = onlyLegacy ? '?onlyLegacy=true' : '';
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/whatsapp/contacts/export-vcf${qs}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Falha ao exportar contatos em .VCF.');
  }
  const blob = await res.blob();
  const countHeader = Number(res.headers.get('X-Contacts-Count') || 0);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = onlyLegacy
    ? 'contatos-instancia-anterior-isaac.vcf'
    : 'contatos-plataforma-isaac-completo.vcf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { count: countHeader, filename: a.download };
}
