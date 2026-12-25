import { forwardRef } from 'react'
import { EXTENT } from '../../game/fetch/board.js'
import sprites from '../../data/gameSprites.json'
import { LANDING, petalPath } from '../../game/fetch/field.js'

const KORA_FRAMES = ['kora-idle-1', 'kora-run-1', 'kora-run-2', 'kora-run-3', 'kora-catch-1']

// One of Colin's drawings, with its anchor point at the group's origin
function Sprite({ slug, className, ...rest }) {
  const { w, h, ax, ay } = sprites[slug]
  return <image href={`${import.meta.env.BASE_URL}images/game/${slug}.png`} x={-ax} y={-ay} width={w} height={h} className={className} {...rest} />
}

const READY = petalPath()

// Everything over the paint. The catch bursts, the shadows, their outlines and
// the dotted guide are drawn by code rather than by hand.
//   next spot     a small dashed outline
//   current spot  a full-size outline, with the shadow growing inside it
//   reached       the outline opens into petals: she'll make this catch
const FetchField = forwardRef(function FetchField(
  { target, upcoming, reached, discs, bursts, landed, firing, koraClass, shadowRef, guideRef, tipRef, guided, art, artShown, machine, machineHidden },
  koraRef,
) {
  return (
    <svg className="fetch-layer fetch-field" viewBox={`${EXTENT.x} ${EXTENT.y} ${EXTENT.w} ${EXTENT.h}`} aria-hidden="true" data-testid="fetch-field">
      {guided && (
        <>
          <path ref={guideRef} className="fetch-guide" data-testid="fetch-guide" />
          <ellipse ref={tipRef} className="fetch-guide-tip" data-testid="fetch-guide-tip" rx="9" ry="9" />
        </>
      )}
      {upcoming && <ellipse className="fetch-shadow is-next" data-testid="fetch-next" cx={upcoming.x} cy={upcoming.y} rx="13" ry="5.5" />}
      {target &&
        (reached ? (
          <path className="fetch-ring is-ready" data-testid="fetch-ready" d={READY} transform={`translate(${target.x} ${target.y})`} />
        ) : (
          <ellipse className="fetch-ring" data-testid="fetch-ring" cx={target.x} cy={target.y} rx={LANDING.rx} ry={LANDING.ry} />
        ))}
      {target && (
        <ellipse ref={shadowRef} className={'fetch-shadow' + (reached ? ' is-reached' : '')} data-testid="fetch-target" cx={target.x} cy={target.y} rx="7" ry="3" />
      )}

      {bursts.map(({ id, position }) => (
        <g key={id} transform={`translate(${position.x} ${position.y})`}>
          <path className="fetch-burst" data-testid="fetch-burst" d="M0-34V-18M0 34V18M-34 0H-18M34 0H18M-24-24L-13-13M24 24L13 13M24-24L13-13M-24 24L-13 13" />
        </g>
      ))}

      {landed.map(({ id, position }) => (
        <g key={id} transform={`translate(${position.x} ${position.y})`} data-testid="fetch-landed">
          <Sprite slug="frisbee-landed" />
        </g>
      ))}

      {!machineHidden && <g className={'fetch-machine-group' + (firing ? ' is-firing' : '')} transform={`translate(${machine.x} ${machine.y})`} data-testid="fetch-machine">
        <Sprite slug="machine" className="fetch-machine" />
      </g>}

      {art && (
        <image
          href={art.href}
          x={art.x}
          y={art.y}
          width={art.w}
          height={art.h}
          className={'fetch-art' + (artShown ? ' is-shown' : '')}
          data-testid="fetch-art"
        />
      )}

      {discs.map((disc) => (
        <g key={disc.id} data-disc={disc.id}>
          <Sprite slug={disc.frame} data-testid="fetch-disc" />
        </g>
      ))}

      <g ref={koraRef} className={'fetch-kora ' + koraClass} data-testid="fetch-kora">
        <g className="fetch-kora-inner">
          {KORA_FRAMES.map((slug) => (
            <Sprite key={slug} slug={slug} data-frame={slug} className={slug === 'kora-idle-1' ? 'is-current' : undefined} />
          ))}
        </g>
      </g>
    </svg>
  )
})
export default FetchField
