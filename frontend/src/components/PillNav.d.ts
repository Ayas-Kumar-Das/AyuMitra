// Typed integration for the React Bits JavaScript navigation component.
import type { ComponentProps, ComponentType, ReactNode } from 'react';
type Item = {
  label: string;
  href?: string;
  ariaLabel?: string;
  staticHover?: boolean;
  icon?: ReactNode;
};
export default function PillNav(props: {
  logo?: null;
  className: string;
  ariaLabel: string;
  theme: 'light';
  layout: 'joined';
  surface: 'glass';
  collapse: 'never';
  itemStyle: 'pill';
  hoverEffect: 'fill';
  indicator: 'dot';
  activeHref: string;
  linkComponent: ComponentType<ComponentProps<'a'> & { href: string }>;
  items: Item[];
  onItemClick: (item: Item) => void;
}): ReactNode;
