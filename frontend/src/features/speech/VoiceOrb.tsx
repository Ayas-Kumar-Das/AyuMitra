// Shows the animated voice indicator for AyuTann and AyuMann. Voice call components pass it
// the current activity and audio level, which it also shares with the AyuMann 3D figure.

/** Maps the existing conversation and audio signals to the passive orb-ui bars theme. */
import { useEffect } from 'react';
import { Orb, type OrbState } from 'orb-ui';
import { avatarSignal } from '../avatar/avatar-signal';

const barsTheme = {
  name: 'bars',
  appearance: {
    colors: {
      idle: '#02456d',
      connecting: '#02456d',
      listening: '#02456d',
      thinking: '#02456d',
      speaking: '#02456d',
      error: '#02456d',
    },
  },
} as const;

export function VoiceOrb({ state, volume }: { state: OrbState; volume: number }) {
  useEffect(() => {
    avatarSignal.setVoice(true);
    return () => avatarSignal.setVoice(false);
  }, []);
  useEffect(() => {
    avatarSignal.setActivity(state === 'error' ? 'idle' : state);
  }, [state]);
  useEffect(() => {
    avatarSignal.setVolume(state === 'listening' || state === 'speaking' ? volume : 0);
  }, [state, volume]);
  return (
    <div className="voice-bars-orb" data-state={state} aria-hidden="true">
      <Orb
        theme={barsTheme}
        size={224}
        interactive={false}
        signal={{
          state,
          inputVolume: state === 'listening' ? volume : 0,
          outputVolume: state === 'speaking' ? volume : 0,
        }}
        style={{ '--orb-ui-size': 'min(224px, 48vw, 30dvh)' }}
      />
    </div>
  );
}
