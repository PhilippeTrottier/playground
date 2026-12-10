import { Component, StrictMode } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

class ExperimentBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } { return { failed: true }; }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Experiment failed to render.', error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return <section role="alert"><h2>Something went wrong</h2><p>Reload to try again, or return to the gallery.</p><button onClick={() => window.location.reload()}>Reload experiment</button></section>;
    }
    return this.props.children;
  }
}

export function mountExperiment(app: ReactNode): () => void {
  const container = document.getElementById('experiment-root');
  if (!container) throw new Error('Missing experiment mounting point.');
  const root = createRoot(container);
  root.render(<StrictMode><ExperimentBoundary>{app}</ExperimentBoundary></StrictMode>);
  return () => root.unmount();
}
