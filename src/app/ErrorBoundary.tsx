import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface ClientErrorReport {
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  route: string;
  timestamp: string;
}

declare global {
  interface Window {
    __SEMINEX_REPORT_ERROR__?: (report: ClientErrorReport) => void;
  }
}

export function reportClientError(error: Error, componentStack?: string): ClientErrorReport {
  const report: ClientErrorReport = {
    name: error.name || 'Error',
    message: error.message || 'Unknown render error',
    stack: error.stack,
    componentStack,
    route: typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '',
    timestamp: new Date().toISOString(),
  };

  console.error('[Seminex ErrorBoundary]', report);

  try {
    window.__SEMINEX_REPORT_ERROR__?.(report);
  } catch {
    // Keep the error fallback usable even if an external telemetry hook throws.
  }

  return report;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onError?: (report: ClientErrorReport) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level fallback for uncaught render errors and failed lazy route chunks
 * (for example after a new deployment replaces hashed JS bundles).
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const report = reportClientError(error, info.componentStack ?? undefined);
    try {
      this.props.onError?.(report);
    } catch {
      // Never let a reporting callback break the fallback render.
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="flex min-h-dvh items-center justify-center bg-surface-light px-gutter py-space-xl text-on-surface">
        <div role="alert" className="w-full max-w-md rounded-xl border border-border-subtle bg-surface-card p-space-xl text-center shadow-card">
          <h1 className="font-headline-md text-headline-md text-on-surface">Unable to display this page</h1>
          <p className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
            This page could not be displayed. Reload to get the latest version of Seminex.
          </p>
          <div className="mt-space-lg flex flex-wrap items-center justify-center gap-space-sm">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary-container px-5 font-body-sm-medium text-body-sm-medium text-on-primary shadow-card transition-[background-color,transform] duration-150 ease-out hover:bg-maroon-dark motion-safe:active:scale-[0.97]"
            >
              Reload page
            </button>
            <a
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container px-5 font-body-sm-medium text-body-sm-medium text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Go home
            </a>
          </div>
        </div>
      </main>
    );
  }
}
