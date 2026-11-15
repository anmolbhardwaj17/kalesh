// Remotion entry of the reel motion engine (P2-119). harness/bin/motion.mjs bundles this folder and renders the
// composition "Reel" with the resolved edit.json as input props; Reel.jsx draws the layers.
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { Reel } from './Reel.jsx';

const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    durationInFrames={900}
    fps={60}
    width={1080}
    height={1920}
    defaultProps={{ edit: null, w: 1080, h: 1920, assets: {} }}
    calculateMetadata={({ props }) => ({
      durationInFrames: Math.round(props.edit.duration_s * props.edit.fps),
      fps: props.edit.fps,
      width: props.w,
      height: props.h,
    })}
  />
);

registerRoot(Root);
