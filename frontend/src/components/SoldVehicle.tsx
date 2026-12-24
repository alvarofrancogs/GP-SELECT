import { useState } from 'react';
import { Link, useViewTransitionState } from 'react-router-dom';
import { useLanguage } from '../i18n/useLanguage';
import { formatKm } from '../lib/vehicleFormat';
import { openVehicle, preloadVehicle, stopWhenRemoved } from '../lib/vehiclePreload';
import { useTravel } from '../lib/catalogueReturn';
import { CarName } from './VehicleSpecs';
import type { VehicleSummary } from '../types/vehicle';

export function SoldVehicle({ vehicle }: { vehicle: VehicleSummary }) {
  const { copy, locale, href } = useLanguage();
  const [failed, setFailed] = useState(false);
  const image = failed ? undefined : vehicle.images?.[0];
  const facts = [vehicle.firstRegistrationYear, formatKm(vehicle.mileageKm, locale)].filter((value) => value !== null).join(' · ');

  const to = href(`/vehiculos/${encodeURIComponent(vehicle.slug)}`);
  const travelling = useViewTransitionState(to);
  const travel = useTravel(to, { fromCatalogue: true });
  const intent = () => { void preloadVehicle(vehicle.slug); };

  return <Link className="sold-vehicle" to={to} state={{ fromCatalogue: true }}
    data-vehicle={vehicle.slug} onPointerEnter={intent} onFocus={intent} onTouchStart={intent}
    onClick={(event) => { openVehicle(vehicle.slug); travel(event); }}>
    <div className="sold-vehicle__media">
      {/* The heading already names the car inside this link: a fallback alt would only repeat it. */}
      {image ? <img ref={stopWhenRemoved} src={image.src} alt={image.temporary ? '' : image.alt ?? ''}
        style={{ objectFit: image.fit, viewTransitionName: travelling ? 'vehicle-photo' : undefined }} width={image.width ?? 1200} height={image.height ?? 900}
        decoding={travelling ? 'sync' : 'async'} onError={() => setFailed(true)} />
        : <span className="sold-vehicle__empty type-ui" aria-hidden="true">{copy.vehicles.noImage}</span>}
    </div>
    <div className="sold-vehicle__identity">
      <h3 className="type-heading"><CarName make={vehicle.make} model={vehicle.model} /></h3>
      {vehicle.variant ? <p className="sold-vehicle__variant type-body">{vehicle.variant}</p> : null}
      {facts ? <p className="sold-vehicle__facts type-ui type-numeric">{facts}</p> : null}
    </div>
    <span className="sold-vehicle__status type-ui">{copy.vehicles.sold}</span>{' '}
    <span className="sold-vehicle__link editorial-link type-ui">{copy.vehicles.view}<span aria-hidden="true">→</span></span>
  </Link>;
}
