import type { ReactNode } from 'react';
import { useGsapScene, type SceneKind } from '../hooks/useGsapScene';

type ScrollSceneProps = {
  id: string;
  kind: SceneKind;
  className?: string;
  children: ReactNode;
  labelledBy?: string;
  /** The whole scene is dark: the header and the catalogue pill take white ink over it. */
  dark?: boolean;
};

/** A section in normal flow holding one sticky frame (scenes.css). The frame holds the scene's world. */
export function ScrollScene({ id, kind, className = '', children, labelledBy, dark }: ScrollSceneProps) {
  const sectionRef = useGsapScene(kind);

  return (
    <section
      id={id}
      ref={sectionRef}
      className={`scroll-scene ${className}`.trim()}
      data-scene={kind}
      aria-labelledby={labelledBy}
    >
      {dark && <div className="scroll-scene__dark" data-dark-surface data-header-support="1" aria-hidden="true" />}
      <div className="scroll-scene__frame" data-scene-frame>
        <div className="scroll-scene__world" data-scene-world>{children}</div>
      </div>
    </section>
  );
}
