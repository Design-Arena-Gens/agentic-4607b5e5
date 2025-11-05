export default function Home() {
  return (
    <main style={{maxWidth: 740, margin: '40px auto', fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif', lineHeight: 1.5}}>
      <h1>Assistant WhatsApp IA ? Qualification & Closing</h1>
      <p>
        Ce projet d?ploie une API Webhook WhatsApp (Meta Cloud API) pour qualifier vos prospects
        et tenter un closing automatique (prise de rdv ou lien de paiement).
      </p>
      <h2>Configuration requise</h2>
      <ul>
        <li><code>WHATSAPP_VERIFY_TOKEN</code> ? pour la v?rification du webhook</li>
        <li><code>WHATSAPP_ACCESS_TOKEN</code> ? token permanent Meta Graph</li>
        <li><code>WHATSAPP_PHONE_NUMBER_ID</code> ? ID du num?ro WhatsApp</li>
        <li><code>CALENDLY_URL</code> (optionnel) ? lien prise de rendez-vous</li>
        <li><code>CHECKOUT_URL</code> (optionnel) ? lien de paiement/commande</li>
      </ul>
      <h2>Webhook</h2>
      <p>
        Pointez le Webhook Meta vers <code>/api/webhook</code>. La v?rification GET est g?r?e, ainsi que la r?ception POST des messages.
      </p>
      <p>
        Les ?tats de conversation sont g?r?s en m?moire (volatile). Pour la prod, branchez un store externe (Redis, DB).
      </p>
    </main>
  );
}
