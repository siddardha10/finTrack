// ============================================================
//  ErrorBoundary — catches React render errors gracefully
// ============================================================
import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("FinTrack error boundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-base)] flex items-center justify-center p-4">
          <div className="max-w-md w-full text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <h1 className="text-xl font-extrabold text-primary mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-muted mb-6">
              An unexpected error occurred. Please refresh the page or contact support if the issue persists.
            </p>
            <div className="p-3 bg-[var(--bg-surface)] rounded-xl text-left text-xs text-red-400 font-mono mb-5 overflow-auto">
              {this.state.error?.message || "Unknown error"}
            </div>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => window.location.reload()}
                className="btn-primary"
              >
                🔄 Reload Page
              </button>
              <a
                href="mailto:dvsnss2005@gmail.com"
                className="btn-secondary"
              >
                📧 Contact Support
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
