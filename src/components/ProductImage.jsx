// Mostra a foto do produto. Enquanto não houver fotos oficiais, desenha uma
// ilustração de espaço reservado (com a cor da peça) — nada copiado do Instagram.

const SHAPES = {
  vestidos: (c) => (
    <g>
      <path d="M84 52h32l6 22-6 4 26 70H58l26-70-6-4z" fill={c} stroke="#0000001a" strokeWidth="2" />
      <path d="M90 52c2 8 18 8 20 0" fill="none" stroke="#0000002a" strokeWidth="2" />
      <path d="M76 120c8 6 16 6 24 0s16-6 24 0" fill="none" stroke="#ffffff99" strokeWidth="3" />
      <circle cx="100" cy="80" r="5" fill="#ffffffaa" />
    </g>
  ),
  'calcados-meninas': (c) => (
    <g>
      <path d="M50 118c0-14 10-22 26-22 10 0 14 8 30 10 18 2 38 4 42 14 2 6-2 10-8 10H58c-6 0-8-4-8-12z" fill={c} stroke="#0000001a" strokeWidth="2" />
      <path d="M50 126h98" stroke="#ffffffaa" strokeWidth="5" strokeLinecap="round" />
      <path d="M92 98l-10-8 4 12-10 6 14-2 6 10-2-14 12-4z" fill="#ffffffcc" />
    </g>
  ),
  'calcados-meninos': (c) => (
    <g>
      <path d="M46 120c0-22 8-36 24-36 10 0 12 12 28 16 16 4 46 6 50 18 2 8-2 14-10 14H56c-6 0-10-4-10-12z" fill={c} stroke="#0000001a" strokeWidth="2" />
      <path d="M46 124h104" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      <path d="M78 96l10 6M86 92l10 6M94 90l10 6" stroke="#ffffffcc" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  acessorios: (c) => (
    <g>
      <path d="M100 100 58 74c-8-4-14 2-14 26s6 30 14 26zM100 100l42-26c8-4 14 2 14 26s-6 30-14 26z" fill={c} stroke="#0000001a" strokeWidth="2" />
      <rect x="90" y="88" width="20" height="24" rx="8" fill={c} stroke="#0000002a" strokeWidth="2" />
      <path d="M94 112l-10 32M106 112l10 32" stroke={c} strokeWidth="8" strokeLinecap="round" />
    </g>
  ),
  'moda-praia': (c) => (
    <g>
      <path d="M78 54h10c2 14 22 14 24 0h10l-4 30c10 10 14 30 10 50-12 8-48 8-60 0-4-20 0-40 10-50z" fill={c} stroke="#0000001a" strokeWidth="2" />
      <path d="M72 110c10 6 18 6 28 0s18-6 28 0" fill="none" stroke="#ffffff99" strokeWidth="3" />
      <circle cx="148" cy="56" r="12" fill="#ffd27a" opacity=".8" />
    </g>
  ),
};

function tint(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * amt);
  const r = mix(n >> 16), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
}

export function Placeholder({ category, color = '#f6b3c8', view = 0, label }) {
  const draw = SHAPES[category] || SHAPES.acessorios;
  const bg = tint(color, 0.72 + view * 0.06);
  const scale = [1, 0.92, 1.35][view % 3];
  return (
    <svg viewBox="0 0 200 200" className="ph" role="img" aria-label={label || 'Foto ilustrativa do produto'}>
      <rect width="200" height="200" fill={bg} />
      <circle cx="30" cy="30" r="5" fill="#fff" opacity=".7" />
      <circle cx="172" cy="160" r="8" fill="#fff" opacity=".5" />
      <circle cx="160" cy="34" r="3" fill="#fff" opacity=".8" />
      <g transform={`translate(100 100) scale(${scale}) translate(-100 -100)`}>{draw(color)}</g>
      <text x="100" y="186" textAnchor="middle" fontSize="9" fill="#00000055" fontFamily="Nunito, sans-serif">
        foto ilustrativa{view ? ` · ${['', 'costas', 'detalhe'][view % 3]}` : ''}
      </text>
    </svg>
  );
}

export default function ProductImage({ product, index = 0, color, className = '' }) {
  const url = product.images?.[index];
  const hex = color?.hex || product.colors?.[0]?.hex;
  return (
    <div className={`pimg ${className}`}>
      {url ? (
        <img src={url} alt={product.name} loading="lazy" decoding="async" />
      ) : (
        <Placeholder category={product.categorySlug} color={hex} view={index} label={product.name} />
      )}
    </div>
  );
}
