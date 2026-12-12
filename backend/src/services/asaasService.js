import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { invalidateAuthCache } from '../middlewares/authMiddleware.js';
import { sendWhatsAppTextSafe, resolveWhatsAppJid, isEvolutionEnabledInDatabase } from './evolutionService.js';
import { processAsaasEbookWebhook } from './ebookStoreService.js';
import {
  getAsaasConfig,
  sanitizeCpfCnpj,
  sanitizeBrazilMobileForAsaas,
  asaasRequest,
  isCustomerExclusivelyInIsaacGroup,
  ensureIsolatedIsaacCustomer,
  ensureUngroupedIsaacWebhookCustomerGrouped,
} from './asaasGroupClient.js';

export { sanitizeCpfCnpj, sanitizeBrazilMobileForAsaas };

const WHATSAPP_PLAN_ID = 'whatsapp_monthly';
const WHATSAPP_PLAN_PRICE = 14.99;
const SUPERADMIN_EMAIL = (process.env.SUPERADMIN_EMAIL || 'edsonmanoel2012@gmail.com').trim().toLowerCase();

export function isSuperAdminProfile(profile) {
  if (!profile) return false;
  if (profile.role === 'master') return true;
  const email = String(profile.email || '').trim().toLowerCase();
  return email === SUPERADMIN_EMAIL;
}

/**
 * Calcula o vencimento mensal exato (+1 mês de calendário) a partir da data base.
 * Se o assinante renovar antes do vencimento atual, soma +1 mês a partir do vencimento vigente.
 */
export function computeMonthlyExpirationIso(currentExpiresAt = null) {
  const now = new Date();
  let base = now;
  if (currentExpiresAt) {
    const parsed = new Date(currentExpiresAt);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > now.getTime()) {
      base = parsed;
    }
  }
  const next = new Date(base.getTime());
  const targetMonth = next.getUTCMonth() + 1;
  next.setUTCMonth(targetMonth);
  return next.toISOString();
}

function getTodayBrtDateString() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(new Date());
}

/**
 * Cria ou atualiza o cliente no Asaas exclusivamente no Grupo "Isaac" (externalReference "isaac:<userId>"),
 * criando cadastro separado mesmo quando o CPF já está cadastrado em outros grupos (ex: "horeb", "lynxems")
 * para separar 100% os clientes e a receita financeira por grupo no Asaas.
 */
export async function ensureAsaasCustomer({ userId, fullName, email, phone, cpfCnpj }) {
  return ensureIsolatedIsaacCustomer({
    userId,
    fullName,
    email,
    phone,
    cpfCnpj,
    externalReferenceFallback: `isaac:${userId}`,
    updateExistingDetails: true,
  });
}

/**
 * Gera ou reaproveita a assinatura mensal de R$ 14,99 (Plano ISAAC no WhatsApp) no Asaas,
 * retornando o link da fatura (Cartão/PIX/Boleto) + QR Code PIX imediato.
 * O Plano Gratuito permanece 100% livre sem qualquer chamada ao Asaas.
 */
export async function createOrGetWhatsappSubscriptionCheckout({ userId, cpfCnpj, phone }) {
  const { data: profile, error: profErr } = await supabaseAdmin
    .from('izaque_profiles')
    .select('id, full_name, email, role, phone, cpf_cnpj, plan_id, plan_status, plan_expires_at, asaas_customer_id, asaas_subscription_id')
    .eq('id', userId)
    .single();

  if (profErr || !profile) {
    throw new Error('Perfil do usuário não encontrado.');
  }

  // SuperAdmin (edsonmanoel2012@gmail.com / role master) já possui Plano Completo vitalício sem necessidade de assinar
  if (isSuperAdminProfile(profile)) {
    const cleanOptionalPhone = String(phone || profile.phone || '').trim();
    await supabaseAdmin
      .from('izaque_profiles')
      .update({
        ...(cleanOptionalPhone ? { phone: cleanOptionalPhone } : {}),
        plan_id: WHATSAPP_PLAN_ID,
        plan_status: 'active',
        plan_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    invalidateAuthCache();

    return {
      success: true,
      alreadyActive: true,
      isSuperAdmin: true,
      billingCycle: 'lifetime',
      planId: WHATSAPP_PLAN_ID,
      price: 0,
      expiresAt: null,
    };
  }

  const finalPhone = String(phone || profile.phone || '').trim();
  if (finalPhone.replace(/\D/g, '').length < 10) {
    throw new Error('Informe seu número de WhatsApp com DDD para vincular a conversa com o ISAAC.');
  }

  const finalCpf = sanitizeCpfCnpj(cpfCnpj || profile.cpf_cnpj);
  if (finalCpf.length !== 11 && finalCpf.length !== 14) {
    throw new Error('Informe um CPF ou CNPJ válido para gerar a cobrança no Asaas.');
  }

  await supabaseAdmin
    .from('izaque_profiles')
    .update({
      phone: finalPhone,
      cpf_cnpj: finalCpf,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  const customerId = await ensureAsaasCustomer({
    userId,
    fullName: profile.full_name,
    email: profile.email,
    phone: finalPhone,
    cpfCnpj: finalCpf,
  });

  const externalReference = `isaac:${userId}`;

  // Carrega o plano pago oficial associado ao Asaas em public.izaque_plans
  const { data: planRow } = await supabaseAdmin
    .from('izaque_plans')
    .select('id, name, price, asaas_payment_link_id, asaas_payment_link_url')
    .eq('id', WHATSAPP_PLAN_ID)
    .maybeSingle();

  const planPrice = Number(planRow?.price) > 0 ? Number(planRow.price) : WHATSAPP_PLAN_PRICE;
  const planName = planRow?.name || 'ISAAC no WhatsApp (Texto e Áudio)';

  let subscriptionId = profile.asaas_subscription_id || null;
  let activeSub = null;

  if (subscriptionId) {
    try {
      const existingSub = await asaasRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
      const subExtRef = String(existingSub?.externalReference || '').trim().toLowerCase();
      const belongsToIsaac = !subExtRef || subExtRef.startsWith('isaac:');
      if (existingSub && existingSub.status === 'ACTIVE' && !existingSub.deleted && belongsToIsaac) {
        activeSub = existingSub;
      }
    } catch {
      subscriptionId = null;
    }
  }

  if (!activeSub) {
    activeSub = await asaasRequest('/subscriptions', {
      method: 'POST',
      body: {
        customer: customerId,
        billingType: 'UNDEFINED',
        value: planPrice,
        nextDueDate: getTodayBrtDateString(),
        cycle: 'MONTHLY',
        description: `[ISAAC] ${planName} — Assinatura com Vencimento Mensal`,
        externalReference,
      },
    });
    subscriptionId = activeSub.id;
  }

  const paymentsList = await asaasRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}/payments?limit=5`);
  const payments = Array.isArray(paymentsList?.data) ? paymentsList.data : [];
  const pendingOrLatestPayment =
    payments.find((p) => p.status === 'PENDING' || p.status === 'OVERDUE') || payments[0] || null;

  let pixQrCodeBase64 = null;
  let pixCopyPaste = null;

  if (pendingOrLatestPayment?.id) {
    try {
      const pixData = await asaasRequest(`/payments/${encodeURIComponent(pendingOrLatestPayment.id)}/pixQrCode`);
      pixQrCodeBase64 = pixData?.encodedImage || null;
      pixCopyPaste = pixData?.payload || null;
    } catch (pixErr) {
      console.warn('⚠️ [Asaas] Aviso ao obter QR Code PIX da cobrança:', pixErr.message);
    }
  }

  const isAlreadyPaid =
    pendingOrLatestPayment?.status === 'RECEIVED' || pendingOrLatestPayment?.status === 'CONFIRMED';

  const profileUpdates = {
    asaas_customer_id: customerId,
    asaas_subscription_id: subscriptionId,
    updated_at: new Date().toISOString(),
  };

  if (isAlreadyPaid) {
    profileUpdates.plan_id = WHATSAPP_PLAN_ID;
    profileUpdates.plan_status = 'active';
    profileUpdates.plan_activated_at = new Date().toISOString();
    profileUpdates.plan_expires_at = computeMonthlyExpirationIso(profile.plan_expires_at);
  }

  await supabaseAdmin.from('izaque_profiles').update(profileUpdates).eq('id', userId);
  if (isAlreadyPaid) invalidateAuthCache();

  if (pendingOrLatestPayment?.id) {
    const { data: existingLocalOrder } = await supabaseAdmin
      .from('izaque_subscriptions')
      .select('id')
      .eq('asaas_payment_id', pendingOrLatestPayment.id)
      .maybeSingle();

    const orderPayload = {
      user_id: userId,
      user_email: (profile.email || '').toLowerCase(),
      user_name: profile.full_name || 'Membro ISAAC',
      plan_id: WHATSAPP_PLAN_ID,
      amount: planPrice,
      status: isAlreadyPaid ? 'active' : 'pending',
      asaas_customer_id: customerId,
      asaas_subscription_id: subscriptionId,
      asaas_payment_id: pendingOrLatestPayment.id,
      billing_type: pendingOrLatestPayment.billingType || 'UNDEFINED',
      invoice_url: pendingOrLatestPayment.invoiceUrl || planRow?.asaas_payment_link_url || null,
      pix_qr_code_base64: pixQrCodeBase64,
      pix_copy_paste: pixCopyPaste,
      external_reference: externalReference,
      notes: `Assinatura Mensal Asaas — Grupo Isaac (R$ ${planPrice.toFixed(2).replace('.', ',')}/mês)`,
    };

    if (existingLocalOrder?.id) {
      await supabaseAdmin.from('izaque_subscriptions').update(orderPayload).eq('id', existingLocalOrder.id);
    } else {
      await supabaseAdmin.from('izaque_subscriptions').insert(orderPayload);
    }
  }

  return {
    success: true,
    alreadyActive: isAlreadyPaid,
    billingCycle: 'monthly',
    planId: WHATSAPP_PLAN_ID,
    planName,
    price: planPrice,
    subscriptionId,
    paymentId: pendingOrLatestPayment?.id || null,
    paymentStatus: pendingOrLatestPayment?.status || 'PENDING',
    nextDueDate: activeSub?.nextDueDate || pendingOrLatestPayment?.dueDate || null,
    expiresAt: profileUpdates.plan_expires_at || profile.plan_expires_at || null,
    invoiceUrl: pendingOrLatestPayment?.invoiceUrl || planRow?.asaas_payment_link_url || null,
    asaasPlanLinkUrl: planRow?.asaas_payment_link_url || null,
    pixQrCodeBase64,
    pixCopyPaste,
  };
}

/**
 * Sincroniza em tempo real o status da assinatura Asaas do usuário logado
 */
export async function syncUserWhatsappPlanStatus(userId) {
  const { data: profile } = await supabaseAdmin
    .from('izaque_profiles')
    .select('id, full_name, email, role, phone, plan_id, plan_status, plan_expires_at, asaas_subscription_id, whatsapp_opt_out, preferences')
    .eq('id', userId)
    .maybeSingle();

  if (!profile) {
    throw new Error('Perfil não encontrado.');
  }

  // SuperAdmin já possui o plano completo liberado sem vencimento e sem necessidade de assinar
  if (isSuperAdminProfile(profile)) {
    return {
      isActive: true,
      isSuperAdmin: true,
      accessSource: 'superadmin',
      billingCycle: 'lifetime',
      planId: WHATSAPP_PLAN_ID,
      planStatus: 'active',
      expiresAt: null,
    };
  }

  const adminOverride = profile.preferences?.whatsapp_admin_override || null;
  if (adminOverride === 'revoked') {
    return {
      isActive: false,
      revokedByAdmin: true,
      accessSource: 'revoked_admin',
      planId: 'free',
      planStatus: 'free',
      expiresAt: null,
    };
  }

  const notExpiredYet =
    !profile.plan_expires_at || new Date(profile.plan_expires_at).getTime() > Date.now();

  if (profile.plan_id === WHATSAPP_PLAN_ID && profile.plan_status === 'active' && notExpiredYet) {
    return {
      isActive: true,
      isManualAdminGrant: adminOverride === 'granted',
      accessSource: adminOverride === 'granted' ? 'manual_admin' : 'asaas',
      billingCycle: profile.plan_expires_at ? 'monthly' : 'lifetime',
      planId: WHATSAPP_PLAN_ID,
      planStatus: 'active',
      expiresAt: profile.plan_expires_at,
    };
  }

  if (profile.asaas_subscription_id) {
    try {
      const paymentsList = await asaasRequest(
        `/subscriptions/${encodeURIComponent(profile.asaas_subscription_id)}/payments?limit=5`
      );
      const payments = (Array.isArray(paymentsList?.data) ? paymentsList.data : []).filter((p) => {
        const pExtRef = String(p?.externalReference || '').trim().toLowerCase();
        return !pExtRef || pExtRef.startsWith('isaac:');
      });
      const paidPayment = payments.find(
        (p) => p.status === 'RECEIVED' || p.status === 'CONFIRMED' || p.status === 'RECEIVED_IN_CASH'
      );

      if (paidPayment) {
        const paymentDateStr = paidPayment.confirmedDate || paidPayment.clientPaymentDate || paidPayment.paymentDate;
        const paidBaseMs = paymentDateStr ? new Date(paymentDateStr).getTime() : Date.now();
        // Verifica se este pagamento ocorreu nos últimos 31 dias (ciclo mensal vigente)
        if (Date.now() - paidBaseMs <= 32 * 24 * 60 * 60 * 1000) {
          const expiresAt = computeMonthlyExpirationIso(profile.plan_expires_at);
          await supabaseAdmin
            .from('izaque_profiles')
            .update({
              plan_id: WHATSAPP_PLAN_ID,
              plan_status: 'active',
              plan_activated_at: new Date().toISOString(),
              plan_expires_at: expiresAt,
              updated_at: new Date().toISOString(),
            })
            .eq('id', userId);

          await supabaseAdmin
            .from('izaque_subscriptions')
            .update({ status: 'active', approved_at: new Date().toISOString() })
            .eq('asaas_payment_id', paidPayment.id);

          invalidateAuthCache();
          return {
            isActive: true,
            billingCycle: 'monthly',
            planId: WHATSAPP_PLAN_ID,
            planStatus: 'active',
            expiresAt,
          };
        }
      }
    } catch (err) {
      console.warn('⚠️ [Asaas Sync] Erro ao consultar pagamentos da assinatura:', err.message);
    }
  }

  return {
    isActive: false,
    planId: profile.plan_id || 'free',
    planStatus: profile.plan_status || 'free',
    expiresAt: profile.plan_expires_at || null,
  };
}

/**
 * Cancela a recorrência mensal no Asaas quando o usuário desejar voltar ao Plano Gratuito
 */
export async function cancelUserWhatsappSubscription(userId) {
  const { data: profile } = await supabaseAdmin
    .from('izaque_profiles')
    .select('id, email, role, asaas_subscription_id')
    .eq('id', userId)
    .maybeSingle();

  if (isSuperAdminProfile(profile)) {
    return { success: true, isSuperAdmin: true, planId: WHATSAPP_PLAN_ID };
  }

  if (profile?.asaas_subscription_id) {
    try {
      await asaasRequest(`/subscriptions/${encodeURIComponent(profile.asaas_subscription_id)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      console.warn('⚠️ [Asaas Cancel] Aviso ao cancelar recorrência no Asaas:', err.message);
    }
  }

  await supabaseAdmin
    .from('izaque_profiles')
    .update({
      plan_id: 'free',
      plan_status: 'free',
      plan_expires_at: null,
      asaas_subscription_id: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  invalidateAuthCache();
  return { success: true, planId: 'free' };
}

/**
 * Processa eventos do Webhook Asaas v3 (/api/webhooks/asaas)
 * Protegido por token 'asaas-access-token' e isolado para eventos do grupo/referência 'isaac:'
 */
export async function processAsaasWebhook(headers = {}, body = {}) {
  const cfg = getAsaasConfig();
  const receivedToken = String(
    headers['asaas-access-token'] || headers['Asaas-Access-Token'] || ''
  ).trim();

  const expectedBuf = Buffer.from(String(cfg.webhookToken || '').trim(), 'utf8');
  const receivedBuf = Buffer.from(receivedToken, 'utf8');
  const isTokenValid =
    expectedBuf.length > 0 &&
    receivedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(receivedBuf, expectedBuf);

  if (!isTokenValid) {
    const err = new Error(
      expectedBuf.length === 0
        ? 'Token de webhook Asaas não configurado no servidor.'
        : 'Token de webhook Asaas inválido.'
    );
    err.statusCode = 401;
    throw err;
  }

  const event = String(body?.event || '').toUpperCase();
  const payment = body?.payment || body?.subscription || {};
  const extRef = String(payment?.externalReference || '').trim();

  // Barreira estrita Multi-Empresa: se o evento carregar externalReference de outro produto/empresa (ex: horeb, lynxems, famicash, barbermindset), ignora imediatamente
  if (extRef && !extRef.toLowerCase().startsWith('isaac:')) {
    return {
      ignored: true,
      reason: 'foreign_company_external_reference',
      externalReference: extRef,
      event,
    };
  }

  // Caso seja qualquer cobrança ISAAC (isaac:*) cujo cliente tenha sido criado avulso sem grupo via PaymentLink, garante vínculo ao grupo Isaac
  if (extRef.toLowerCase().startsWith('isaac:') && payment?.customer) {
    await ensureUngroupedIsaacWebhookCustomerGrouped(payment.customer, extRef);
  }

  // Intercepta exclusivamente pagamentos avulsos de eBooks (isaac:ebook:<orderId>)
  if (extRef.startsWith('isaac:ebook:')) {
    return processAsaasEbookWebhook(event, payment);
  }

  const asaasSubId = payment?.subscription || (body?.subscription ? body.subscription.id : null);
  const asaasCustomerId = payment?.customer || null;
  const asaasPaymentId = body?.payment?.id || null;

  const selectCols =
    'id, full_name, email, role, phone, whatsapp_jid, whatsapp_opt_out, plan_id, plan_status, plan_expires_at, preferences';
  let targetProfile = null;

  if (extRef.startsWith('isaac:')) {
    const uid = extRef.slice('isaac:'.length).trim();
    const { data } = await supabaseAdmin
      .from('izaque_profiles')
      .select(selectCols)
      .eq('id', uid)
      .maybeSingle();
    targetProfile = data || null;
  }

  if (!targetProfile && asaasSubId) {
    const { data } = await supabaseAdmin
      .from('izaque_profiles')
      .select(selectCols)
      .eq('asaas_subscription_id', asaasSubId)
      .maybeSingle();
    targetProfile = data || null;
  }

  if (!targetProfile && asaasCustomerId) {
    const { data } = await supabaseAdmin
      .from('izaque_profiles')
      .select(selectCols)
      .eq('asaas_customer_id', asaasCustomerId)
      .maybeSingle();
    if (data) {
      if (cfg.apiKey) {
        const cust = await asaasRequest(`/customers/${encodeURIComponent(asaasCustomerId)}`).catch(() => null);
        if (!cust || !isCustomerExclusivelyInIsaacGroup(cust, cfg.customerGroup)) {
          return {
            ignored: true,
            reason: 'foreign_or_mixed_group_customer',
            asaasCustomerId,
            event,
          };
        }
      }
      targetProfile = data;
    }
  }

  if (!targetProfile) {
    // Evento de outro sistema na mesma conta Asaas -> retorna 200 sem penalizar a fila do Asaas
    return { ignored: true, reason: 'not_isaac_customer', event };
  }

  // SuperAdmin sempre preserva acesso completo sem vencimento
  if (isSuperAdminProfile(targetProfile)) {
    return { ignored: true, reason: 'superadmin_lifetime_plan', userId: targetProfile.id, event };
  }

  const activationEvents = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_DUNNING_RECEIVED'];
  const refundEvents = ['PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED'];
  const overdueOrCancelEvents = ['PAYMENT_OVERDUE', 'SUBSCRIPTION_INACTIVATED', 'SUBSCRIPTION_DELETED'];

  if (activationEvents.includes(event)) {
    // Blindagem Anti-Spoofing de Webhook: confirma diretamente na API oficial do Asaas que o pagamento existe e está pago
    if (cfg.apiKey && asaasPaymentId) {
      const verifiedPayment = await asaasRequest(`/payments/${encodeURIComponent(asaasPaymentId)}`).catch(() => null);
      const realStatus = String(verifiedPayment?.status || '').toUpperCase();
      if (!['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'DUNNING_RECEIVED'].includes(realStatus)) {
        const err = new Error('Pagamento não confirmado na consulta direta à API oficial do Asaas.');
        err.statusCode = 401;
        throw err;
      }
    } else if (!cfg.webhookToken) {
      const err = new Error('Webhook Asaas rejeitado: informe pagamento válido para verificação na API.');
      err.statusCode = 401;
      throw err;
    }

    const wasAlreadyActive =
      targetProfile.plan_id === WHATSAPP_PLAN_ID && targetProfile.plan_status === 'active';
    const expiresAt = computeMonthlyExpirationIso(targetProfile.plan_expires_at);
    const nextPrefs = {
      ...(targetProfile.preferences && typeof targetProfile.preferences === 'object'
        ? targetProfile.preferences
        : {}),
      whatsapp_admin_override: null,
      whatsapp_access_source: 'asaas',
    };

    await supabaseAdmin
      .from('izaque_profiles')
      .update({
        plan_id: WHATSAPP_PLAN_ID,
        plan_status: 'active',
        plan_activated_at: new Date().toISOString(),
        plan_expires_at: expiresAt,
        preferences: nextPrefs,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetProfile.id);

    if (asaasPaymentId) {
      await supabaseAdmin
        .from('izaque_subscriptions')
        .update({
          status: 'active',
          approved_at: new Date().toISOString(),
        })
        .eq('asaas_payment_id', asaasPaymentId);
    }

    invalidateAuthCache();

    if (!wasAlreadyActive && targetProfile.phone && !targetProfile.whatsapp_opt_out) {
      try {
        const evoEnabled = await isEvolutionEnabledInDatabase();
        if (evoEnabled) {
          const jidInfo = await resolveWhatsAppJid(targetProfile.whatsapp_jid || targetProfile.phone);
          if (jidInfo?.exists && jidInfo?.jid) {
            const firstName = (targetProfile.full_name || 'amigo(a)').trim().split(/\s+/)[0];
            const welcomeText = `Olá, ${firstName}! Que alegria ter você por aqui.\n\nSeu *Plano Mensal ISAAC no WhatsApp (Texto e Áudio)* acaba de ser ativado! A partir de agora, você pode conversar comigo diretamente por aqui — enviando texto ou áudio — e toda a nossa conversa ficará sincronizada automaticamente no seu mesmo chat lá em https://isaac.lynxems.com.br/\n\nQuando quiser começar ou continuar sua reflexão, é só me chamar!`;
            await sendWhatsAppTextSafe({ jidOrNumber: jidInfo.jid, text: welcomeText });
          }
        }
      } catch (wErr) {
        console.warn('⚠️ [Asaas Webhook] Aviso ao enviar boas-vindas no WhatsApp:', wErr.message);
      }
    }

    console.log(`✅ [Asaas Webhook] Plano Mensal WhatsApp ativado para ${targetProfile.email} até ${expiresAt} (${event})`);
    return { activated: true, userId: targetProfile.id, expiresAt, event };
  }

  if (overdueOrCancelEvents.includes(event)) {
    // Se o SuperAdmin liberou o WhatsApp manualmente para este usuário, eventos antigos do Asaas não derrubam o acesso manual
    if (targetProfile.preferences?.whatsapp_admin_override === 'granted') {
      return { ignored: true, reason: 'manual_admin_grant_preserved', userId: targetProfile.id, event };
    }

    const stillHasPaidDays =
      targetProfile.plan_expires_at && new Date(targetProfile.plan_expires_at).getTime() > Date.now();

    if (event === 'PAYMENT_OVERDUE' && !stillHasPaidDays) {
      await supabaseAdmin
        .from('izaque_profiles')
        .update({
          plan_status: 'overdue',
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetProfile.id);
      invalidateAuthCache();
      return { overdue: true, userId: targetProfile.id, event };
    }

    if ((event === 'SUBSCRIPTION_INACTIVATED' || event === 'SUBSCRIPTION_DELETED') && !stillHasPaidDays) {
      await supabaseAdmin
        .from('izaque_profiles')
        .update({
          plan_id: 'free',
          plan_status: 'free',
          plan_expires_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetProfile.id);
      invalidateAuthCache();
      return { deactivated: true, userId: targetProfile.id, event };
    }
  }

  if (refundEvents.includes(event)) {
    await supabaseAdmin
      .from('izaque_profiles')
      .update({
        plan_id: 'free',
        plan_status: 'free',
        plan_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetProfile.id);

    if (asaasPaymentId) {
      await supabaseAdmin
        .from('izaque_subscriptions')
        .update({ status: 'refunded' })
        .eq('asaas_payment_id', asaasPaymentId);
    }

    invalidateAuthCache();
    console.log(`ℹ️ [Asaas Webhook] Plano WhatsApp revertido para gratuito (${targetProfile.email} — ${event})`);
    return { deactivated: true, userId: targetProfile.id, event };
  }

  return { processed: true, userId: targetProfile.id, event };
}

/**
 * Painel Administrativo de Pagamentos & Planos Asaas (SuperAdmin / Admin):
 * Retorna status em tempo real da conta Asaas, planos oficiais (Gratuito Livre vs WhatsApp Mensal Asaas),
 * SuperAdmins vitalícios e histórico de cobranças/assinaturas do grupo Isaac.
 */
export async function getAdminAsaasOverview() {
  const cfg = getAsaasConfig();

  const [plansRes, subsRes, ebookOrdersRes, activeProfilesRes] = await Promise.all([
    supabaseAdmin
      .from('izaque_plans')
      .select('*')
      .eq('is_active', true)
      .order('price', { ascending: true }),
    supabaseAdmin
      .from('izaque_subscriptions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('izaque_ebook_orders')
      .select('id, buyer_name, buyer_email, is_complete_bundle, items, total_amount, status, asaas_customer_id, asaas_payment_id, invoice_url, paid_at, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('izaque_profiles')
      .select('id, full_name, email, role, phone, plan_id, plan_status, plan_activated_at, plan_expires_at, asaas_customer_id, asaas_subscription_id, preferences')
      .or('role.eq.master,plan_id.eq.whatsapp_monthly')
      .order('updated_at', { ascending: false }),
  ]);

  let accountInfo = null;
  let webhookInfo = null;
  let isaacGroupCustomerCount = 0;

  if (cfg.apiKey) {
    try {
      const [acct, whList, groupCusts] = await Promise.all([
        asaasRequest('/myAccount/commercialInfo').catch(() => null),
        asaasRequest('/webhooks?limit=20').catch(() => null),
        asaasRequest(`/customers?groupName=${encodeURIComponent(cfg.customerGroup)}&limit=100`).catch(() => null),
      ]);
      accountInfo = acct
        ? {
            companyName: acct.companyName || acct.name || 'Conta Asaas Conectada',
            email: acct.email || null,
            cpfCnpj: acct.cpfCnpj || null,
          }
        : null;

      if (groupCusts) {
        const custList = Array.isArray(groupCusts.data) ? groupCusts.data : [];
        const exclusiveList = custList.filter((c) => isCustomerExclusivelyInIsaacGroup(c, cfg.customerGroup));
        isaacGroupCustomerCount = exclusiveList.length;
      }

      const isaacWh = (whList?.data || []).find(
        (w) => String(w.url || '').includes('isaac.lynxems.com.br') || String(w.name || '').toLowerCase() === 'isaac'
      );
      if (isaacWh) {
        webhookInfo = {
          id: isaacWh.id,
          name: isaacWh.name,
          url: isaacWh.url,
          enabled: isaacWh.enabled,
          interrupted: isaacWh.interrupted,
        };
      }
    } catch (err) {
      console.warn('⚠️ [Admin Asaas Overview] Aviso ao consultar conta Asaas:', err.message);
    }
  }

  const paidPlan = (plansRes.data || []).find((p) => p.id === WHATSAPP_PLAN_ID) || null;
  const subRows = (subsRes.data || []).filter((r) => r.asaas_payment_id || r.plan_id === WHATSAPP_PLAN_ID);
  const ebookRows = ebookOrdersRes.data || [];

  const subPaidRevenue = subRows
    .filter((r) => r.status === 'active')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const subPendingRevenue = subRows
    .filter((r) => r.status === 'pending')
    .reduce((acc, r) => acc + Number(r.amount || 0), 0);

  const ebookPaidRevenue = ebookRows
    .filter((r) => r.status === 'paid')
    .reduce((acc, r) => acc + Number(r.total_amount || 0), 0);
  const ebookPendingRevenue = ebookRows
    .filter((r) => r.status === 'pending')
    .reduce((acc, r) => acc + Number(r.total_amount || 0), 0);

  const unifiedOrders = [
    ...ebookRows.map((eb) => {
      const items = Array.isArray(eb.items) ? eb.items : [];
      const itemLabel = eb.is_complete_bundle
        ? 'Coleção Completa 8 eBooks (PDF Único)'
        : items.length === 1
          ? items[0]?.title || 'eBook ISAAC® Essential'
          : `${items.length} eBooks ISAAC® Essential`;
      return {
        id: `ebook-${eb.id}`,
        kind: 'ebook',
        user_name: eb.buyer_name || 'Leitor ISAAC',
        user_email: eb.buyer_email || '',
        product_title: itemLabel,
        cycle_label: 'Venda Direta (eBook)',
        amount: Number(eb.total_amount || 0),
        status: eb.status === 'paid' ? 'active' : eb.status,
        asaas_customer_id: eb.asaas_customer_id || null,
        asaas_payment_id: eb.asaas_payment_id || null,
        invoice_url: eb.invoice_url || null,
        created_at: eb.created_at,
      };
    }),
    ...subRows.map((sub) => ({
      id: `sub-${sub.id}`,
      kind: 'subscription',
      user_name: sub.user_name || 'Membro ISAAC',
      user_email: sub.user_email || '',
      product_title: 'ISAAC no WhatsApp',
      cycle_label: 'Assinatura Mensal',
      amount: Number(sub.amount || 14.99),
      status: sub.status,
      asaas_customer_id: sub.asaas_customer_id || null,
      asaas_payment_id: sub.asaas_payment_id || null,
      invoice_url: sub.invoice_url || null,
      created_at: sub.created_at,
    })),
  ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  return {
    integration: {
      configured: Boolean(cfg.apiKey),
      customerGroup: cfg.customerGroup,
      isaacGroupCustomerCount,
      webhookEndpoint: 'https://isaac.lynxems.com.br/api/webhooks/asaas',
      account: accountInfo,
      webhook: webhookInfo,
      asaasPlanLinkId: paidPlan?.asaas_payment_link_id || null,
      asaasPlanLinkUrl: paidPlan?.asaas_payment_link_url || null,
    },
    revenueSummary: {
      customerGroup: cfg.customerGroup,
      ebookPaidRevenue: Number(ebookPaidRevenue.toFixed(2)),
      ebookPaidCount: ebookRows.filter((r) => r.status === 'paid').length,
      subscriptionPaidRevenue: Number(subPaidRevenue.toFixed(2)),
      subscriptionPaidCount: subRows.filter((r) => r.status === 'active').length,
      totalPaidRevenue: Number((ebookPaidRevenue + subPaidRevenue).toFixed(2)),
      totalPendingRevenue: Number((ebookPendingRevenue + subPendingRevenue).toFixed(2)),
    },
    plans: plansRes.data || [],
    orders: unifiedOrders,
    subscribersAndMasters: activeProfilesRes.data || [],
  };
}

/**
 * Atualiza o Plano Mensal Pago (whatsapp_monthly) e sincroniza com o Link de Assinatura Mensal no Asaas
 */
export async function updateAdminAsaasPlan({ name, price, description }) {
  const numericPrice = Number(String(price).replace(',', '.'));
  if (!Number.isFinite(numericPrice) || numericPrice < 5) {
    throw new Error('No Asaas, o valor mínimo para assinatura mensal é R$ 5,00.');
  }

  const cleanName = String(name || 'ISAAC no WhatsApp (Texto e Áudio)').trim();
  const cleanDesc = String(
    description || 'Tudo do Plano Gratuito + conversa completa com o Agente Orquestrador pelo WhatsApp por Texto e Áudio.'
  ).trim();

  const { data: existingPlan } = await supabaseAdmin
    .from('izaque_plans')
    .select('*')
    .eq('id', WHATSAPP_PLAN_ID)
    .maybeSingle();

  let linkId = existingPlan?.asaas_payment_link_id || null;
  let linkUrl = existingPlan?.asaas_payment_link_url || null;

  if (getAsaasConfig().apiKey) {
    const linkPayload = {
      name: `${cleanName} — Plano Mensal`,
      description: cleanDesc,
      value: numericPrice,
      billingType: 'UNDEFINED',
      chargeType: 'RECURRENT',
      subscriptionCycle: 'MONTHLY',
      dueDateLimitDays: 3,
      notificationEnabled: true,
      externalReference: 'isaac:plan:whatsapp_monthly',
    };

    if (linkId) {
      const updatedLink = await asaasRequest(`/paymentLinks/${encodeURIComponent(linkId)}`, {
        method: 'PUT',
        body: linkPayload,
      });
      linkUrl = updatedLink?.url || linkUrl;
    } else {
      const createdLink = await asaasRequest('/paymentLinks', {
        method: 'POST',
        body: linkPayload,
      });
      linkId = createdLink?.id || null;
      linkUrl = createdLink?.url || null;
    }
  }

  const { data: savedPlan, error } = await supabaseAdmin
    .from('izaque_plans')
    .update({
      name: cleanName,
      price: numericPrice,
      billing_cycle: 'monthly',
      gateway: 'asaas',
      description: cleanDesc,
      asaas_payment_link_id: linkId,
      asaas_payment_link_url: linkUrl,
      asaas_customer_group: getAsaasConfig().customerGroup,
      updated_at: new Date().toISOString(),
    })
    .eq('id', WHATSAPP_PLAN_ID)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return { success: true, plan: savedPlan };
}

