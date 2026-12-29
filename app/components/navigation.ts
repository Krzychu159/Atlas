import {
  LayoutDashboard,
  UserPen,
  Users,
  UserPlus,
  CalendarDays,
  CalendarClock,
  Settings,
  Wallet,
  ReceiptText,
  CreditCard,
  HandCoins,
  ChartNoAxesCombined,
  Gift,
  Bell,
  History,
  Calculator,
} from "lucide-react";

export type AppRole = "owner" | "trainer" | "client";

export type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  mobileOnly?: boolean;
  group?: "Studio" | "Finanse";
  placement?: "footer";
};

export const navigationByRole: Record<AppRole, NavItem[]> = {
  owner: [
    { label: "Panel", href: "/owner", icon: LayoutDashboard },
    { label: "Grafik", href: "/owner/schedule", icon: CalendarDays, group: "Studio" },
    { label: "Klienci", href: "/owner/clients", icon: Users, group: "Studio" },
    { label: "Leady", href: "/owner/leads", icon: UserPlus, group: "Studio" },
    { label: "Trenerzy", href: "/owner/trainers", icon: UserPen, group: "Studio" },
    { label: "Pakiety", href: "/owner/packages", icon: Wallet, group: "Studio" },
    { label: "Płatności", href: "/owner/payments", icon: CreditCard, group: "Finanse" },
    { label: "Wydatki", href: "/owner/expenses", icon: HandCoins, group: "Finanse" },
    { label: "Rozliczenia", href: "/owner/settlements", icon: ReceiptText, group: "Finanse" },
    { label: "Prognoza VAT", href: "/owner/vat", icon: Calculator, group: "Finanse" },
    {
      label: "Statystyki",
      href: "/owner/statistics",
      icon: ChartNoAxesCombined,
      group: "Finanse",
    },
    { label: "Historia zmian", href: "/owner/activity-log", icon: History, placement: "footer" },
    { label: "Ustawienia", href: "/owner/settings", icon: Settings, placement: "footer" },
    { label: "Powiadomienia", href: "/owner/notifications", icon: Bell, mobileOnly: true },
  ],
  trainer: [
    { label: "Panel", href: "/trainer", icon: LayoutDashboard },
    { label: "Klienci", href: "/trainer/clients", icon: Users },
    { label: "Leady", href: "/trainer/leads", icon: UserPlus },
    { label: "Plan", href: "/trainer/schedule", icon: CalendarDays },
    { label: "Dyspozycja", href: "/trainer/availability", icon: CalendarClock },
    { label: "Pakiety", href: "/trainer/packages", icon: Wallet },
    { label: "Płatności", href: "/trainer/payments", icon: CreditCard },
    { label: "Moje rozliczenia", href: "/trainer/settlements", icon: ReceiptText },
    { label: "Ustawienia", href: "/trainer/settings", icon: Settings },
    { label: "Powiadomienia", href: "/trainer/notifications", icon: Bell, mobileOnly: true },
  ],
  client: [
    { label: "Panel", href: "/client", icon: LayoutDashboard },
    { label: "Nagrody", href: "/client/rewards", icon: Gift },
    { label: "Płatności", href: "/client/payments", icon: Wallet },
    { label: "Plan", href: "/client/schedule", icon: CalendarDays },
    { label: "Zajęcia grupowe", href: "/zajecia", icon: Users },
    { label: "Ustawienia", href: "/client/settings", icon: Settings },
    { label: "Powiadomienia", href: "/client/notifications", icon: Bell, mobileOnly: true },
  ],
};
