import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { notePhotoSize, photoSize, useDecodedPhoto } from '../lib/vehiclePreload';

/** A 4:3 box with, inside, a frame of exactly the photo's shape. `shared`: the frame is what travels between the
    catalogue card and the vehicle page. */
export function PhotoFrame({ size, shared, children }: { size?: { width: number; height: number }; shared?: boolean; children: ReactNode }) {
  return <span className="vehicle-photo" style={size ? { '--photo-ratio': size.width / size.height } as CSSProperties : undefined}>
    <span className="vehicle-photo__frame" style={shared ? { viewTransitionName: 'vehicle-photo' } : undefined}>{children}</span>
  </span>;
}

/** One photo of a car, whole: the card-size copy at once, and the full-size one over it only once it can be painted
    in one go (never a half-drawn JPEG). `load` says when the full one may be asked for. */
export function VehiclePhoto({ small, full, alt, load = true, priority = 'auto', shared, onError }: {
  small: string; full?: string; alt: string; load?: boolean; priority?: 'high' | 'low' | 'auto'; shared?: boolean;
  /** Neither copy can be shown. */
  onError?: () => void;
}) {
  const { ready, fade, failed } = useDecodedPhoto(load ? full : undefined, priority);
  const [size, setSize] = useState(() => photoSize(small));
  // A small copy that was not there when it was put on screen fades in; one already there is just there.
  const [state, setState] = useState<'here' | 'waiting' | 'arrived' | 'broken'>('here');
  const image = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const element = image.current!;
    if (!element.complete) setState('waiting');
    else setSize((known) => notePhotoSize(element) ?? known);
  }, []);
  const broken = state === 'broken';
  useEffect(() => { if (broken && (!full || failed)) onError?.(); }, [broken, full, failed, onError]);
  return <PhotoFrame size={size} shared={shared}>
    {broken ? null : <img ref={image} className={state === 'waiting' ? 'is-waiting' : state === 'arrived' ? 'is-fading' : undefined}
      src={small} alt={alt} {...size} fetchPriority={priority} decoding={priority === 'high' ? 'sync' : 'async'}
      onLoad={(event) => { setSize(notePhotoSize(event.currentTarget) ?? size); setState((was) => was === 'waiting' ? 'arrived' : was); }}
      onError={() => setState('broken')} />}
    {ready ? <img className={`vehicle-photo__full${fade ? ' is-fading' : ''}`} src={full} alt={broken ? alt : ''} aria-hidden={broken ? undefined : true}
      {...size} decoding="sync" onLoad={(event) => setSize(notePhotoSize(event.currentTarget) ?? size)} /> : null}
  </PhotoFrame>;
}
