import { useState } from "react";
import { BookOpenText, Compass, Gamepad2, Home, Library, LogOut, Menu, PenTool, Plus, UserRound, Users } from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import type { UserResponse } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { AppDialog } from "@/components/shared/AppDialog";
import { useLogout } from "@/features/auth/useAuth";
import { NotificationCenter, NotificationTrigger } from "@/components/layout/NotificationCenter";
import { BubiBuddy } from "@/components/layout/BubiBuddy";

const desktopLinks = [
  { to: "/home", label: "Beranda", key: "home", icon: Home, asset: "home" },
  { to: "/discover", label: "Jelajah", key: "discover", icon: Compass, asset: "discover" },
  { to: "/workspaces", label: "Workspace Saya", key: "workspace", icon: BookOpenText, asset: "workspace" },
  { to: "/game", label: "Game", key: "game", icon: Gamepad2, asset: "game" },
  { to: "/studio", label: "Studio Penulis", key: "studio", icon: PenTool, asset: "studio" },
  { to: "/profile", label: "Profil", key: "profile", icon: UserRound, asset: "profile" },
] as const;

const mobileLinks = [
  desktopLinks[0], desktopLinks[2], desktopLinks[1], desktopLinks[3], desktopLinks[4], desktopLinks[5],
  { to: "/library", label: "Rak materi", key: "library", icon: Library, asset: "workspace" },
  { to: "/friends", label: "Teman belajar", key: "friends", icon: Users, asset: "friends" },
];

export function AppLayout({ user, children }: { user: UserResponse; children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useLogout();
  const currentLink = mobileLinks.find((item) => location.pathname.startsWith(item.to))?.to ?? "/home";

  // inside the 3D room a page is shown on a screen, without the surrounding navigation
  if (typeof window !== "undefined" && window.self !== window.top) return <main className="min-h-dvh bg-background p-3 text-foreground sm:p-5">{children}</main>;

  async function signOut() {
    setLogoutError("");
    try {
      await logout.mutateAsync();
      navigate("/", { replace: true });
    } catch {
      setLogoutError("Belum berhasil keluar. Periksa koneksi lalu coba lagi.");
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[120px_minmax(0,1fr)]">
      <aside aria-label="Navigasi desktop" className="desktop-rail-shell sticky top-0 hidden h-dvh justify-center px-3 lg:flex">
        <div className="desktop-icon-rail">
          <nav aria-label="Navigasi utama" className="desktop-nav-group">
            {desktopLinks.map(({ to, label, key, asset }) => (
              <NavLink
                aria-label={label}
                className={({ isActive }) => `icon-rail-link icon-rail-link--${key} ${isActive ? "icon-rail-link-active" : ""}`}
                data-nav-key={key}
                key={to}
                to={to}
                title={label}
              >
                {({ isActive }) => <>
                  <img alt="" aria-hidden="true" className="icon-rail-art" src={`/assets/navbar/${asset}${isActive ? "-active" : ""}.svg`} />
                  <span aria-hidden="true" className="icon-rail-tooltip">{label}</span>
                </>}
              </NavLink>
            ))}
          </nav>
          <span aria-hidden="true" className="icon-rail-separator" />
          <Button aria-label="Keluar" className="icon-rail-logout" disabled={logout.isPending} onClick={() => void signOut()} size="icon" title="Keluar" variant="ghost">
            <img alt="" aria-hidden="true" className="icon-rail-art" src="/assets/navbar/logout.svg" />
          </Button>
        </div>
      </aside>

      <div className="app-content-surface min-w-0">
        <header className="app-desktop-topbar hidden h-16 items-center justify-between px-7 lg:flex">
          <Link aria-label="Deep Notes, beranda" className="app-wordmark-link" to="/home">
            <img alt="Deep Notes — Study Together" className="brand-wordmark-image" src="/assets/brand-wordmark-study-together.png" />
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="ghost"><Link title="Materi siap pakai dari berbagai bidang" to="/library"><Library aria-hidden="true" />Rak materi</Link></Button>
            <Button asChild size="sm" variant="ghost"><Link aria-label="Teman belajar" title="Teman belajar" to="/friends"><Users aria-hidden="true" />Teman belajar</Link></Button>
            <NotificationTrigger onOpenChange={setNotificationsOpen} />
          </div>
        </header>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-background/90 px-4 backdrop-blur-lg lg:hidden">
          <Link aria-label="Deep Notes, beranda" className="app-wordmark-link app-wordmark-link--mobile" to="/home">
            <img alt="Deep Notes — Study Together" className="brand-wordmark-image" src="/assets/brand-wordmark-study-together.png" />
          </Link>
          <div className="flex items-center gap-2"><NotificationTrigger onOpenChange={setNotificationsOpen}/><AppDialog
            description={`Masuk sebagai ${user.name}`}
            onOpenChange={setMenuOpen}
            open={menuOpen}
            title="Menu"
            trigger={<Button aria-label="Buka menu" size="icon" variant="outline"><Menu aria-hidden="true" /></Button>}
          >
            <nav aria-label="Navigasi seluler" className="space-y-2">
              {mobileLinks.map(({ to, label, key, icon: Icon }) => (
                <Link aria-current={currentLink === to ? "page" : undefined} className={`nav-link ${currentLink === to ? "nav-link-active" : ""}`} key={key} onClick={() => setMenuOpen(false)} to={to}>
                  <Icon aria-hidden="true" className="size-4" />{label}
                </Link>
              ))}
              <Button className="w-full justify-start" disabled={logout.isPending} onClick={() => void signOut()} variant="ghost">
                <LogOut aria-hidden="true" /> Keluar
              </Button>
            </nav>
          </AppDialog></div>
        </header>
        <NotificationCenter onOpenChange={setNotificationsOpen} open={notificationsOpen}/>
        <main className="page-frame min-w-0 px-4 py-6 pb-24 sm:px-6 lg:px-7 lg:py-8 lg:pb-10">
          {logoutError && <p className="mb-4 rounded-xl bg-destructive/5 p-3 text-sm text-destructive" role="alert">{logoutError}</p>}
          {children}
        </main>
        <BubiBuddy />
        <nav aria-label="Navigasi bawah" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-card/95 px-2 py-2 backdrop-blur-lg lg:hidden">
          {mobileLinks.slice(0, 3).map(({ to, label, icon: Icon }) => (
            <Link aria-current={location.pathname.startsWith(to) ? "page" : undefined} className={`mobile-nav-link ${location.pathname.startsWith(to) ? "mobile-nav-link-active" : ""}`} key={to} to={to}>
              <Icon aria-hidden="true" className="size-5" /><span>{label}</span>
            </Link>
          ))}
          <Link className="mobile-nav-link" to="/workspaces/new"><Plus aria-hidden="true" className="size-5" /><span>Buat baru</span></Link>
        </nav>
      </div>
    </div>
  );
}
