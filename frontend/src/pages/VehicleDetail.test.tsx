import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { es } from '../i18n/es';
import { VehicleDetail } from './VehicleDetail';
import { cachedVehicle, getVehicle, isStale, listedVehicle } from '../services/vehicles';
import type { VehicleDetail as Vehicle } from '../types/vehicle';

vi.mock('../services/vehicles', async (importOriginal) => ({
  ...await importOriginal<typeof import('../services/vehicles')>(),
  getVehicle: vi.fn(), listedVehicle: vi.fn(), cachedVehicle: vi.fn(), isStale: vi.fn(),
}));

const photo = { src: '/card.jpg', smallSrc: '/card.jpg', fit: 'cover' as const, alt: null, temporary: false, width: null, height: null };
const listed: Vehicle = {
  slug: 'bmw-m4', make: 'BMW', model: 'M4', variant: null, firstRegistrationYear: 2023, firstRegistrationMonth: null,
  mileageKm: 12500, priceEur: 86900, powerHp: 510, fuelType: 'Gasolina', transmission: 'Automático', bodyType: 'Coupé',
  availability: 'available', images: [photo], video: null, drivetrain: null, exteriorColour: null, interiorColour: null,
  provenance: null, description: null, history: null, equipment: null, customSpecifications: null,
};

const open = () => render(<RouterProvider router={createMemoryRouter([
  { path: '/vehiculos/:slug', element: <LanguageProvider><VehicleDetail slug="bmw-m4" /></LanguageProvider> },
], { initialEntries: ['/vehiculos/bmw-m4'] })} />);
const price = () => document.querySelector('.vehicle-detail__price')?.textContent;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  vi.mocked(listedVehicle).mockReturnValue(listed);
  vi.mocked(getVehicle).mockReset();
  vi.mocked(cachedVehicle).mockReturnValue(null);
  vi.mocked(isStale).mockReturnValue(false);
});
afterEach(cleanup);

describe('opening a car from the list', () => {
  it('shows what the list knows at once, then fills in the rest', async () => {
    let answer!: (vehicle: Vehicle) => void;
    vi.mocked(getVehicle).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    open();
    expect(price()).toContain('86.900');
    expect(document.querySelector('.vehicle-gallery__slide img')!.getAttribute('src')).toBe('/card.jpg');
    expect(screen.queryByText(es.vehicles.detailLoading)).toBeNull();
    expect(document.querySelector('.vehicle-detail__body--pending')).not.toBeNull();
    const gallery = document.querySelector('.vehicle-gallery__slide');
    answer({ ...listed, images: [{ ...photo, src: '/full.jpg' }], description: 'Revisado en origen.' });
    expect(await screen.findByText('Revisado en origen.')).toBeTruthy();
    expect(document.querySelector('.vehicle-gallery__slide')).toBe(gallery);
    expect(document.querySelector('.vehicle-detail__body--pending')).toBeNull();
  });

  it('keeps the summary and offers a retry when the detail fails', async () => {
    vi.mocked(getVehicle).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ...listed, description: 'Revisado en origen.' });
    open();
    expect((await screen.findByRole('alert')).textContent).toContain(es.vehicles.detailError);
    expect(price()).toContain('86.900');
    fireEvent.click(screen.getByRole('button', { name: es.vehicles.retry }));
    expect(await screen.findByText('Revisado en origen.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([[false, 0], [true, 1]])('asks again for a car seen before, and warns only about old data (stale: %s)', async (stale, alerts) => {
    vi.mocked(cachedVehicle).mockReturnValue({ ...listed, description: 'De antes.' });
    vi.mocked(isStale).mockReturnValue(stale);
    vi.mocked(getVehicle).mockRejectedValue(new Error('offline'));
    await act(async () => { open(); });
    expect(getVehicle).toHaveBeenCalledTimes(1);
    expect(screen.getByText('De antes.')).toBeTruthy();
    expect(screen.queryAllByRole('alert')).toHaveLength(alerts);
  });

  it('says so when the car is gone', async () => {
    vi.mocked(getVehicle).mockResolvedValue(null);
    open();
    expect(await screen.findByRole('heading', { name: es.vehicles.notFound })).toBeTruthy();
  });

  it('labels a cold load as one vehicle', () => {
    vi.mocked(listedVehicle).mockReturnValue(null);
    vi.mocked(getVehicle).mockReturnValue(new Promise(() => {}));
    open();
    expect(screen.getByRole('status').textContent).toBe(es.vehicles.detailLoading);
  });
});
