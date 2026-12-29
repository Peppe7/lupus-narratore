/** Un elenco corto si legge di fila; uno lungo si apre, così i pulsanti che seguono restano a portata di mano. */
const FEW = 5;

/** `names` dentro una frase: «Ada, Ugo e Ida», oppure «29 persone» con l'elenco da aprire sotto (NameList). */
export const namesOrCount = (names: string[], list: (names: string[]) => string) => (names.length > FEW ? `${names.length} persone` : list(names));

export function NameList({ names, label }: { names: string[]; label: string }) {
  if (names.length <= FEW) return null;
  return (
    <details className="name-list">
      <summary>{label}</summary>
      <ul>
        {names.map((name, i) => (
          <li key={i}>{name}</li>
        ))}
      </ul>
    </details>
  );
}
