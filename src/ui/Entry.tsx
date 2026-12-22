import type { ReactNode } from 'react';
import type { Role } from '../logic';
import { RoleCard, RoleScene } from './art/RoleCard';

/** Pagina d'ingresso, uguale per scelta iniziale, gioco online e assistente: carte e titolo, poi il riquadro. */
export function Entry({
  title,
  text,
  cards = ['veggente', 'lupo', 'tenente'],
  children,
}: {
  title: string;
  text: string;
  cards?: [Role, Role, Role];
  children: ReactNode;
}) {
  return (
    <div className="screen online-home">
      <div className="online-hero">
        <div className="hero-phone">
          <RoleScene role={cards[1]} width={120} />
        </div>
        <div className="hero-fan" aria-hidden="true">
          <RoleCard role={cards[0]} width={210} />
          <RoleCard role={cards[1]} width={230} />
          <RoleCard role={cards[2]} width={210} />
        </div>
        <h1 className="title">{title}</h1>
        <p className="muted">{text}</p>
      </div>
      <div className="home-form">{children}</div>
    </div>
  );
}
