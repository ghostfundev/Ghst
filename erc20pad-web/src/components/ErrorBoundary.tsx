"use client";
import { Component, type ReactNode } from "react";

/**
 * Catches render errors anywhere below it so one broken panel never blanks the whole app.
 * The technical details stay in the console for developers; users see a plain explanation.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    // Diagnostics stay in the developer console, never in the UI.
    console.error(error); // eslint-disable-line no-console
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      this.props.fallback ?? (
        <div role="alert" className="neu mx-auto max-w-lg p-8 text-center">
          <div className="text-[15px] font-semibold">This page could not be displayed</div>
          <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted">
            Something unexpected happened while loading this view. Your wallet and funds are not affected.
          </p>
          <button className="btn mt-5" onClick={() => this.setState({ failed: false })}>
            Try again
          </button>
        </div>
      )
    );
  }
}
