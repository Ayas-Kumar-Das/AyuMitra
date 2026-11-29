// Catches display errors in the voice screen for either assistant. It gives the chat a way to
// leave voice mode if those controls cannot render.

/** Contains voice rendering failures so the conversation and saved draft stay usable. */
import { Component, type ErrorInfo, type ReactNode } from 'react';

export class VoiceStageBoundary extends Component<
  { children: ReactNode; onExit: () => void; resetKey?: string | number },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Voice stage rendering failed.', error, info);
  }
  componentDidUpdate(previous: Readonly<typeof this.props>) {
    if (this.state.failed &&
        (previous.resetKey !== this.props.resetKey || previous.children !== this.props.children)) {
      this.setState({ failed: false });
    }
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

/** Keeps a failed visualizer chunk from interrupting capture, playback or call controls. */
export class VoiceOrbBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Voice visualizer rendering failed.', error, info);
  }
  render() {
    return this.state.failed
      ? <div className="voice-bars-orb" aria-hidden="true" />
      : this.props.children;
  }
}
