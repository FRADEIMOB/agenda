// Service worker da Minha Agenda: permite instalar como aplicativo, abrir sem internet e receber notificações
try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp({ apiKey:'AIzaSyA6o_z10mWoncQVnCjTRkTAp5PPQVwnC5g', authDomain:'agenda-37236.firebaseapp.com', projectId:'agenda-37236',
    storageBucket:'agenda-37236.firebasestorage.app', messagingSenderId:'920001274674', appId:'1:920001274674:web:6e9451fcede374a3be6d2b' });
  firebase.messaging(); // mostra sozinho as notificações que chegam com o app fechado
} catch(e) {}

// Ao tocar na notificação, abre (ou traz para frente) o app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, link = (d.FCM_MSG && d.FCM_MSG.data && d.FCM_MSG.data.link) || d.link || './';
  e.waitUntil(clients.matchAll({ type:'window', includeUncontrolled:true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(self.registration.scope) && 'focus' in w) { // v510: vale para o link novo também
      // v420: app já aberto -> vai para a aba da notificação (ex.: #bolsao) sem recarregar
      try { w.postMessage({ tipo:'abrir-aba', link }); } catch (er) {}
      return w.focus();
    }
    return clients.openWindow(link);
  }));
});
// minha-agenda-v586 (o app confere esta marca para saber se saiu versão nova)
// v522: abertura rápida. A página guardada no celular abre na hora; a versão nova chega por trás e entra na próxima abertura
// (ou na hora, pelo aviso "Saiu uma versão nova"). O cofre tem nome fixo: trocar de versão não apaga mais o app guardado.
const CACHE = 'minha-agenda';
const ARQUIVOS = ['./index.html', './manifest.json', './frade-icone-192.png', './frade-icone-512.png', './icon-maskable-192.png', './icon-maskable-512.png', './frade-icone-180.png', './logo-frade.png', './logo-frade-claro.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache:'reload' })))).catch(() => {})); // v522b: sempre a cópia nova da internet, e o app só uma vez
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => caches.open(CACHE)).then(c => Promise.all([c.delete('./natal-noel.json'), c.keys().then(rs => Promise.all(rs.filter(r => /natal-noel\.json/.test(r.url)).map(r => c.delete(r))))])).catch(() => {})); // v563: tira o Noel guardado
  self.clients.claim();
});

const guardar = (req, res) => { if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)).catch(() => {}); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firebase e fontes seguem direto
  if (url.pathname.endsWith('/sw.js')) return; // a conferência de versão sempre vai na internet
  if (url.pathname.endsWith('/natal-noel.json')) { e.respondWith(new Response('null', { status:404 })); return; } // v563: o Noel animado travava o iPhone (versões antigas guardadas no celular também param)
  const pagina = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  const rede = fetch(req, { cache:'no-cache' }).then(res => { const html = /text\/html/i.test(res.headers.get('content-type') || ''); return pagina ? (html ? guardar('./index.html', res) : res) : guardar(req, res); }); // v577: abrir uma imagem ou arquivo do site direto não troca mais a página guardada
  if (pagina) {
    // página: espera a internet no máximo 0,9 s; se demorar, abre a cópia guardada (e a nova fica guardada para a próxima)
    if (/\.\w{2,5}$/.test(url.pathname) && !/\.html?$/.test(url.pathname)) { e.respondWith(rede); return; }
    e.respondWith(caches.match('./index.html').then(guardada => {
      if (!guardada) return rede.catch(() => caches.match('./index.html'));
      const espera = new Promise(r => setTimeout(() => r(guardada), 900));
      // v563: se a cópia guardada é de versão antiga, espera a internet (até 15 s) em vez de abrir a antiga
      return guardada.clone().text().then(t => { const m = t.match(/APP_VERSAO = (\d+)/); if (m && Number(m[1]) < 564) return Promise.race([rede.catch(() => guardada), new Promise(r => setTimeout(() => r(guardada), 15000))]); return Promise.race([rede.catch(() => guardada), espera]); }).catch(() => Promise.race([rede.catch(() => guardada), espera]));
      return Promise.race([rede.catch(() => guardada), espera]);
    }));
    e.waitUntil(rede.catch(() => {}));
    return;
  }
  // ícones e imagens do app: abre o que está guardado e atualiza por trás
  e.respondWith(caches.match(req).then(g => g ? (e.waitUntil(rede.catch(() => {})), g) : rede.catch(() => caches.match(req))));
});
