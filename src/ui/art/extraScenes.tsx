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

export function BurattinaioScene() {
  return (
    <g>
      {/* baracca dei burattini */}
      <path d="M0 0 H100 V13 L90 22 L80 13 L70 22 L60 13 L50 22 L40 13 L30 22 L20 13 L10 22 L0 13 Z" fill="#7d2a3a" />
      <path d="M20 13 L10 22 L0 13 V0 H20 Z M60 13 L50 22 L40 13 V0 H60 Z M100 13 L90 22 L80 13 V0 H100 Z" fill="#c9973a" />
      <path d="M0 104 Q50 98 100 104 V112 H0 Z" fill="#2b1a12" />
      {/* mantello e busto */}
      <path d="M22 112 L28 74 Q50 62 72 74 L78 112 Z" fill="#2f2a4d" />
      <path d="M50 70 L43 80 L50 112 L57 80 Z" fill="#8c3b4a" />
      {/* viso */}
      <rect x="45" y="58" width="10" height="11" fill="#d1a680" />
      <ellipse cx="50" cy="48" rx="12" ry="14" fill="#ecc9a6" />
      <circle cx="45.5" cy="48" r="1.7" fill="#2a1a10" />
      <circle cx="54.5" cy="48" r="1.7" fill="#2a1a10" />
      <path d="M42 44.5 L48 45.5 M58 43 L52 45" stroke="#3a2412" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M43 55 Q47 52.5 50 55 Q53 52.5 57 55 Q54 58 50 56.5 Q46 58 43 55 Z" fill="#3a2412" />
      <path d="M46 59.5 Q50 62 54 59" stroke="#7a3b22" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {/* cilindro */}
      <ellipse cx="50" cy="37" rx="18" ry="3.6" fill="#1b1730" />
      <path d="M39 37 L41 21 Q50 18 59 21 L61 37 Z" fill="#262043" />
      <path d="M39.6 32 L60.4 32 L61 36 L39 36 Z" fill="#c9973a" />
      {/* mani e croci di legno */}
      <path d="M30 80 Q18 78 18 70 M70 80 Q82 78 82 70" stroke="#2f2a4d" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M8 68 L30 64 M19 60 V71 M70 64 L92 68 M81 60 V71" stroke="#b8832b" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="19" cy="67" rx="4.6" ry="3.8" fill="#ecc9a6" />
      <ellipse cx="81" cy="67" rx="4.6" ry="3.8" fill="#ecc9a6" />
      {/* fili e marionetta */}
      <path d="M10 68 L40 98 M28 65 L46 86 M72 65 L54 86 M90 68 L60 98" stroke="#f3ead6" strokeWidth=".8" opacity=".85" />
      <circle cx="50" cy="86" r="6.5" fill="#e0b27a" />
      <path d="M43.5 85 Q44 77 50 76 Q56 77 56.5 85 Q50 81 43.5 85 Z" fill="#b8382e" />
      <circle cx="47.8" cy="87" r="1.1" fill="#2a1a10" />
      <circle cx="52.2" cy="87" r="1.1" fill="#2a1a10" />
      <path d="M44 94 H56 L58 105 H42 Z" fill="#3f8f7a" />
      <path d="M45 95 L40 99 M55 95 L60 99 M46 105 L45 111 M54 105 L55 111" stroke="#e0b27a" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

export function PettegolaScene() {
  return (
    <g>
      {/* muro e finestra accesa */}
      <path d="M0 0 H100 V112 H0 Z" fill="#6b3f2c" opacity=".55" />
      <path d="M12 20 Q12 6 50 6 Q88 6 88 20 V88 H12 Z" fill="#3a1f16" />
      <path d="M18 23 Q18 12 50 12 Q82 12 82 23 V86 H18 Z" fill="#ffd98f" />
      <path d="M50 12 V86" stroke="#3a1f16" strokeWidth="1.6" opacity=".45" />
      {/* persiane */}
      <path d="M0 16 L12 12 V90 L0 94 Z M100 16 L88 12 V90 L100 94 Z" fill="#3f7a63" />
      <path d="M1 28 L11 25 M1 38 L11 35 M1 48 L11 45 M1 58 L11 55 M1 68 L11 65 M1 78 L11 75 M99 28 L89 25 M99 38 L89 35 M99 48 L89 45 M99 58 L89 55 M99 68 L89 65 M99 78 L89 75" stroke="#2a5444" strokeWidth="1.8" />
      {/* busto */}
      <path d="M26 92 Q28 72 50 69 Q72 72 74 92 Z" fill="#9c3a5a" />
      <path d="M37 73 Q50 88 63 73 L60 84 Q50 92 40 84 Z" fill="#f3ead6" />
      {/* viso con il foulard */}
      <path d="M32 54 Q30 24 50 23 Q70 24 68 54 Q66 68 50 72 Q34 68 32 54 Z" fill="#d2582f" />
      <ellipse cx="50" cy="50" rx="13" ry="15" fill="#ecc9a6" />
      <path d="M37 44 Q40 33 50 34 Q60 33 63 44 Q56 38 50 40 Q44 38 37 44 Z" fill="#8a4a24" />
      <circle cx="42" cy="54" r="2.6" fill="#e58f7a" opacity=".7" />
      <circle cx="58" cy="54" r="2.6" fill="#e58f7a" opacity=".7" />
      <circle cx="46.5" cy="48.5" r="1.9" fill="#2a1a10" />
      <circle cx="56.5" cy="48.5" r="1.9" fill="#2a1a10" />
      <path d="M42.5 44.5 Q45.5 42 48.5 44 M53 44 Q56 42 59 44.5" stroke="#5a3418" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <ellipse cx="48" cy="59" rx="3" ry="2.4" fill="#8a2a2a" />
      <g fill="#f7efe0">
        <circle cx="35" cy="34" r="1.6" />
        <circle cx="50" cy="27" r="1.6" />
        <circle cx="65" cy="34" r="1.6" />
      </g>
      {/* mano accanto alla bocca */}
      <path d="M72 90 Q74 72 62 64" stroke="#9c3a5a" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M56 60 Q58 52 65 55 Q70 60 65 67 Q59 68 56 60 Z" fill="#e6bd96" />
      {/* parole sussurrate */}
      <path d="M22 58 Q14 58 14 51 Q14 44 22 44 H30 Q36 45 35 51 Q35 57 30 58 L34 63 L25 58 Z" fill="#fff8e6" />
      <path d="M19 49 H30 M19 53 H26" stroke="#9c3a5a" strokeWidth="1.6" strokeLinecap="round" />
      {/* davanzale con i vasi */}
      <rect x="6" y="88" width="88" height="8" rx="1.5" fill="#8a5a36" />
      <path d="M10 96 H90 V112 H10 Z" fill="#5a3424" opacity=".6" />
      <path d="M14 80 H28 L26 90 H16 Z" fill="#b8502e" />
      <circle cx="16" cy="77" r="3.6" fill="#e0405a" />
      <circle cx="22" cy="74" r="3.8" fill="#f06a7e" />
      <circle cx="27" cy="78" r="3.2" fill="#e0405a" />
      <path d="M18 80 L15 84 M25 80 L28 84" stroke="#3f7a43" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

export function FantasmaScene() {
  return (
    <g>
      {/* luna e cimitero */}
      <circle cx="78" cy="22" r="13" fill="#eef2fb" opacity=".9" />
      <circle cx="74" cy="19" r="2.4" fill="#c9d1e3" />
      <circle cx="82" cy="26" r="3" fill="#c9d1e3" />
      <path d="M0 96 Q50 84 100 96 V112 H0 Z" fill="#0a131c" />
      <path d="M8 98 V80 Q8 72 16 72 Q24 72 24 80 V98 Z" fill="#33424f" />
      <path d="M16 77 V88 M12 81 H20" stroke="#1b2732" strokeWidth="2" />
      <path d="M80 100 V86 Q80 79 87 79 Q94 79 94 86 V100 Z" fill="#2b3945" />
      <path d="M2 104 L6 50 L2 40 M6 62 L14 52 M5 74 L-2 66" stroke="#0a131c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {/* alone */}
      <ellipse cx="50" cy="58" rx="36" ry="44" fill="#bfe9f2" opacity=".16" />
      {/* spettro */}
      <path
        d="M31 48 Q30 18 50 17 Q70 18 69 48 Q76 45 79 36 Q86 39 84 48 Q80 59 70 62 Q71 82 80 94 Q70 99 62 92 Q56 102 49 93 Q41 101 35 92 Q27 98 20 92 Q30 80 30 62 Q20 60 15 49 Q14 40 21 37 Q24 46 31 48 Z"
        fill="#e4f6fa"
        opacity=".93"
      />
      <path d="M38 66 Q37 82 40 90 M50 68 Q51 82 49 91 M61 66 Q62 80 63 90" stroke="#a9d3de" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* viso */}
      <ellipse cx="43" cy="41" rx="4.2" ry="5.6" fill="#122433" />
      <ellipse cx="57" cy="41" rx="4.2" ry="5.6" fill="#122433" />
      <circle cx="43.8" cy="42" r="1.5" fill="#8ff0ff" />
      <circle cx="57.8" cy="42" r="1.5" fill="#8ff0ff" />
      <ellipse cx="50" cy="55" rx="4.6" ry="6" fill="#122433" />
      {/* catena */}
      <g fill="none" stroke="#7d8c99" strokeWidth="1.8">
        <ellipse cx="23" cy="58" rx="2.4" ry="3.4" />
        <ellipse cx="24" cy="64" rx="2.4" ry="3.4" />
        <ellipse cx="25.5" cy="70" rx="2.4" ry="3.4" />
      </g>
      {/* nebbia */}
      <path d="M0 102 Q16 95 34 101 Q54 107 72 100 Q88 95 100 101 V112 H0 Z" fill="#9fc6d3" opacity=".3" />
    </g>
  );
}

export function CupidoScene() {
  return (
    <g>
      <g fill="#ffe3ea" opacity=".85">
        <path d="M14 22 q-5 -6 0 -8 q3 -1 4 2 q1 -3 4 -2 q5 2 0 8 l-4 4 Z" />
        <path d="M82 14 q-4 -5 0 -6.5 q2.5 -.8 3.3 1.6 q.8 -2.4 3.3 -1.6 q4 1.5 0 6.5 l-3.3 3.3 Z" />
        <circle cx="70" cy="28" r="1.2" />
        <circle cx="26" cy="40" r="1.2" />
      </g>
      <path d="M0 104 Q50 96 100 104 V112 H0 Z" fill="#4a1a30" />
      {/* ali */}
      <path d="M36 72 Q10 66 6 40 Q18 44 24 52 Q20 42 24 34 Q34 44 42 64 Z" fill="#fff4ec" />
      <path d="M64 72 Q90 66 94 40 Q82 44 76 52 Q80 42 76 34 Q66 44 58 64 Z" fill="#fff4ec" />
      <path d="M36 68 Q22 62 16 50 M64 68 Q78 62 84 50" stroke="#e3b8b8" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* tunica */}
      <path d="M28 112 L33 78 Q50 68 67 78 L72 112 Z" fill="#c23a5e" />
      <path d="M33 78 Q46 90 69 98 L70 104 Q46 98 32 86 Z" fill="#f3d9a0" />
      {/* viso */}
      <rect x="45" y="60" width="10" height="12" fill="#d9ad87" />
      <ellipse cx="50" cy="50" rx="12" ry="13.5" fill="#f0cfae" />
      <path d="M36 50 Q33 30 50 29 Q67 30 64 50 Q62 43 57 41 Q51 44 45 41 Q38 43 36 50 Z" fill="#c98a3c" />
      <g fill="#c98a3c">
        <circle cx="39" cy="37" r="4" />
        <circle cx="46" cy="32" r="4" />
        <circle cx="54" cy="32" r="4" />
        <circle cx="61" cy="37" r="4" />
      </g>
      <path d="M43.5 51 Q45.5 49 47.5 51 M52.5 51 Q54.5 49 56.5 51" stroke="#2a1a10" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <path d="M46 57.5 Q50 61 54 57.5" stroke="#a83a3a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="42.5" cy="55" r="2.2" fill="#e88a7a" opacity=".6" />
      <circle cx="57.5" cy="55" r="2.2" fill="#e88a7a" opacity=".6" />
      {/* arco e freccia */}
      <path d="M24 72 Q14 90 24 108" stroke="#e2b74f" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path d="M24 72 L58 90 L24 108" stroke="#fff4ec" strokeWidth=".9" fill="none" />
      <path d="M12 90 H60" stroke="#8a5a36" strokeWidth="2.2" />
      <path d="M12 90 q-6 -6 -1 -9 q4 -1 4 3 q2 -4 5 -1 q2 5 -8 7 Z M12 90 q-6 6 -1 9 q4 1 4 -3 q2 4 5 1 q2 -5 -8 -7 Z" fill="#ff5a7a" />
      <path d="M58 86 L66 90 L58 94 Z" fill="#fff4ec" />
      <path d="M66 82 Q70 88 60 91" stroke="#f0cfae" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <ellipse cx="59" cy="90.5" rx="4.6" ry="4" fill="#f0cfae" />
      <ellipse cx="21" cy="90" rx="4.4" ry="4.8" fill="#f0cfae" />
    </g>
  );
}

export function ScemoScene() {
  return (
    <g>
      {/* piazza in festa */}
      <path d="M0 12 Q50 26 100 10" stroke="#5a3418" strokeWidth="1.2" fill="none" />
      <path d="M8 14 l8 2 -5 8 Z M42 19 l9 0 -5 8 Z M78 15 l8 -2 -2 9 Z" fill="#d2452f" />
      <path d="M25 17.5 l8 1.2 -5 8 Z M60 18.5 l8 -1.2 -3 9 Z" fill="#3f8f7a" />
      <path d="M0 74 L14 62 L28 74 V112 H0 Z M74 74 L88 60 L102 74 V112 H74 Z" fill="#8a4b2c" opacity=".55" />
      <rect x="9" y="80" width="8" height="9" fill="#ffd27a" />
      <rect x="84" y="80" width="8" height="9" fill="#ffd27a" />
      <path d="M0 104 Q50 97 100 104 V112 H0 Z" fill="#6e3a22" />
      {/* costume a metà */}
      <path d="M24 112 L29 80 Q50 69 50 72 V112 Z" fill="#c23a2e" />
      <path d="M76 112 L71 80 Q50 69 50 72 V112 Z" fill="#e2b74f" />
      <path d="M30 78 L36 88 L43 78 L50 89 L57 78 L64 88 L70 78 Q50 66 30 78 Z" fill="#3f6f9e" />
      <circle cx="36" cy="89" r="2.2" fill="#ffd54a" />
      <circle cx="50" cy="90" r="2.2" fill="#ffd54a" />
      <circle cx="64" cy="89" r="2.2" fill="#ffd54a" />
      {/* viso */}
      <circle cx="50" cy="56" r="15" fill="#ecc9a6" />
      <circle cx="40.5" cy="60" r="3" fill="#e58f7a" opacity=".7" />
      <circle cx="59.5" cy="60" r="3" fill="#e58f7a" opacity=".7" />
      <circle cx="44" cy="54" r="3.6" fill="#fff" />
      <circle cx="56" cy="54" r="3.6" fill="#fff" />
      <circle cx="45.4" cy="54.8" r="1.6" fill="#2a1a10" />
      <circle cx="54.6" cy="54.8" r="1.6" fill="#2a1a10" />
      <path d="M41 62 Q50 72 59 62 Q50 65 41 62 Z" fill="#7a1f1f" />
      <rect x="47.4" y="63.4" width="4.6" height="3" fill="#fff" />
      {/* berretto a sonagli */}
      <path d="M34 50 Q32 34 20 38 Q18 24 34 24 Q44 26 48 38 L50 46 Z" fill="#c23a2e" />
      <path d="M66 50 Q68 34 80 38 Q82 24 66 24 Q56 26 52 38 L50 46 Z" fill="#e2b74f" />
      <path d="M40 34 Q44 16 50 10 Q56 16 60 34 Q56 46 50 46 Q44 46 40 34 Z" fill="#3f6f9e" />
      <path d="M33 48 Q50 38 67 48 L66 52 Q50 43 34 52 Z" fill="#2a4a6b" />
      <circle cx="19" cy="41" r="3.6" fill="#ffd54a" />
      <circle cx="81" cy="41" r="3.6" fill="#ffd54a" />
      <circle cx="50" cy="9" r="3.6" fill="#ffd54a" />
      {/* marotta */}
      <path d="M80 112 L84 82" stroke="#8a5a36" strokeWidth="3" strokeLinecap="round" />
      <circle cx="85" cy="76" r="6" fill="#ecc9a6" />
      <path d="M79 75 Q79 66 85 63 Q91 66 91 75 Q85 70 79 75 Z" fill="#c23a2e" />
      <circle cx="83" cy="77" r=".9" fill="#2a1a10" />
      <circle cx="87" cy="77" r=".9" fill="#2a1a10" />
      <ellipse cx="81.5" cy="98" rx="5" ry="4.4" fill="#ecc9a6" />
    </g>
  );
}

export function TruccavotiScene() {
  return (
    <g>
      {/* parete e ombra di lupo */}
      <path d="M58 70 L60 26 L66 38 Q74 32 82 38 L90 24 L94 70 Z" fill="#0c0a12" opacity=".7" />
      <path d="M67 46 l6 3 -6 2 Z M87 46 l-6 3 6 2 Z" fill="#c23a2e" />
      <path d="M8 40 V20 Q8 12 16 12 Q24 12 24 20 V40 Z" fill="#33304a" />
      <path d="M16 12 V40 M8 27 H24" stroke="#15131f" strokeWidth="1.6" />
      {/* mantello */}
      <path d="M16 112 L24 76 Q44 62 64 76 L72 112 Z" fill="#2a2433" />
      <path d="M44 72 L36 84 L44 104 L52 84 Z" fill="#6e1f2a" />
      {/* viso sotto il cappello */}
      <rect x="39" y="60" width="10" height="11" fill="#c79a74" />
      <ellipse cx="44" cy="51" rx="11.5" ry="13" fill="#dfb78f" />
      <path d="M32.5 50 Q36 44 55.5 47 L55 42 H33 Z" fill="#17131c" opacity=".55" />
      <path d="M38 51.5 L42.5 52.5 M50 51.5 L45.5 52.5" stroke="#2a1a10" strokeWidth="2" strokeLinecap="round" />
      <path d="M38 58.5 Q45 62.5 51 57" stroke="#6e2a1a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M41 63 L44 69 L47 63 Q44 65 41 63 Z" fill="#3a2412" />
      <ellipse cx="44" cy="42" rx="22" ry="4.6" fill="#17131c" />
      <path d="M32 42 L35 26 Q44 21 54 27 L56 42 Z" fill="#241d2e" />
      <path d="M32.6 37 L55.4 37 L56 41 L32 41 Z" fill="#8f2738" />
      {/* urna */}
      <path d="M50 84 H94 L91 112 H53 Z" fill="#8a5a36" />
      <path d="M47 79 H97 V85 H47 Z" fill="#a87043" />
      <rect x="62" y="80.8" width="20" height="2.4" rx="1" fill="#241208" />
      <path d="M62 95 H80 M76 91 L81 95 L76 99 M82 104 H64 M68 100 L63 104 L68 108" stroke="#f3d9a0" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* schede */}
      <path d="M64 62 L78 59 L81 77 L67 80 Z" fill="#fff4dc" />
      <path d="M68 69 l3 3 5 -7" stroke="#c23a2e" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 78 L36 82 L32 98 L18 94 Z" fill="#fff4dc" />
      <path d="M23 86 l8 4 M29 84.5 l-4 7" stroke="#2c6f7a" strokeWidth="2" strokeLinecap="round" />
      <path d="M60 82 Q64 78 66 72" stroke="#2a2433" strokeWidth="8" fill="none" strokeLinecap="round" />
      <ellipse cx="66.5" cy="70.5" rx="4.6" ry="4" fill="#dfb78f" />
      <ellipse cx="33" cy="94" rx="5" ry="4.2" fill="#dfb78f" />
    </g>
  );
}
