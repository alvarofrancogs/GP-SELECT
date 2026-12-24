import { sceneAssets } from '../assets/sceneAssets';
import { AssetSlot } from '../components/AssetSlot';
import { ScrollScene } from '../components/ScrollScene';
import { useLanguage } from '../i18n/useLanguage';

export function HeroScene() {
  const { copy } = useLanguage();

  return (
    <ScrollScene id="hero" kind="hero" className="hero-scene" labelledBy="hero-title">
      {/* The first view: a screen tall, everything on it measured against its own box. */}
      <div className="hero-stage" data-scene-stage>
        <div className="hero-wall" aria-hidden="true">
          <div className="hero-wall__above">
            <AssetSlot asset={sceneAssets.heroBackground} label="" background priority="high" />
          </div>
          <AssetSlot asset={sceneAssets.heroBackground} label={copy.common.backgroundAsset} background priority="high" />
        </div>
        <div className="hero-floor" aria-hidden="true">
          <AssetSlot asset={sceneAssets.heroFloor} label="" background priority="high" />
          {/* The same photograph, mirrored: the floor carries on under the first view without an edge. */}
          <div className="hero-floor__onward">
            <AssetSlot asset={sceneAssets.heroFloor} label="" background priority="high" />
          </div>
        </div>
        <h1 id="hero-title" className="scene-title hero-title">
          {/* The space keeps the words apart in the heading's text (search engines, screen readers); flex hides it. */}
          <span data-scene-title>{copy.hero.left}</span>{' '}
          <span data-scene-title>{copy.hero.right}</span>
        </h1>
        <p className="scene-description hero-description" data-scene-ui>{copy.hero.description}</p>
        <div className="hero-media" data-scene-media>
          <div className="hero-contact-shadow" aria-hidden="true">
            <AssetSlot asset={sceneAssets.heroShadow} label="" priority="high" />
          </div>
          <AssetSlot asset={sceneAssets.heroCar} label={copy.common.heroAsset} priority="high" />
          <div className="hero-wheel hero-wheel--front" aria-hidden="true">
            <div className="hero-wheel__rotor" data-hero-wheel>
              <AssetSlot asset={sceneAssets.heroWheel} label="" priority="high" />
            </div>
          </div>
          <div className="hero-wheel hero-wheel--rear" aria-hidden="true">
            <div className="hero-wheel__rotor" data-hero-wheel>
              <AssetSlot asset={sceneAssets.heroWheel} label="" priority="high" />
            </div>
          </div>
        </div>
      </div>
      {/* The floor runs on below the first view and falls into Process's dark: the camera's way out. */}
      <div className="hero-descent" aria-hidden="true">
        <div className="hero-descent__dark" data-dark-surface />
      </div>
      <div className="scene-handoff hero-handoff" data-scene-handoff aria-hidden="true" />
    </ScrollScene>
  );
}
