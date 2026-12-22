// The main screen's controls as the integration tests drive them (components/language/, components/FloorSwitch.tsx).
import { fireEvent, screen, within } from '@testing-library/react';

/** The button of the language that is not shown now, in the one language switch on the page. */
export const otherLanguage = (): HTMLElement => document.querySelector<HTMLElement>('[data-testid="language-switch"] button[aria-pressed="false"]')!;
/** Press a floor in the map's floor switch. */
export const chooseFloor = (id: string) => fireEvent.click(within(screen.getByTestId('floor-switch')).getByTestId(`floor-${id}`));
/** The floor the map's floor switch shows as chosen. */
export const shownFloor = () => screen.getByTestId('floor-switch').querySelector('[aria-pressed="true"]')!.getAttribute('data-testid')!.replace('floor-', '');
/** Open the search panel on its places (it stays on them when it is open already). */
export const openPlaces = () => fireEvent.click(screen.getByTestId('search-open'));
/** Open route planning from the panel's "Start: … · Change" line. */
export const openPlanning = () => { openPlaces(); fireEvent.click(screen.getByTestId('start-change')); };
