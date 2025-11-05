// Simple in-memory conversation store (ephemeral)
const conversations = new Map();

function getConversation(phone) {
  if (!conversations.has(phone)) {
    conversations.set(phone, {
      state: 'INIT',
      data: {}
    });
  }
  return conversations.get(phone);
}

async function sendWhatsAppText({ phoneNumberId, accessToken, to, text }) {
  const url = `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text }
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error('WhatsApp send error', res.status, body);
  }
}

function normalize(text) {
  return (text || '').trim();
}

function chooseOption(text) {
  const t = text.toLowerCase();
  if (t.includes('rdv') || t.includes('rendez') || t.includes('call') || t.includes('appel')) return 'MEETING';
  if (t.includes('payer') || t.includes('payment') || t.includes('acheter') || t.includes('buy') || t.includes('commander')) return 'CHECKOUT';
  if (t.includes('oui') || t.includes('yes')) return 'YES';
  if (t.includes('non') || t.includes('no')) return 'NO';
  return null;
}

function buildSummary(data) {
  return [
    `Nom: ${data.name || '?'}`,
    `Soci?t?: ${data.company || '?'}`,
    `Besoin: ${data.need || '?'}`,
    `Budget: ${data.budget || '?'}`,
    `D?lai: ${data.timeline || '?'}`,
  ].join('\n');
}

async function handleConversation({ from, text, env }) {
  const convo = getConversation(from);
  const msg = normalize(text);

  switch (convo.state) {
    case 'INIT': {
      convo.state = 'ASK_NAME';
      await sendWhatsAppText({ ...env, to: from, text: "Bonjour! Je suis votre assistant. Pour commencer, quel est votre pr?nom ?" });
      return;
    }
    case 'ASK_NAME': {
      if (!msg) {
        await sendWhatsAppText({ ...env, to: from, text: "Je n'ai pas bien saisi. Quel est votre pr?nom ?" });
        return;
      }
      convo.data.name = msg;
      convo.state = 'ASK_COMPANY';
      await sendWhatsAppText({ ...env, to: from, text: `Enchant? ${msg}! Dans quelle entreprise travaillez-vous ?` });
      return;
    }
    case 'ASK_COMPANY': {
      convo.data.company = msg || 'N/A';
      convo.state = 'ASK_NEED';
      await sendWhatsAppText({ ...env, to: from, text: "Quel est votre besoin principal ? (ex: g?n?rer plus de leads, automatiser le support, etc.)" });
      return;
    }
    case 'ASK_NEED': {
      convo.data.need = msg || 'N/A';
      convo.state = 'ASK_BUDGET';
      await sendWhatsAppText({ ...env, to: from, text: "Avez-vous une fourchette de budget en t?te ?" });
      return;
    }
    case 'ASK_BUDGET': {
      convo.data.budget = msg || 'N/A';
      convo.state = 'ASK_TIMELINE';
      await sendWhatsAppText({ ...env, to: from, text: "Quel est votre d?lai souhait? pour d?marrer ?" });
      return;
    }
    case 'ASK_TIMELINE': {
      convo.data.timeline = msg || 'N/A';
      const summary = buildSummary(convo.data);
      convo.state = 'CLOSING_OFFER';
      await sendWhatsAppText({ ...env, to: from, text: `Top, voici le r?capitulatif:\n${summary}` });
      const options = [
        'Souhaitez-vous:',
        '- Prendre un rendez-vous',
        '- Passer directement ? la commande/paiement',
        'R?pondez par "rdv" ou "payer".'
      ].join('\n');
      await sendWhatsAppText({ ...env, to: from, text: options });
      return;
    }
    case 'CLOSING_OFFER': {
      const choice = chooseOption(msg) || 'UNKNOWN';
      if (choice === 'MEETING') {
        const link = process.env.CALENDLY_URL || 'https://calendly.com/';
        convo.state = 'CLOSED';
        await sendWhatsAppText({ ...env, to: from, text: `Parfait! Voici le lien pour r?server un cr?neau: ${link}` });
        await sendWhatsAppText({ ...env, to: from, text: 'Je reste disponible si besoin. Bonne journ?e!' });
        return;
      }
      if (choice === 'CHECKOUT') {
        const link = process.env.CHECKOUT_URL || 'https://buy.stripe.com/test_000000000';
        convo.state = 'CLOSED';
        await sendWhatsAppText({ ...env, to: from, text: `Excellent! Voici le lien pour finaliser votre commande: ${link}` });
        await sendWhatsAppText({ ...env, to: from, text: 'Tenez-moi inform? quand c\'est fait ??' });
        return;
      }
      await sendWhatsAppText({ ...env, to: from, text: 'Je peux vous aider ? prendre un rendez-vous ("rdv") ou vous envoyer un lien de paiement ("payer").' });
      return;
    }
    case 'CLOSED': {
      await sendWhatsAppText({ ...env, to: from, text: 'Notre ?change est termin?. Dites "bonjour" pour recommencer.' });
      return;
    }
    default: {
      conversations.delete(from);
      await sendWhatsAppText({ ...env, to: from, text: 'On repart ? z?ro. Quel est votre pr?nom ?' });
      getConversation(from).state = 'ASK_NAME';
      return;
    }
  }
}

export default async function handler(req, res) {
  const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;
  const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
  const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (req.method === 'GET') {
    try {
      const mode = req.query['hub.mode'];
      const token = req.query['hub.verify_token'];
      const challenge = req.query['hub.challenge'];

      if (mode === 'subscribe' && token === VERIFY_TOKEN) {
        return res.status(200).send(challenge);
      }
      return res.status(403).send('Forbidden');
    } catch (e) {
      return res.status(500).json({ error: 'verification_failed' });
    }
  }

  if (req.method === 'POST') {
    if (!ACCESS_TOKEN || !PHONE_NUMBER_ID) {
      return res.status(500).json({ error: 'missing_whatsapp_env' });
    }
    try {
      const body = req.body;
      if (body.object === 'whatsapp_business_account') {
        const entries = body.entry || [];
        for (const entry of entries) {
          for (const change of (entry.changes || [])) {
            const value = change.value || {};
            const messages = (value.messages || []).filter(m => m.type === 'text');
            for (const message of messages) {
              const from = message.from; // phone number
              const text = message.text?.body || '';
              await handleConversation({
                from,
                text,
                env: {
                  phoneNumberId: PHONE_NUMBER_ID,
                  accessToken: ACCESS_TOKEN
                }
              });
            }
          }
        }
        return res.sendStatus(200);
      }
      return res.sendStatus(404);
    } catch (e) {
      console.error('webhook_error', e);
      return res.status(500).json({ error: 'webhook_internal_error' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).end('Method Not Allowed');
}
