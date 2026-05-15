import React from 'react';
import { ErrorState } from './states';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="p-5">
          <ErrorState message={this.state.message || 'Something went wrong.'} retry={() => window.location.reload()} />
        </main>
      );
    }

    return this.props.children;
  }
}
