import React from 'react';
import ThemeLogo from './ThemeLogo';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    if ((import.meta as any).env?.DEV) {
      console.error('UI ErrorBoundary caught:', error.message);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D0102] text-white flex items-center justify-center p-4 text-center">
          <div className="red-glass-panel holo-border rounded-2xl p-6 max-w-md space-y-4">
            <ThemeLogo
              variant="icon"
              alt="EXAM COMMUNITY"
              className="w-16 h-16 mx-auto rounded-2xl border border-[#FF4B4B]/45 object-contain"
            />
            <h2 className="text-xl font-black text-white">حدث خطأ غير متوقع في الصفحة</h2>
            <p className="text-xs sm:text-sm text-[#E8D6D6]">
              تم حفظ بياناتك بأمان. اضغط إعادة المحاولة لاستكمال التصفح.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="main-cta-btn px-6 py-3 text-sm font-black cursor-pointer"
            >
              إعادة تحميل الصفحة ↻
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
