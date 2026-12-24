import { sceneAssets } from '../assets/sceneAssets';
import { AssetSlot } from '../components/AssetSlot';
import { useCarHandoffScene } from '../hooks/useCarHandoffScene';
import { useDeferredHomeMedia } from '../hooks/useDeferredHomeMedia';
import { useLanguage } from '../i18n/useLanguage';
import '../styles/car-handoff.css';

type HandoffState = { left: string; right: string; description: string; fact: string };
// Each state places its lettering differently: around the car, stacked in one lane, or stacked in the other.
type Layout = 'split' | 'left' | 'right';

function HandoffText({ state, name, layout, titleId }: { state: HandoffState; name: string; layout: Layout; titleId?: string }) {
  const Heading = titleId ? 'h2' : 'h3';
  return (
    <div className="car-handoff__text" data-text={name} data-layout={layout}>
      {/* Same classes as the hero headline: one type recipe, sizes fitted per word. */}
      <Heading id={titleId} className="scene-title hero-title" data-headline>
        <span data-word><span data-line>{state.left}</span></span>{' '}
        <span data-word><span data-line>{state.right}</span></span>
      </Heading>
      {/* The fact sits inside the animated line, so it enters and leaves with its description. */}
      <p className="scene-description hero-description" data-line>
        {state.description}
        <span className="car-handoff__fact">{state.fact}</span>
      </p>
    </div>
  );
}

/** The BMW seen from above drives in and parks; a soft curtain turns it into its mechanical cutaway
    while the weather closes in, then the scene leaves with the page. */
export function CarHandoffScene() {
  const { copy, locale } = useLanguage();
  const text = copy.carHandoff;
  const { sectionRef, stageRef } = useCarHandoffScene(locale);
  const mediaReady = useDeferredHomeMedia(sectionRef);
  const [stateA, stateB, stateC] = text.states;

  return (
    <section id="coches" ref={sectionRef} className="car-handoff" aria-labelledby="car-handoff-title">
      <div className="car-handoff__frame" data-scene-frame>
        {/* What lands as the frame sticks: the sky and, above it, the way down into it from Process's dark. */}
        <div className="car-handoff__camera" data-camera>
          <div className="car-handoff__dawn" aria-hidden="true">
            <div className="car-handoff__dawn-plates">
              <div className="car-handoff__dawn-sky">
                <AssetSlot asset={sceneAssets.handoffBright} label="" background priority="low" load={mediaReady} />
              </div>
            </div>
            <div className="car-handoff__dawn-night" />
            <div className="car-handoff__dawn-dark" data-dark-surface data-header-support="0.2" />
          </div>
          <div ref={stageRef} className="car-handoff__stage">
            <div className="car-handoff__panel" data-handoff-tone="light">
              <div className="car-handoff__world" data-handoff-world>
                <AssetSlot asset={sceneAssets.handoffBright} label={copy.common.backgroundAsset} background priority="low" load={mediaReady} />
                <div className="car-handoff__overcast" data-handoff-overcast>
                  <AssetSlot asset={sceneAssets.handoffOvercast} label={copy.common.backgroundAsset} background priority="low" load={mediaReady} />
                  {/* The same sky mirrored below itself: what the camera uncovers as it takes off at the end. */}
                  <div className="car-handoff__onward" data-handoff-onward aria-hidden="true">
                    <div><AssetSlot asset={sceneAssets.handoffOvercast} label="" background priority="low" load={mediaReady} /></div>
                  </div>
                </div>
              </div>
              {/* The first headline sits under the car, so the car drives over it. */}
              <HandoffText state={stateA} name="a" layout="split" titleId="car-handoff-title" />
              {/* One car, two views on the same footprint: the cutaway waits under the photograph,
                  and a soft curtain lifts the photograph off from tail to nose. */}
              <div className="car-handoff__car" data-car>
                <div className="car-handoff__layer">
                  <AssetSlot asset={sceneAssets.carCutaway} responsiveScale={1.3} label={text.carCutaway} priority="low" load={mediaReady} />
                </div>
                <div className="car-handoff__layer car-handoff__photo" data-car-photo>
                  <AssetSlot asset={sceneAssets.carA} responsiveScale={1.3} label={text.carA} priority="low" load={mediaReady} />
                </div>
              </div>
            </div>
            <div className="car-handoff__panel" data-handoff-tone="light">
              <div className="car-handoff__world car-handoff__world--static" aria-hidden="true">
                <AssetSlot asset={sceneAssets.handoffBright} label="" background priority="low" load={mediaReady} />
              </div>
              <div className="car-handoff__car car-handoff__car--static" aria-hidden="true">
                <div className="car-handoff__layer">
                  <AssetSlot asset={sceneAssets.carA} responsiveScale={1.3} label="" priority="low" load={mediaReady} />
                </div>
              </div>
              <HandoffText state={stateB} name="b" layout="left" />
            </div>
            <div className="car-handoff__panel car-handoff__panel--overcast" data-handoff-tone="dark">
              <div className="car-handoff__world car-handoff__world--static" aria-hidden="true">
                <AssetSlot asset={sceneAssets.handoffOvercast} label={copy.common.backgroundAsset} background priority="low" load={mediaReady} />
              </div>
              <div className="car-handoff__car car-handoff__car--static" aria-hidden="true">
                <div className="car-handoff__layer">
                  <AssetSlot asset={sceneAssets.carCutaway} responsiveScale={1.3} label="" priority="low" load={mediaReady} />
                </div>
              </div>
              <div className="car-handoff__contrast" data-handoff-contrast aria-hidden="true" />
              <p className="car-handoff__interlude" data-text="interlude"><span data-line>{text.interlude}</span></p>
              <HandoffText state={stateC} name="c" layout="right" />
            </div>
            {/* One light over world and cars, so the weather changes the car too. */}
            <div className="car-handoff__grade" data-handoff-grade aria-hidden="true" />
            {/* Above the frame (under the clock on iPhone) the dawn shows. Once the weather turns, this copy of the
                sky, mirrored as in the dawn and under the same lights, covers it there. */}
            <div className="car-handoff__above" data-handoff-above aria-hidden="true">
              <div className="car-handoff__dawn-sky">
                <AssetSlot asset={sceneAssets.handoffBright} label="" background priority="low" load={mediaReady} />
              </div>
              <div className="car-handoff__dawn-sky" data-handoff-overcast>
                <AssetSlot asset={sceneAssets.handoffOvercast} label="" background priority="low" load={mediaReady} />
              </div>
              <div className="car-handoff__grade" data-handoff-grade />
              <div className="car-handoff__contrast" data-handoff-contrast />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
