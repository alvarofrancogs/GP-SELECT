import { useState } from 'react';
import { Link, useViewTransitionState } from 'react-router-dom';
import type { VehicleSummary } from '../types/vehicle';
import { useLanguage } from '../i18n/useLanguage';
import { formatKm, formatPower, formatPrice, translateValue } from '../lib/vehicleFormat';
import { usePreviewVideo } from '../hooks/usePreviewVideo';
import { openVehicle, preloadVehicle, stopWhenRemoved } from '../lib/vehiclePreload';
import { useTravel } from '../lib/catalogueReturn';
import { CarName } from './VehicleSpecs';

/** `state` travels with the link (the catalogue marks its own cards so the vehicle page can lead back to it). */
export function VehicleCard({ vehicle, state, headingLevel = 2, priority = false }: { vehicle: VehicleSummary; state?: unknown; headingLevel?: 2 | 3; priority?: boolean }) {
  const { copy, locale, href } = useLanguage();
  const text = copy.vehicles;
  const [failed, setFailed] = useState(false);
  const sold = vehicle.availability === 'sold';
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const { videoRef, active, bind } = usePreviewVideo(sold ? null : vehicle.video);
  const image = failed ? undefined : vehicle.images?.[0];
  const name = `${vehicle.make} ${vehicle.model}`;
  const translate = (value: string | null) => translateValue(text.values, value);
  const facts = [vehicle.firstRegistrationYear, formatKm(vehicle.mileageKm, locale)].filter((v) => v !== null).join(' · ');
  const mechanical = [formatPower(vehicle.powerHp, locale), translate(vehicle.fuelType), translate(vehicle.transmission)].filter(Boolean).join(' · ');
  const to = href(`/vehiculos/${encodeURIComponent(vehicle.slug)}`);
  // Only the card being travelled to or from shares its photo with the vehicle page.
  const travelling = useViewTransitionState(to);
  const travel = useTravel(to, state);
  // Pointing at a car is asking for it: its data and first full photo jump the preload queue.
  const intent = () => { void preloadVehicle(vehicle.slug); };
  return (
    <Link className={`vehicle-card${sold ? ' vehicle-card--sold' : ''}`} to={to} state={state}
      data-vehicle={vehicle.slug} {...bind} onPointerEnter={(event) => { bind.onPointerEnter(event); intent(); }}
      onFocus={() => { bind.onFocus(); intent(); }} onTouchStart={intent}
      onClick={(event) => { openVehicle(vehicle.slug); travel(event); }}>
      <figure className="vehicle-card__media editorial-media">
        {image ? <img ref={stopWhenRemoved} src={image.src} alt={image.temporary ? '' : image.alt ?? name}
          style={{ objectFit: image.fit, viewTransitionName: travelling ? 'vehicle-photo' : undefined }} data-fit={image.fit}
          width={image.width ?? 1200} height={image.height ?? 900} fetchPriority={priority ? 'high' : 'auto'}
          decoding={travelling ? 'sync' : 'async'} onError={() => setFailed(true)} /> : <div className="vehicle-media-empty type-ui">{text.noImage}</div>}
        {!sold && vehicle.video ? <video ref={videoRef} className={`vehicle-card__video${active ? ' is-active' : ''}`}
          style={{ objectFit: vehicle.images?.[0]?.fit }} data-fit={vehicle.images?.[0]?.fit}
          aria-hidden="true" muted playsInline preload="none" tabIndex={-1} disablePictureInPicture /> : null}
        {image?.temporary ? <figcaption className="type-ui">{name}<span>{copy.common.temporaryAsset}</span></figcaption> : null}
        {sold ? <span className="vehicle-card__badge type-ui">{text.sold}</span> : null}
      </figure>
      <div className="vehicle-card__identity">
        <Heading className="type-heading"><CarName make={vehicle.make} model={vehicle.model} /></Heading>
        {vehicle.variant ? <p className="vehicle-card__variant type-fine">{vehicle.variant}</p> : null}
      </div>
      <div className="vehicle-card__facts type-ui type-numeric">
        {facts ? <p>{facts}</p> : null}
        {mechanical ? <p>{mechanical}</p> : null}
      </div>
      <div className="vehicle-card__pricing" aria-hidden={sold ? true : undefined}>
        {!sold ? <p className="vehicle-card__price type-ui type-numeric">{formatPrice(vehicle.priceEur, locale, text.onRequest)}</p> : null}
        {vehicle.availability === 'coming-soon' || vehicle.availability === 'reserved' ? <p className="vehicle-card__availability type-ui">{vehicle.availability === 'reserved' ? text.reserved : text.comingSoon}</p> : null}
      </div>
      <span className="vehicle-card__link editorial-link type-ui">{text.view}<span aria-hidden="true">→</span></span>
    </Link>
  );
}
