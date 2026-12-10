import { Component, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** Fängt Laufzeitfehler ab, damit nie ein weißer Bildschirm bleibt. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page center">
        <div className="card stack">
          <div className="card-title">Da ist etwas schiefgelaufen</div>
          <p className="muted small">{this.state.error.message}</p>
          <button className="btn" onClick={() => window.location.reload()}>Neu laden</button>
        </div>
      </div>
    );
  }
}
