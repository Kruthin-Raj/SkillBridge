import { Component } from 'react';

/** Shows a way out instead of a blank screen when a page fails. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card mx-auto mt-10 max-w-md text-center">
        <h1 className="text-xl font-bold">This page did not load</h1>
        <p className="mt-2 text-sm text-cw-text-2">Reload to try again. If it keeps happening, tell us in Help &amp; support.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary mt-5">Reload</button>
      </div>
    );
  }
}
