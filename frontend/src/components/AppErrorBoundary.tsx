// Contains unexpected rendering failures without deleting the device's saved profile.
import { Component, type ReactNode } from 'react';

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main id="main" className="utility" role="alert">
          <h1>Let’s try that again</h1>
          <p>AyuMitra couldn’t open this view. Your saved device data is still here.</p>
          <button className="primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </main>
      );
    return this.props.children;
  }
}
