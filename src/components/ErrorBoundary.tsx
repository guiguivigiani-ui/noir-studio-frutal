import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex min-h-screen flex-col items-center justify-center px-6 text-center"
          style={{ backgroundColor: 'var(--bg)', color: 'var(--fg)' }}
        >
          <h1 className="font-display text-2xl font-semibold">Algo saiu do previsto.</h1>
          <p className="mt-2 max-w-md text-sm" style={{ color: 'var(--muted)' }}>
            Tente recarregar a página. Se o problema continuar, verifique a conexão com o banco de
            dados.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-10 px-6 text-xs font-semibold uppercase tracking-wider cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            Recarregar página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
