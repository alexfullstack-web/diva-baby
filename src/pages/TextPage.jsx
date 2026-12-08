import { Link } from 'react-router-dom';
import { useSettings } from '../lib/store.jsx';
import { fmtPhone, whatsappUrl } from '../lib/format.js';

const TITLES = { about: 'Sobre a loja', exchanges: 'Trocas e envios', privacy: 'Política de privacidade' };

// Converte o texto simples das Configurações em parágrafos e listas (linhas com "•" ou "-")
function RichText({ text = '' }) {
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split('\n');
    const head = lines[0] && !/^[•-]/.test(lines[0]) && lines.length > 1 && lines.slice(1).every((l) => /^[•-]/.test(l.trim()));
    const bullets = (head ? lines.slice(1) : lines).every((l) => /^[•-]/.test(l.trim()));
    if (bullets) {
      return (
        <div key={i}>
          {head && <h3>{lines[0]}</h3>}
          <ul>{(head ? lines.slice(1) : lines).map((l, j) => <li key={j}>{l.replace(/^\s*[•-]\s*/, '')}</li>)}</ul>
        </div>
      );
    }
    return <p key={i}>{lines.map((l, j) => <span key={j}>{l}{j < lines.length - 1 && <br />}</span>)}</p>;
  });
}

export default function TextPage({ page }) {
  const { settings } = useSettings();
  if (!settings) return <div className="container section"><div className="skeleton" style={{ height: 240 }} /></div>;
  const s = settings.store;
  return (
    <div className="container section textpage">
      <nav className="crumbs"><Link to="/">Início</Link> / <span>{TITLES[page]}</span></nav>
      <h1>{TITLES[page]}</h1>
      <div className="card prose">
        <RichText text={settings.pages[page]} />
      </div>
      {page === 'about' && (
        <div className="card info-card">
          <h3>Visite a loja</h3>
          <p>{s.address.street} — {s.address.district}<br />{s.address.city}-{s.address.state} · CEP {s.address.cep}</p>
          <p><b>Horário:</b> {s.hours}</p>
          <p><b>WhatsApp:</b> <a href={whatsappUrl(s.whatsapp)} target="_blank" rel="noreferrer">{fmtPhone(s.whatsapp)}</a></p>
          {s.instagram && <p><b>Instagram:</b> <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer">@{s.instagram}</a></p>}
          <a className="btn btn-outline" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address.street}, ${s.address.city} - ${s.address.state}`)}`}>
            Abrir no mapa
          </a>
        </div>
      )}
    </div>
  );
}
