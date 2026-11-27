// Catches display errors in the voice screen for either assistant. It gives the chat a way to
// leave voice mode if those controls cannot render.

/** Contains voice rendering failures so the conversation and saved draft stay usable. */
import { Component, type ReactNode } from 'react';

export class VoiceStageBoundary extends Component<
  { children: ReactNode; onExit: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <div className="voice-recovery" role="alert">
          <p>Voice view is unavailable. Your chat and draft are still here.</p>
          <button type="button" className="secondary" onClick={this.props.onExit}>
            Return to text chat
          </button>
        </div>
      );
    return this.props.children;
  }
}
