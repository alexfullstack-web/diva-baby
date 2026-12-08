// Foto do produto (com carregamento preguiçoso) ou, sem foto cadastrada, uma ilustração própria na cor da peça.
import { useState } from 'react';
import { cx } from '../ui.jsx';

const SHAPES = {
  roupa: (c, d) => (<>
    <path d="M84 50h32l6 22-6 4 28 72H56l28-72-6-4z" fill={c} />
    <path d="M56 148h88l-6-14H62z" fill={d} opacity=".35" />
    <path d="M90 50c2 9 18 9 20 0" fill="none" stroke={d} strokeWidth="2.5" />
    <path d="M74 118c9 6 17 6 26 0s17-6 26 0" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" />
  </>),
  praia: (c) => (<>
    <path d="M77 52h11c2 15 22 15 24 0h11l-4 31c10 10 14 31 10 51-12 8-49 8-61 0-4-20 0-41 10-51z" fill={c} />
    <path d="M70 110c10 6 19 6 30 0s19-6 30 0" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" />
    <circle cx="150" cy="52" r="12" fill="#F6E3A8" />
  </>),
  calcadoF: (c, d) => (<>
    <path d="M48 120c0-15 10-24 27-24 11 0 15 9 31 11 19 2 39 4 43 15 2 6-2 10-8 10H57c-6 0-9-4-9-12z" fill={c} />
    <path d="M48 128h101" stroke={d} strokeWidth="6" strokeLinecap="round" opacity=".5" />
    <path d="M93 98c-8-10-18-4-10 3-8 7 2 13 10 3 8 10 18 4 10-3 8-7-2-13-10-3z" fill="#fff" opacity=".9" />
  </>),
  calcadoM: (c) => (<>
    <path d="M44 121c0-23 9-37 26-37 10 0 12 12 29 16 17 4 47 6 51 19 2 8-2 14-11 14H55c-7 0-11-4-11-12z" fill={c} />
    <path d="M44 126h107" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
    <path d="M78 96l11 6M87 91l11 6M96 89l11 6" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </>),
  acessorio: (c, d) => (<>
    <path d="M100 98 58 72c-9-5-15 2-15 26s6 31 15 27zM100 98l42-26c9-5 15 2 15 26s-6 31-15 27z" fill={c} />
    <rect x="89" y="86" width="22" height="25" rx="9" fill={d} opacity=".6" />
    <path d="M93 110l-11 34M107 110l11 34" stroke={c} strokeWidth="9" strokeLinecap="round" />
  </>),
};
const shapeFor = (slug = '') =>
  slug.includes('praia') ? 'praia' : slug.includes('meninas') ? 'calcadoF' : slug.includes('meninos') ? 'calcadoM' : slug.includes('acess') ? 'acessorio' : 'roupa';

function mix(hex, amt, to = 255) {
  const n = parseInt((hex || '#EFA8AC').slice(1), 16);
  const m = (c) => Math.round(c + (to - c) * amt);
  return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
}

export function Illustration({ category, hex = '#EFA8AC', label, variant = 0 }) {
  const s = [1, 0.9, 1.25][variant % 3];
  return (
    <svg viewBox="0 0 200 250" className="size-full" role="img" aria-label={label ? `Ilustração: ${label}` : 'Ilustração do produto'}>
      <rect width="200" height="250" fill={mix(hex, 0.8 - variant * 0.04)} />
      <circle cx="30" cy="34" r="5" fill="#fff" opacity=".8" /><circle cx="168" cy="200" r="9" fill="#fff" opacity=".5" />
      <ellipse cx="100" cy="182" rx="56" ry="8" fill={mix(hex, 0, 0)} opacity=".08" />
      <g transform={`translate(100 125) scale(${s}) translate(-100 -100)`}>{SHAPES[shapeFor(category)](hex, mix(hex, 0.35, 0))}</g>
      <text x="100" y="236" textAnchor="middle" fontSize="9" fill="#000" opacity=".35" fontFamily="Nunito, sans-serif">ilustração · foto em breve</text>
    </svg>
  );
}

export default function ProductImage({ image, product, hex, thumb = true, className = '', eager, variant = 0 }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const src = image ? (thumb ? image.thumb || image.url : image.url) : null;
  return (
    <div className={cx('relative aspect-[4/5] overflow-hidden bg-petal', className)}>
      {src && !failed ? (
        <>
          {!loaded && <div className="skeleton absolute inset-0 rounded-none" />}
          <img src={src} alt={image.alt || product?.name || ''} loading={eager ? 'eager' : 'lazy'} decoding="async"
            onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
            className={cx('size-full object-cover transition duration-500', loaded ? 'opacity-100' : 'opacity-0')} />
        </>
      ) : (
        <Illustration category={product?.categorySlug} hex={hex || product?.colors?.[0]?.hex} label={product?.name} variant={variant} />
      )}
    </div>
  );
}
