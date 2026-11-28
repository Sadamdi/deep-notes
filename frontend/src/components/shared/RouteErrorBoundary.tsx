import { Component, type ReactNode } from "react";
import { RouteRecovery } from "@/components/shared/RouteErrorPage";

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  override state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return <RouteRecovery title="Halaman ini belum bisa dibuka" description="Terjadi kendala saat menyiapkan halaman. Coba muat ulang atau kembali ke beranda." retry />;
    }

    return this.props.children;
  }
}
