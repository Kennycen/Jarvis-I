'use client';
// The film on YouTube. Nothing is asked from YouTube until someone presses play.
import Image from 'next/image';
import { useState } from 'react';
import { VIDEO_ID, VIDEO_URL } from '../lib/video.ts';
import still from '../public/video.jpg';

export function Video() {
  const [on, setOn] = useState(false);
  return (
    <div className="video">
      <div className="video-frame">
        {on
          ? <iframe src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0`} title="Jarvis on YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          : <button type="button" aria-label="Play the video" onClick={() => setOn(true)}>
              <Image src={still} alt="" sizes="(max-width: 860px) 100vw, 720px" />
              <span className="play"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M7 4.5v15L19.5 12z" fill="currentColor" /></svg></span>
            </button>}
      </div>
      <div className="video-words">
        <h2>Jarvis at work, on video</h2>
        <p>See it talk, draw and work a Mac. The video plays from YouTube once you press play.</p>
        <p><a href={VIDEO_URL}>Watch it on YouTube</a></p>
      </div>
    </div>
  );
}
