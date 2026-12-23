/* Illustrazioni 100×112 dei ruoli facoltativi più recenti. Tutte originali, disegnate in SVG. */

export function MediumScene() {
  return (
    <g>
      {/* spiriti che salgono dalla candela */}
      <g fill="#d9f2f5" opacity=".55">
        <path d="M14 58 Q8 34 22 24 Q36 30 31 54 Q29 60 26 55 Q23 62 20 55 Q17 61 14 58 Z" />
        <path d="M70 46 Q66 20 80 12 Q94 20 88 44 Q85 50 82 44 Q79 51 76 44 Q73 50 70 46 Z" />
      </g>
      <g fill="#16323a">
        <circle cx="19" cy="37" r="1.8" />
        <circle cx="26" cy="37" r="1.8" />
        <circle cx="76" cy="26" r="1.8" />
        <circle cx="83" cy="26" r="1.8" />
      </g>
      {/* scialle e busto */}
      <path d="M20 112 L28 76 Q50 62 72 76 L80 112 Z" fill="#3f2a5c" />
      <path d="M28 76 Q50 90 72 76 L76 90 Q50 104 24 90 Z" fill="#8c3b63" />
      <path d="M26 92 l3 6 3-5 3 6 3-5 M74 92 l-3 6 -3-5 -3 6 -3-5" stroke="#e2b74f" strokeWidth="1.3" fill="none" />
      {/* viso con gli occhi chiusi */}
      <path d="M34 58 Q32 32 50 30 Q68 32 66 58 L70 74 H30 Z" fill="#241626" />
      <ellipse cx="50" cy="54" rx="12.5" ry="15" fill="#e6c4a0" />
      <path d="M41 54 Q45 57.5 48 54 M52 54 Q55 57.5 59 54" stroke="#2a1a10" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M47 63 Q50 65 53 63" stroke="#8a3a3a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M36 44 Q50 34 64 44 L63 48 Q50 39 37 48 Z" fill="#8c3b63" />
      <circle cx="50" cy="41" r="2.6" fill="#7fe3e0" />
      <circle cx="37" cy="66" r="2" fill="#e2b74f" />
      <circle cx="63" cy="66" r="2" fill="#e2b74f" />
      {/* candela */}
      <circle cx="50" cy="86" r="15" fill="#ffd27a" opacity=".3" />
      <path d="M50 77 Q55 84 50 88 Q45 84 50 77 Z" fill="#ffd54a" />
      <rect x="46.5" y="89" width="7" height="15" rx="1" fill="#f3ead6" />
      <ellipse cx="50" cy="105" rx="11" ry="3" fill="#b8832b" />
      <ellipse cx="38" cy="98" rx="5" ry="4" fill="#e6c4a0" />
      <ellipse cx="62" cy="98" rx="5" ry="4" fill="#e6c4a0" />
    </g>
  );
}

export function GuaritriceScene() {
  return (
    <g>
      {/* porta con lanterna */}
      <path d="M0 104 Q50 97 100 104 V112 H0 Z" fill="#200a12" />
      <path d="M16 104 V44 Q16 14 50 14 Q84 14 84 44 V104 Z" fill="#2a0d18" />
      <path d="M23 104 V46 Q23 21 50 21 Q77 21 77 46 V104 Z" fill="#f7d9a0" opacity=".85" />
      <circle cx="90" cy="30" r="13" fill="#ff6a5a" opacity=".3" />
      <path d="M90 14 V21" stroke="#140508" strokeWidth="2" />
      <path d="M84 22 H96 L94 38 H86 Z" fill="#140508" />
      <rect x="86.5" y="24" width="7" height="11" fill="#ff6a5a" />
      {/* capelli, viso */}
      <path d="M35 60 Q30 30 50 28 Q70 30 65 60 Q70 76 62 80 H38 Q30 76 35 60 Z" fill="#6b1f22" />
      <rect x="45" y="60" width="10" height="12" fill="#d9ad87" />
      <ellipse cx="50" cy="50" rx="11.5" ry="13.5" fill="#ecc9a6" />
      <path d="M38.5 48 Q40 34 55 36 Q50 42 38.5 48 Z" fill="#7d272a" />
      <circle cx="45.5" cy="51" r="1.7" fill="#2a1a10" />
      <circle cx="54.5" cy="51" r="1.7" fill="#2a1a10" />
      <path d="M42.5 48 l3 -1.2 M57.5 48 l-3 -1.2" stroke="#2a1a10" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M46.5 57 Q50 60.5 53.5 57 Q50 56 46.5 57 Z" fill="#b3202c" />
      <circle cx="57" cy="56" r=".9" fill="#2a1a10" />
      {/* rosa tra i capelli */}
      <circle cx="37" cy="40" r="5" fill="#d3283a" />
      <circle cx="37" cy="40" r="2.2" fill="#8f1422" />
      {/* abito e scialle */}
      <path d="M26 112 L32 80 Q50 68 68 80 L74 112 Z" fill="#b3202c" />
      <path d="M32 80 Q50 92 68 80 L70 88 Q50 101 30 88 Z" fill="#43101d" />
      <path d="M44 96 l6 4 6 -4 M44 102 l6 4 6 -4" stroke="#f7d9a0" strokeWidth="1.3" fill="none" />
      <path d="M43 71 Q50 77 57 71" stroke="#e2b74f" strokeWidth="1.6" fill="none" />
      <circle cx="50" cy="75.5" r="1.8" fill="#e2b74f" />
    </g>
  );
}

export function IndemoniatoScene() {
  return (
    <g>
      {/* ombra di lupo alle spalle */}
      <path
        d="M50 104 L18 96 L14 58 L10 14 L30 34 Q50 24 70 34 L90 14 L86 58 L82 96 Z"
        fill="#12020a"
        opacity=".82"
      />
      <path d="M22 44 L38 50 L30 54 Z M78 44 L62 50 L70 54 Z" fill="#ff4a2e" opacity=".85" />
      {/* fiamme basse */}
      <path d="M0 112 Q6 92 12 100 Q16 84 24 98 Q28 90 32 104 H68 Q72 90 76 98 Q84 84 88 100 Q94 92 100 112 Z" fill="#d9481c" opacity=".7" />
      {/* corpo */}
      <path d="M26 112 L31 84 Q50 74 69 84 L74 112 Z" fill="#4a3b34" />
      <path d="M50 78 L45 90 L52 96 L48 112" stroke="#2a1f1a" strokeWidth="2" fill="none" />
      {/* testa */}
      <rect x="45" y="70" width="10" height="10" fill="#b99a84" />
      <ellipse cx="50" cy="60" rx="13" ry="15" fill="#d3b8a2" />
      <path d="M36 58 Q34 40 50 40 Q66 40 64 58 L60 50 L56 55 L51 47 L45 55 L41 50 Z" fill="#241813" />
      <ellipse cx="44.5" cy="60" rx="3.6" ry="2.6" fill="#fff" />
      <ellipse cx="55.5" cy="60" rx="3.6" ry="2.6" fill="#fff" />
      <circle cx="44.5" cy="60" r="1.7" fill="#e0261a" />
      <circle cx="55.5" cy="60" r="1.7" fill="#e0261a" />
      <path d="M40 56 L48 58 M60 56 L52 58" stroke="#241813" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M43 67 Q50 74 57 67 Q50 70 43 67 Z" fill="#3a0d0d" />
      <path d="M45 68.2 l1.4 2.4 1.2 -1.8 M55 68.2 l-1.4 2.4 -1.2 -1.8" stroke="#fff" strokeWidth="1" fill="none" />
    </g>
  );
}

export function MitomaneScene() {
  return (
    <g>
      {/* sipario */}
      <path d="M0 0 H100 V14 Q75 24 50 14 Q25 24 0 14 Z" fill="#7a1f2e" />
      <path d="M0 0 H16 Q20 60 8 112 H0 Z M100 0 H84 Q80 60 92 112 H100 Z" fill="#8f2738" />
      <path d="M0 104 Q50 98 100 104 V112 H0 Z" fill="#3b2516" />
      {/* corpo */}
      <path d="M26 112 L32 80 Q50 70 68 80 L74 112 Z" fill="#2c6f7a" />
      <path d="M50 74 V112" stroke="#1d4d56" strokeWidth="2" />
      <path d="M41 77 L50 86 L59 77 L56 90 L50 86 L44 90 Z" fill="#e2b74f" />
      {/* viso */}
      <rect x="45" y="64" width="10" height="11" fill="#d9ad87" />
      <circle cx="50" cy="54" r="14" fill="#ecc9a6" />
      <path d="M36 52 Q34 36 50 36 Q66 36 64 52 Q56 42 36 52 Z" fill="#5a3418" />
      <circle cx="55.5" cy="55" r="1.8" fill="#2a1a10" />
      <path d="M46 62 Q51 66 56 61" stroke="#7a3b22" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* maschera da lupo tenuta davanti a mezzo viso */}
      <path d="M22 62 L20 34 L30 43 L40 42 L50 34 L49 58 Q46 70 36 74 Q26 72 22 62 Z" fill="#5d6680" />
      <path d="M27 53 L34 56 L28 58 Z M45 53 L38 56 L44 58 Z" fill="#ffd54a" />
      <path d="M33 66 L39 66 L36 70 Z" fill="#14161f" />
      <path d="M36 74 V98" stroke="#b8832b" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="36" cy="92" rx="5" ry="4.4" fill="#ecc9a6" />
      {/* maschera da veggente nell'altra mano */}
      <path d="M66 88 Q64 70 77 69 Q90 70 88 88 Q86 100 77 102 Q68 100 66 88 Z" fill="#6a58c4" />
      <ellipse cx="72.5" cy="84" rx="2.8" ry="1.8" fill="#fff8d6" />
      <ellipse cx="81.5" cy="84" rx="2.8" ry="1.8" fill="#fff8d6" />
      <path d="M77 72.5 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2 Z" fill="#ffd54a" />
      <ellipse cx="68" cy="97" rx="5" ry="4.4" fill="#ecc9a6" />
    </g>
  );
}
