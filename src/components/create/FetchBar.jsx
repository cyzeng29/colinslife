import { create as copy } from '../../data/content.js'

const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

// Under the field, in two rows. On top, one line saying what to do now (or how
// it went). Below it: the song and how far through it is, the controls, and the
// count of catches. `clock` is { now, total } in seconds and `tally` is
// { caught, total }; either is left out when there's nothing to show.
// The line's fill follows --played on the element at `progressRef`, set as the
// song moves, and a frisbee rides its end.
export default function FetchBar({ title, clock, progressRef, prompt, tally, finished, children }) {
  return (
    <div className={'fetch-bar' + (finished ? ' is-finished' : '')}>
      <p className="fetch-prompt" role="status">
        {prompt}
      </p>
      <div className="fetch-now">
        <p className="fetch-heading">
          <span className="fetch-title">{title}</span>
          {clock && (
            <span className="fetch-time" aria-hidden="true">
              {minutes(clock.now)} / {minutes(clock.total)}
            </span>
          )}
        </p>
        {clock && (
          <div
            ref={progressRef}
            className="fetch-progress"
            role="progressbar"
            aria-label={copy.progress}
            aria-valuemin={0}
            aria-valuemax={clock.total}
            aria-valuenow={clock.now}
            aria-valuetext={`${minutes(clock.now)} of ${minutes(clock.total)}`}
          >
            <span className="fetch-progress-line" />
            <img className="fetch-progress-disc" src={`${import.meta.env.BASE_URL}images/game/frisbee.png`} alt="" />
          </div>
        )}
      </div>
      <div className="fetch-actions">{children}</div>
      <p className="fetch-tally" aria-hidden="true">
        {tally && (
          <>
            <span className="fetch-count" data-testid="fetch-count">
              <strong>{tally.caught}</strong> / {tally.total}
            </span>
            <span className="fetch-count-label">{copy.caught}</span>
          </>
        )}
      </p>
    </div>
  )
}
