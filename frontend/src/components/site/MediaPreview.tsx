import { useEffect, useRef, useState } from 'react';

export interface MediaPreviewProps {
  videoSrc: string;
  posterSrc: string;
  alt: string;
  autoPlay?: boolean;
  durationLabel?: string;
  className?: string;
  showReplay?: boolean;
}

export function MediaPreview({
  videoSrc,
  posterSrc,
  alt,
  autoPlay = false,
  durationLabel,
  className = '',
  showReplay = false,
}: MediaPreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || videoFailed) return;
    if (autoPlay) {
      const promise = vid.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          setIsPlaying(false);
        });
      }
    }
  }, [autoPlay, videoFailed]);

  const startPlayback = () => {
    const vid = videoRef.current;
    if (!vid || videoFailed) return;
    const promise = vid.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      setIsPlaying(true);
    }
  };

  const pausePlayback = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.pause();
    setIsPlaying(false);
  };

  const togglePlayback = () => {
    if (isPlaying) {
      pausePlayback();
    } else {
      startPlayback();
    }
  };

  const handleReplay = () => {
    const vid = videoRef.current;
    if (!vid || videoFailed) return;
    vid.currentTime = 0;
    startPlayback();
  };

  const showControlsBar = Boolean(durationLabel) || !videoFailed;

  return (
    <div
      className={`site-media-card ${className}`}
      onMouseEnter={() => {
        if (!autoPlay) startPlayback();
      }}
      onMouseLeave={() => {
        if (!autoPlay) pausePlayback();
      }}
    >
      <div className={`site-media-frame ${isPlaying && videoReady ? 'is-playing' : ''}`}>
        <img
          src={posterSrc}
          alt={alt}
          className="site-media-poster"
          loading="eager"
        />
        {!videoFailed ? (
          <video
            ref={videoRef}
            className="site-media-video"
            src={videoSrc}
            poster={posterSrc}
            muted
            loop
            playsInline
            autoPlay={autoPlay}
            preload={autoPlay ? 'auto' : 'metadata'}
            onCanPlay={() => setVideoReady(true)}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onError={() => {
              setVideoFailed(true);
              setIsPlaying(false);
            }}
          />
        ) : null}
      </div>

      {showControlsBar ? (
        <div className="media-controls-bar">
          {durationLabel ? (
            <span className="site-media-pill">{durationLabel}</span>
          ) : (
            <span />
          )}
          {!videoFailed ? (
            <div className="site-media-btn-group">
              <button
                type="button"
                className="site-media-ctrl-btn"
                onClick={togglePlayback}
                aria-label={isPlaying ? `Pause ${alt}` : `Play ${alt}`}
              >
                {isPlaying ? 'Pause' : 'Play preview'}
              </button>
              {showReplay ? (
                <button
                  type="button"
                  className="site-media-ctrl-btn"
                  onClick={handleReplay}
                  aria-label={`Replay ${alt}`}
                >
                  Replay
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
