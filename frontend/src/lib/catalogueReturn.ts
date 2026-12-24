import { useContext, type MouseEvent } from 'react';
import { UNSAFE_DataRouterContext } from 'react-router-dom';

/** Where the visitor left the catalogue for a vehicle page (filters, scroll and revealed batch), so the way back
    lands on the same card. Kept in memory on purpose: a reload starts the catalogue at the top. */
export interface CatalogueReturn {
  search: string;
  scrollY: number;
  count: number;
  /** The phone's filter panel: closed again, the same scroll would land above the card. */
  filtersOpen?: boolean;
}

let point: CatalogueReturn | null = null;

export function rememberCatalogue(next: CatalogueReturn): void {
  point = next;
}

export function catalogueReturn(): CatalogueReturn | null {
  return point;
}

/** Click handler for the links between catalogue and vehicle page: the car's photo travels with a View Transition,
    unless motion is reduced. `<Link viewTransition>` cannot do it here: under the app's descendant <Routes> the
    router's navigator forwards only state and scroll, so the data router is asked directly (going back is then
    transitioned by the router itself). */
export function useTravel(to: string, state?: unknown) {
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  return (event: MouseEvent) => {
    if (!router || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    event.preventDefault();
    void router.navigate(to, { state, viewTransition: true });
  };
}
